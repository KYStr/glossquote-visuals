import { randomUUID } from 'node:crypto'
import { options, quote } from '../public/halo/catalog.mjs'

const demo={role:'demo',id:'demo'}
const manager=a=>a?.role==='demo'||a?.role==='owner'
const valid=a=>typeof a?.id==='string' && !!a.id.trim()
const stale='這份委託已更新，請核對後再試。 | The brief changed. Review it before trying again.'
function check(value,message='請確認操作與選項。 | Check this action and your selection.') {
  if(!value) throw Error(message)
}
export function seed() {
  const sample={voice:'velvet',tail:'float',usage:'brand',cut:'pair'}
  return {orders:[{id:'HA-000001',revision:randomUUID(),buyer:'sample',...sample,total:quote(sample),stage:'new'}]}
}
export function project(state,actor=demo) {
  if(!valid(actor)) return {orders:[]}
  if(manager(actor)) return state
  const staff=actor.role==='staff'
  return {orders:state.orders.filter(o=>staff||actor.role==='guest'&&o.buyer===actor.id).map(
    ({id,revision,voice,tail,usage,cut,stage,total})=>({id,revision,voice,tail,usage,cut,stage,...(staff?{}:{total})}))}
}
export function authorize(state,action,payload,actor=demo) {
  if(!valid(actor)||!payload||typeof payload!=='object'||Array.isArray(payload))return false
  if(action==='accept'||action==='deliver')return manager(actor)||actor.role==='staff'
  if(!manager(actor)&&actor.role!=='guest')return false
  if(action==='place')return true
  return (action==='cancel'||action==='revise')&&state.orders.some(o=>o.id===payload.id&&(manager(actor)||o.buyer===actor.id))
}
export function apply(state,action,payload,actor=demo) {
  check(authorize(state,action,payload,actor))
  const create=action==='place',configure=create||action==='revise'
  const keys=create?['requestId']:['id','revision']
  if(configure)keys.push(...options)
  check(Object.keys(payload).length===keys.length&&keys.every(k=>Object.hasOwn(payload,k)))
  let order
  if(create) {
    const {requestId}=payload
    check(typeof requestId==='string'&&/^[A-Za-z0-9_-]{12,64}$/.test(requestId))
    check(state.orders.length<400,'試用已滿，請重設案例。 | Demo full. Reset the example.')
    check(!state.orders.some(o=>o.buyer===actor.id&&o.requestId===requestId),'已收到這份委託。 | Brief already received.')
    let id
    do{id='HA-'+randomUUID().slice(0,6).toUpperCase()}while(state.orders.some(o=>o.id===id))
    order={id,requestId,buyer:actor.id,stage:'new'}
  }else{
    order=state.orders.find(o=>o.id===payload.id)
    check(order&&order.revision===payload.revision&&order.stage===(action==='deliver'?'active':'new'),stale)
  }
  if(configure) {
    const total=quote(payload)
    Object.assign(order,Object.fromEntries(options.map(k=>[k,payload[k]])),{total})
  }else order.stage={accept:'active',cancel:'cancelled',deliver:'done'}[action]
  order.revision=randomUUID()
  if(create)state.orders.unshift(order)
  return state
}
