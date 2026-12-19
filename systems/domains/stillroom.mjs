import {randomInt,randomUUID} from 'node:crypto'
import {films, shows, findShow, tariffs, clash, seats} from '../public/stillroom/programme.mjs'

const demo={id:'demo',role:'demo'}
const denied='沒有操作權限。 | Access denied.'
const stale='紀錄已變動，請核對最新內容。 | Record changed. Review the latest details.'
const full='此場餘票不足，請減少張數或改場。 | Not enough seats. Reduce the quantity or change screenings.'
function check(ok,message='請核對欄位格式。 | Check the supplied fields.') {
  if(!ok)throw Error(message)
}
function exact(p,keys) {
  check(Object.keys(p).length===keys.length && keys.every(k=>Object.hasOwn(p,k)))
}
function valid(a) {
  return typeof a?.id==='string' && !!a.id.trim() &&
    ['demo','owner','guest','staff'].includes(a.role) && (a.role!=='demo'||a.id==='demo')
}
const mine=(o,a)=>!o.sample && o.buyer===a.id
const newCode=()=>String(randomInt(100000,1000000))

export function seed(){
  return {
    serial:1703, shelves:[],
    orders:['A2','B1','C1'].map((show,i)=>({
      id:'SR-'+(1700+i), show, buyer:'seed-'+i, sample:true, status:i===2?'verified':'booked',
      qty:[4,3,2][i], type:'standard', total:tariffs.standard*[4,3,2][i],
      revision:randomUUID(), code:newCode()
    }))
  }
}

export function authorize(state,action,p,a=demo){
  if(!valid(a)||!p||typeof p!=='object'||Array.isArray(p))return false
  if(action==='verify'||action==='admit')return a.role!=='guest'
  if(a.role==='staff')return false
  if(action==='save'||action==='place')return true
  return (action==='revise'||action==='cancel') &&
    state.orders.some(o=>o.id===p.id && mine(o,a))
}

export function project(state,a=demo) {
  check(valid(a),denied)
  if(a.role==='demo'||a.role==='owner')return state
  const staff=a.role==='staff'
  const orders=state.orders.filter(o=>staff||mine(o,a)).map(o=>{
    const {id,show,type,qty,status,revision,sample}=o
    const data={id,show,type,qty,status,revision,sample}
    if(!staff)data.total=o.total
    if(!staff||sample)data.code=o.code
    return data
  })
  const shelf=!staff&&state.shelves.find(x=>x.buyer===a.id)
  return {
    orders, available:Object.fromEntries(shows.map(s=>[s.id,seats(state.orders,s)])),
    shelves:shelf ? [{films:[...shelf.films],revision:shelf.revision}] : []
  }
}

function selection(state,p,a,except) {
  const {show,type,qty,total}=p
  const s=findShow(show)
  check(s && typeof type==='string' && Object.hasOwn(tariffs,type))
  check(Number.isSafeInteger(qty)&&qty>=1&&qty<=4,'每筆限 1 至 4 張。 | Choose 1 to 4 tickets.')
  check(total===tariffs[type]*qty,'金額不符，請核對票種及張數。 | Price mismatch. Check the ticket type and quantity.')
  const other=clash(state.orders.filter(o=>mine(o,a)),s,except)
  check(!other,other?.show===show
    ?'已有此場票券，請從行程改票。 | Already booked. Edit this ticket in My plan.'
    :'場次與行程衝突，請選擇其他時段。 | Screening overlaps your plan. Choose another time.')
  check(seats(state.orders,s,except)>=qty,full)
  return {show,type,qty,total:tariffs[type]*qty}
}

export function apply(state,action,p,a=demo) {
  check(authorize(state,action,p,a),denied)
  if(action==='save'){
    exact(p,['film','saved','revision'])
    const shelf=state.shelves.find(x=>x.buyer===a.id)
    const list=shelf?.films??[]
    check(Number.isInteger(p.film)&&p.film>=0&&p.film<films.length&&typeof p.saved==='boolean')
    check(p.revision===(shelf?.revision??null)&&list.includes(p.film)!==p.saved,stale)
    const next={films:p.saved?[...list,p.film]:list.filter(i=>i!==p.film),revision:randomUUID()}
    if(shelf)Object.assign(shelf,next)
    else state.shelves.push({buyer:a.id,...next})
    return state
  }
  const fields=['show','type','qty','total']
  if(action==='place'){
    exact(p,['requestId',...fields])
    const {requestId}=p
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))
    check(!state.orders.some(o=>o.requestId===requestId&&o.buyer===a.id),'重複送出，請查看行程。 | Duplicate request. Check My plan.')
    check(state.orders.length<1000,'試訂筆數已滿。 | Trial booking limit reached.')
    const details=selection(state,p,a)
    state.orders.unshift({...details,id:'SR-'+state.serial++,buyer:a.id,requestId,
      sample:false,status:'booked',revision:randomUUID(),code:newCode()})
    return state
  }

  exact(p,['id','revision',...(action==='revise'?fields:action==='verify'?['code']:[])])
  const o=state.orders.find(o=>o.id===p.id)
  check(o&&o.revision===p.revision,stale)
  check(o.status===(action==='admit'?'verified':'booked'),stale)
  if(action==='revise'){
    const details=selection(state,p,a,o.id)
    check(fields.some(k=>details[k]!==o[k]),'尚未更改任何選項。 | No changes yet.')
    let code=newCode()
    while(code===o.code)code=newCode()
    Object.assign(o,details,{code})
  }else{
    if(action==='verify')check(o.code===p.code,'驗票碼不符，請重新核對。 | Wrong ticket code. Check the six digits.')
    o.status={cancel:'cancelled',verify:'verified',admit:'admitted'}[action]
  }
  o.revision=randomUUID()
  return state
}
