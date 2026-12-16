import {randomInt,randomUUID} from 'node:crypto'
import {classic,gifts,validAlias,price,goal,maxBoxes,available} from '../public/bonbon/collection.mjs'

const demo={role:'demo',id:'demo'}
const denied='此身分無法執行這項操作。 | Access denied.'
const stale='紀錄已變更，請重新核對。 | This record changed. Review it again.'
const check=(ok,reason='請確認欄位內容。 | Check the form fields.')=>{if(!ok)throw Error(reason)}
function exact(obj,keys){
  check(obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)))
}
const valid=a=>a&&['demo','owner','guest','staff'].includes(a.role)&&typeof a.id==='string'&&!!a.id.trim()&&(a.role==='demo')===(a.id==='demo')
const mine=(rows,a)=>rows.filter(r=>r.member===a.id)
const code=()=>String(randomInt(100000,1000000))
const terms=['alias','box','qty','total']
function details({alias,box,qty,total}){
  check(validAlias(alias),'假名限 1 至 16 字，請用文字開頭。 | Use a 1–16 character alias starting with a letter.')
  check(Number.isInteger(qty)&&qty>=1&&qty<=maxBoxes,'每次限 1 至 5 盒。 | Choose 1 to 5 boxes.')
  check(Array.isArray(box)&&box.length===classic.length&&Array.from(box).every(id=>classic.includes(id)),
    '請為六格都選好口味。 | Pick a flavor for each of the six spaces.')
  check(total===qty*price,'金額已變動，請重新確認。 | The total changed. Review it again.')
  return {alias,qty,box:[...box],total:qty*price}
}
export function authorize(s,action,p,a=demo){
  if(!valid(a))return false
  if(action==='complete'||action==='collect')return a.role!=='guest'
  if(a.role==='staff')return false
  if(action==='place'||action==='redeem')return true
  return ['revise','cancel'].includes(action)&&s.orders.some(o=>o.id===p?.id&&o.member===a.id&&!o.sample)
}
export function project(s,a=demo){
  check(valid(a),denied)
  if(a.role==='demo')return s
  if(a.role==='owner'){
    const visible=rows=>rows.map(row=>{
      if(row.sample||row.member===a.id)return structuredClone(row)
      const {code,requestId,...details}=row
      return structuredClone(details)
    })
    return {orders:visible(s.orders),rewards:visible(s.rewards),serial:s.serial}
  }
  const desk=a.role==='staff'
  const view=rows=>(desk?rows:mine(rows,a)).map(row=>{
    const {member,requestId,code,stamps,...rest}=row
    if(!desk||row.sample)rest.code=code
    if(!desk&&stamps)rest.stamps=stamps
    return structuredClone(rest)
  })
  return {orders:view(s.orders),rewards:view(s.rewards)}
}
export function apply(s,action,p,a=demo){
  check(authorize(s,action,p,a),denied)
  const now=Date.now()
  if(action==='place'||action==='redeem'){
    const gift=action==='redeem'
    exact(p,['requestId',...(gift?['gift','stamps']:terms)])
    const {requestId}=p
    check(typeof requestId==='string'&&/^[A-Za-z0-9_-]{16,64}$/.test(requestId))
    check(![...s.orders,...s.rewards].some(r=>r.member===a.id&&r.requestId===requestId),
      '已收到這筆操作，請查看紀錄。 | Already received. Check your records.')
    const base={member:a.id,requestId,code:code(),revision:randomUUID(),created:now,updated:now,sample:false}
    if(!gift){
      check(s.orders.length<360,'體驗訂單已滿。 | The trial order limit has been reached.')
      const data=details(p)
      s.orders.unshift({...base,...data,id:'BB-'+s.serial++,status:'placed'})
    }else{
      check(s.rewards.length<120,'體驗贈品已兌換完畢。 | The trial gift limit has been reached.')
      check(gifts.some(g=>g.id===p.gift))
      // Only immutable, completed orders qualify. Bind the preview to these exact
      // revisions so neither a refresh, reset nor a retry can spend a second trio.
      const stamps=available(mine(s.orders,a),mine(s.rewards,a)).slice(0,goal)
      check(stamps.length===goal,'還需要更多印章。 | You need more stamps.')
      check(Array.isArray(p.stamps)&&p.stamps.length===goal&&stamps.every((o,i)=>o.revision===p.stamps[i]),stale)
      s.rewards.unshift({...base,id:'BG-'+s.serial++,gift:p.gift,stamps:stamps.map(o=>o.id),status:'issued'})
    }
    return s
  }
  const verify=action==='complete'||action==='collect'
  exact(p,['id','revision',...(verify?['code']:action==='revise'?terms:[])])
  const gift=action==='collect'
  const row=(gift?s.rewards:s.orders).find(r=>r.id===p.id)
  check(row&&row.revision===p.revision&&row.status===(gift?'issued':'placed'),stale)
  if(verify){
    check(row.code===p.code,'六位取貨碼不符，請再核對。 | Check the six-digit pickup code.')
    row.status=gift?'collected':'complete'
  }else if(action==='cancel')row.status='cancelled'
  else{
    const next=details(p)
    check(next.alias!==row.alias||next.qty!==row.qty||next.box.some((id,i)=>id!==row.box[i]),
      '尚未更改內容。 | No changes made.')
    Object.assign(row,next)
  }
  row.updated=now
  row.revision=randomUUID()
  return s
}
export function seed(){
  const s={orders:[],rewards:[],serial:1401}
  // The personal sandbox starts with three earned stamps. Team members
  // own separate ledgers and cannot claim these examples.
  for(let i=0;i<4;i++){
    apply(s,'place',{alias:i===3?'Mimi':'Coco',box:[...classic.slice(i),...classic.slice(0,i)],qty:1,total:price,requestId:randomUUID()})
    const o=s.orders[0]
    o.sample=true
    if(i!==3)apply(s,'complete',{id:o.id,revision:o.revision,code:o.code})
    o.created=o.updated=Date.now()-(4-i)*86400000
  }
  return s
}
