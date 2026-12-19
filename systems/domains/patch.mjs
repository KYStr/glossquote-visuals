import {randomUUID} from 'node:crypto'
import {starter,fields,validate,sameFields} from '../public/patch/kit.mjs'

const demo={id:'demo',role:'demo'}
const valid=a=>typeof a?.id==='string'&&!!a.id.trim()&&['demo','owner','guest','staff'].includes(a.role)
const manages=a=>a.role==='demo'||a.role==='owner'
const config=p=>structuredClone(Object.fromEntries(fields.map(k=>[k,p[k]])))
const stale='訂單已更新，請核對最新狀態。 | Order changed. Check its current status.'
function check(value,message='請檢查操作與欄位。 | Check the action and fields.'){
  if(!value)throw Error(message)
}
export function seed(){
  return {orders:[{id:'PT-001000',buyer:'sample',revision:randomUUID(),stage:'new',...starter()}]}
}
export function project(state,actor=demo){
  if(!valid(actor))return {orders:[]}
  if(manages(actor))return state
  const staff=actor.role==='staff'
  return {orders:state.orders.filter(o=>staff||o.buyer===actor.id).map(o=>{
    const {buyer,requestId,budget,total,...rest}=o
    return structuredClone(staff?rest:{...rest,budget,total})
  })}
}
export function authorize(state,action,payload,actor=demo){
  if(!valid(actor)||!payload||typeof payload!=='object'||Array.isArray(payload))return false
  if(action==='assemble'||action==='complete')return manages(actor)||actor.role==='staff'
  if(actor.role==='staff')return false
  if(action==='place')return true
  return ['revise','cancel'].includes(action)&&state.orders.some(o=>o.id===payload.id&&(manages(actor)||o.buyer===actor.id))
}
export function apply(state,action,payload,actor=demo){
  check(authorize(state,action,payload,actor))
  const create=action==='place',editing=create||action==='revise'
  const keys=create?['requestId']:['id','revision']
  check(sameFields(payload,editing?[...keys,...fields]:keys))
  if(editing)validate(payload)
  let order
  if(create){
    const {requestId}=payload
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))
    check(!state.orders.some(o=>o.buyer===actor.id&&o.requestId===requestId),'已收到這份訂單。 | Order already received.')
    check(state.orders.length<400,'示範訂單已滿，請洽負責人重設。 | Demo full. Ask the owner to reset it.')
    let id
    do{id='PT-'+randomUUID().slice(0,6).toUpperCase()}while(state.orders.some(o=>o.id===id))
    order={id,buyer:actor.id,requestId,stage:'new'}
  }else{
    order=state.orders.find(o=>o.id===payload.id)
    check(order&&order.revision===payload.revision&&order.stage===(action==='complete'?'building':'new'),stale)
  }
  if(editing)Object.assign(order,config(payload))
  else order.stage={cancel:'cancelled',assemble:'building',complete:'done'}[action]
  order.revision=randomUUID()
  if(create)state.orders.unshift(order)
  return state
}
