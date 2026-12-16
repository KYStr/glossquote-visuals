import {randomUUID} from 'node:crypto'
import {blends,capacity,sizes,standard,findBlend,validAlias,validMark,totalFor,advance,codes} from '../public/sillage/formulas.mjs'

const demo={role:'demo',id:'demo'}
const deny='無權執行此操作。 | Access denied.'
const stale='訂單已變更，請重新核對。 | Order changed. Review the latest details.'
const check=(ok,message='請檢查訂單欄位。 | Check the order fields.')=>{if(!ok)throw new Error(message)}
function exact(p,keys){
  check(p && typeof p==='object' && !Array.isArray(p) && Object.keys(p).length===keys.length && keys.every(k=>Object.hasOwn(p,k)))
}
function validate(p){
  exact(p.options,Object.keys(standard))
  const {formula,size,qty,gift,mark}=p.options
  check(findBlend(formula) && sizes.includes(size) && typeof gift==='boolean')
  check(Number.isInteger(qty)&&qty>=1&&qty<=3,codes.qty.join(' | '))
  check(validMark(mark),codes.mark.join(' | '))
  check(validAlias(p.nickname),codes.nickname.join(' | '))
  const total=totalFor(p.options)
  check(total===p.total,'金額有變動，請重新核對。 | Price mismatch. Review the total.')
  return {options:{formula,size,qty,gift,mark},nickname:p.nickname,total}
}
const validActor=a=>typeof a?.id==='string' && !!a.id.trim() && ['guest','demo','owner','staff'].includes(a.role)
const owns=(o,a)=>o.buyer===a.id&&!o.sample
const internal=['blend','pack','ship']
export function authorize(s,action,p,a=demo){
  if(!validActor(a))return false
  if(internal.includes(action))return a.role!=='guest'
  if(a.role==='staff')return false
  return action==='place'||(['revise','cancel'].includes(action)&&s.orders.some(o=>o.id===p?.id&&owns(o,a)))
}
export function project(s,a=demo){
  check(validActor(a),deny)
  if(a.role==='owner'||a.role==='demo')return s
  const staff=a.role==='staff'
  const orders=s.orders.filter(o=>staff||owns(o,a)).map(o=>{
    const {id,revision,status,options,nickname,created,updated,sample}=o
    const row={id,revision,status,options:{...options},nickname,created,updated,sample}
    if(!staff)row.total=o.total
    return row
  })
  return {available:{...s.available},orders}
}
function adjust(s,prev,next){
  const stock={...s.available}
  if(prev)stock[prev.formula]+=prev.qty
  if(next)stock[next.formula]-=next.qty
  check(Object.values(stock).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=capacity),codes.sold.join(' | '))
  s.available=stock
}
export function apply(s,action,p,a=demo){
  check(authorize(s,action,p,a),deny)
  const now=Date.now()
  if(action==='place'){
    exact(p,['options','total','nickname','requestId'])
    const {requestId}=p
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))
    check(!s.orders.some(o=>o.buyer===a.id&&o.requestId===requestId),'已收到試訂，請查看訂單。 | Already received. Check your orders.')
    check(s.orders.length<600,'示範訂單已達上限。 | Demo order limit reached.')
    const details=validate(p)
    adjust(s,null,details.options)
    s.orders.unshift({...details,id:'SL-'+s.serial++,buyer:a.id,status:'placed',requestId,revision:randomUUID(),
      created:now,updated:now,sample:false})
    return s
  }
  exact(p,['id','revision',...(action==='revise'?['options','total','nickname']:[])])
  const row=s.orders.find(o=>o.id===p.id)
  check(row&&row.revision===p.revision,stale)
  if(action==='revise'||action==='cancel'){
    check(row.status==='placed','開始調製後無法更改。 | Changes close when blending starts.')
    if(action==='cancel'){
      adjust(s,row.options,null)
      row.status='cancelled'
    }else{
      const updated=validate(p)
      check(updated.nickname!==row.nickname||Object.keys(standard).some(k=>updated.options[k]!==row.options[k]),
        '尚未修改訂單。 | No changes made.')
      adjust(s,row.options,updated.options)
      Object.assign(row,updated)
    }
  }else{
    check(advance[row.status]===action,stale)
    row.status={blend:'blending',pack:'packed',ship:'shipped'}[action]
    // Capacity counts bottles still in the workshop, freed on dispatch.
    if(action==='ship')adjust(s,row.options,null)
  }
  row.updated=now
  row.revision=randomUUID()
  return s
}
export function seed(){
  const s={serial:1701,orders:[],available:Object.fromEntries(blends.map(b=>[b.key,capacity]))}
  for(const [nickname,custom,step] of [['Aoi',{formula:'bois',size:100},2],['Lin',{formula:'rose',gift:true,mark:'L.'},1],['Jun',{size:30,qty:2},0]]){
    const options={...standard,...custom}
    apply(s,'place',{options,total:totalFor(options),nickname,requestId:'atelier-sample-'+s.serial},{role:'guest',id:'seed-'+s.serial})
    const o=s.orders[0]
    o.sample=true
    for(let i=0;i<step;i++)apply(s,advance[o.status],{id:o.id,revision:o.revision})
  }
  return s
}
