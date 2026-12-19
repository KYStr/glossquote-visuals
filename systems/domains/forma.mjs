import {randomUUID} from 'node:crypto'
import {variant,total,units,capacity,usage,localTime,times} from '../public/forma/catalog.mjs'

const demo={role:'demo',id:'demo'}
const admin=a=>a.role==='owner'||a.role==='demo'
const valid=a=>typeof a?.id==='string'&&!!a.id.trim()&&['demo','owner','guest','staff'].includes(a.role)
const denied='無法操作這筆清單。 | This list is unavailable.'
const changed='清單內容或狀態已變更，請重新核對。 | Review the updated list or status.'
function check(ok,message='請確認選物與預約內容。 | Check your selection and visit details.'){
  if(!ok)throw Error(message)
}
function exact(value,keys){
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
}
export function seed(){
  const items=[{sku:'cove',finish:'poppy',qty:1},{sku:'tide',finish:'ash',qty:1}]
  return {orders:[{id:'FM-000001',revision:1,buyer:'sample',status:'pending',items,total:total(items),slot:times()[2]}]}
}
export function project(state,actor=demo){
  check(valid(actor),denied)
  if(admin(actor))return state
  const staff=actor.role==='staff'
  const orders=state.orders.filter(o=>staff?!!o.slot:o.buyer===actor.id)
    .map(({id,revision,status,slot,items,total})=>({id,revision,status,slot,items:structuredClone(items),...staff?{}:{total}}))
  return staff?{orders}:{orders,used:usage(state.orders)}
}
export function authorize(state,action,payload,actor=demo){
  if(!valid(actor)||!payload||typeof payload!=='object'||Array.isArray(payload))return false
  if(action==='confirm'||action==='complete')return admin(actor)||actor.role==='staff'
  if(!admin(actor)&&actor.role!=='guest')return false
  if(action==='save'||action==='book')return true
  return ['cancel','revise'].includes(action)&&state.orders.some(o=>o.id===payload.id&&(admin(actor)||o.buyer===actor.id))
}
export function apply(state,action,payload,actor=demo){
  check(authorize(state,action,payload,actor),denied)
  const create=action==='save'||action==='book',writing=create||action==='revise'
  const keys=create?['requestId']:['id','revision']
  if(writing)keys.push('items','slot')
  check(exact(payload,keys))
  const {requestId,id,revision,items,slot}=payload
  let order
  const now=localTime()
  if(create){
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))
    check(!state.orders.some(o=>o.buyer===actor.id&&o.requestId===requestId),
      '已收到這筆清單，請查看紀錄。 | List already saved. Check your records.')
    check(state.orders.length<400,'示範空間已滿。 | Demo capacity reached.')
    check(action==='save'?slot==='':slot!=='')
  }else{
    order=state.orders.find(o=>o.id===id)
    check(order&&order.revision===revision,changed)
    if(action==='confirm')check(order.status==='pending',changed)
    else if(action==='complete')check(order.status==='confirmed',changed)
    else check(['saved','pending','confirmed'].includes(order.status),changed)
    if(action!=='complete'&&order.slot)check(order.slot>now,'看樣時段已過。 | This visit has started.')
  }
  if(!writing){
    order.status={cancel:'cancelled',confirm:'confirmed',complete:'done'}[action]
    order.revision++
    return state
  }
  check(Array.isArray(items)&&items.length>=1&&items.length<=12)
  const seen=new Set()
  const lines=items.map(item=>{
    check(exact(item,['sku','finish','qty']))
    const {sku,finish,qty}=item
    check(variant(sku,finish)&&Number.isInteger(qty)&&qty>=1&&qty<=6)
    const key=sku+'/'+finish
    check(!seen.has(key))
    seen.add(key)
    return {sku,finish,qty}
  })
  check(units(lines)<=12,'每張清單最多 12 件。 | Up to 12 pieces per list.')
  if(order?.slot)check(slot!=='','請選擇新的看樣時段。 | Choose another viewing time.')
  if(slot!==''){
    check(typeof slot==='string'&&(times(now).includes(slot)||slot===order?.slot&&slot>now),
      '請選擇有效的看樣時段。 | Choose a valid viewing time.')
    const occupied=state.orders.filter(o=>o!==order&&o.slot===slot&&o.status!=='cancelled')
    check(occupied.length<capacity,'此時段已額滿，請改選其他時段。 | This time is full. Choose another.')
  }
  const fields={items:lines,total:total(lines),status:slot?'pending':'saved',slot}
  if(order){
    check(slot!==order.slot||JSON.stringify(lines)!==JSON.stringify(order.items),
      '請先修改清單或時段。 | Change your list or visit time first.')
    Object.assign(order,fields,{revision:revision+1})
  }else{
    let code
    do{code='FM-'+randomUUID().slice(0,8).toUpperCase()}while(state.orders.some(o=>o.id===code))
    state.orders.unshift({id:code,revision:1,buyer:actor.id,requestId,...fields})
  }
  return state
}
