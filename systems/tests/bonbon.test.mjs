import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {seed,authorize,apply,project} from '../domains/bonbon.mjs'
import {classic,price,available} from '../public/bonbon/collection.mjs'
import {moulds} from '../public/bonbon/moulds.mjs'
import {stage,width,height} from '../public/bonbon/stage.mjs'

const guest={role:'guest',id:'A'},other={role:'guest',id:'B'}
const staff={role:'staff',id:'S'},owner={role:'owner',id:'O'}
const demo={role:'demo',id:'demo'}
const details=(qty=1)=>({alias:'阿莓',box:[...classic],qty,total:price*qty})
const place=(qty=1)=>({...details(qty),requestId:randomUUID()})
const ref=({id,revision})=>({id,revision})
const verify=o=>({...ref(o),code:o.code})
const balance=(s,a=demo)=>available(s.orders.filter(o=>o.member===a.id),s.rewards.filter(o=>o.member===a.id))
const preview=(s,a=demo)=>({gift:'petal',stamps:balance(s,a).slice(0,3).map(o=>o.revision),requestId:randomUUID()})
function blocked(s,action,p,a=demo){
  const before=structuredClone(s)
  assert.throws(()=>apply(s,action,p,a),/ \| /)
  assert.deepEqual(s,before)
}
function fulfill(s,a=guest){
  apply(s,'place',place(3),a)
  apply(s,'complete',verify(s.orders[0]),staff)
  return s.orders[0]
}
test('bonbon · exact fields, calculated amounts, six valid choices, quantity and alias limits',()=>{
  const s=seed(),cmd=place()
  for(const p of [null,[],{}, {...cmd,member:guest.id},{...cmd,status:'complete'},{...cmd,price:1},
    {...cmd,requestId:'short'},{...cmd,requestId:['a'.repeat(18)]},
    ...['','  ','1xx','a\nb','X\u200b','café!',' a','ab ',['abc'],'x'.repeat(17)].map(alias=>({...cmd,alias})),
    ...[0,1.9,6,-2,'1',NaN,true].map(qty=>({...cmd,qty,total:qty*price})),
    ...['680',0,-1,1.2,681,null].map(total=>({...cmd,total})),
    ...[[],new Array(6),'rouge',classic.slice(1),[...classic,'rouge'],[{},...classic.slice(1)],['fake',...classic.slice(1)]].map(box=>({...cmd,box}))]){
    blocked(s,'place',p,guest)
  }
  for(let qty=1;qty<=5;qty++)for(const id of classic){
    const order={...place(qty),box:Array(6).fill(id)}
    apply(s,'place',order,guest)
    order.box[0]='mutated'
    assert.equal(s.orders[0].total,qty*680)
    assert.deepEqual(s.orders[0].box,Array(6).fill(id))
  }
})
test('bonbon · guest isolation, staff projection, guarded edits and ownership',()=>{
  const s=seed()
  assert.deepEqual(project(s,guest),{orders:[],rewards:[]})
  apply(s,'place',place(),guest)
  const o=s.orders[0]
  assert.deepEqual(project(s,other),{orders:[],rewards:[]})
  const mine=project(s,guest)
  assert.equal(mine.orders.length,1)
  assert.equal(mine.orders[0].code,o.code)
  assert.doesNotMatch(JSON.stringify(mine),/requestId|member/)
  mine.orders[0].box[1]='x'
  assert.deepEqual(o.box,classic)
  const work=project(s,staff)
  assert.equal(work.orders.length,5)
  assert.equal(project(s,owner).orders[0].code,undefined)
  assert.equal(project(s,owner).orders[0].requestId,undefined)
  assert.equal(work.orders[0].code,undefined)
  assert.doesNotMatch(JSON.stringify(work),/requestId|member/)
  for(const a of [owner,staff,other,demo,null,{role:'owner',id:''},{role:'guest',id:'demo'},{role:'admin',id:'a'}]){
    assert(!authorize(s,'cancel',ref(o),a))
    blocked(s,'cancel',ref(o),a)
    blocked(s,'revise',{...ref(o),...details(2)},a)
  }
  for(const a of [other,guest]){
    blocked(s,'complete',verify(o),a)
    blocked(s,'collect',verify(o),a)
  }
  blocked(s,'place',place(),staff)
  blocked(s,'redeem',preview(s),staff)
  blocked(s,'__reset',{},guest)
  blocked(s,'award',{id:o.id},owner)
  assert.throws(()=>project(s,{id:'1',role:'unknown'}))
})
test('bonbon · replay, stale revision, cancellation before verification only, no stamps for cancelled orders',()=>{
  let s=seed()
  const cmd=place()
  apply(s,'place',cmd,guest)
  const v1=verify(s.orders[0])
  blocked(s,'place',cmd,guest)
  blocked(s,'revise',{...ref(v1),...details()},guest)
  blocked(s,'revise',{...ref(v1),...details(),total:0},guest)
  apply(s,'revise',{...ref(v1),...details(4),box:classic.toReversed()},guest)
  assert.equal(s.orders[0].total,2720)
  assert.deepEqual(s.orders[0].box,classic.toReversed())
  blocked(s,'cancel',ref(v1),guest)
  blocked(s,'complete',v1,staff)
  const current=verify(s.orders[0])
  blocked(s,'complete',{...current,code:'000000'},staff)
  blocked(s,'complete',{...current,code:Number(current.code)},staff)
  apply(s,'cancel',ref(current),guest)
  s=JSON.parse(JSON.stringify(s))
  const o=s.orders[0]
  assert.equal(o.status,'cancelled')
  blocked(s,'place',cmd,guest)
  blocked(s,'complete',current,owner)
  blocked(s,'complete',verify(o),staff)
  blocked(s,'cancel',ref(o),guest)
  blocked(s,'revise',{...ref(o),...details(3)},guest)
  assert.equal(balance(s,guest).length,0)
  const done=fulfill(s)
  assert.equal(balance(s,guest).length,1)
  blocked(s,'cancel',ref(done),guest)
  blocked(s,'complete',verify(done),owner)
  blocked(s,'revise',{...ref(done),...details(2)},guest)
})
test('bonbon · no purchase required in sandbox, immutable sample history, exact stamp set and single-use codes',()=>{
  const s=seed()
  assert.equal(balance(s).length,3)
  const cmd=preview(s)
  blocked(s,'cancel',ref(s.orders[0]))
  blocked(s,'redeem',cmd,guest)
  blocked(s,'redeem',cmd,owner)
  blocked(seed(),'redeem',cmd)
  for(const change of [{gift:'bogus'},{stamps:[]},{stamps:cmd.stamps.toReversed()},{stamps:Array(3).fill(cmd.stamps[0])},{total:0}]){
    blocked(s,'redeem',{...cmd,...change})
  }
  apply(s,'redeem',cmd)
  assert.equal(balance(s).length,0)
  assert.equal(s.rewards.length,1)
  const g=s.rewards[0],checked=verify(g)
  blocked(s,'redeem',cmd)
  blocked(s,'complete',checked,staff)
  blocked(s,'collect',{...checked,code:'000000'},staff)
  blocked(s,'collect',checked,guest)
  apply(s,'collect',checked,owner)
  assert.equal(g.status,'collected')
  blocked(s,'collect',checked)
  blocked(s,'collect',verify(g))
  for(const o of s.orders.filter(o=>o.status==='complete'))blocked(s,'cancel',ref(o))
  assert.equal(balance(s).length,0)
})
test('bonbon · two unlocked gifts cannot be spent by replaying one request, privacy persists on reload',()=>{
  const s=seed()
  for(let i=0;i<6;i++)fulfill(s)
  const cmd=preview(s,guest)
  apply(s,'redeem',cmd,guest)
  const gift=s.rewards[0]
  assert.equal(balance(s,guest).length,3)
  blocked(s,'redeem',cmd,guest)
  blocked(s,'redeem',{...cmd,requestId:randomUUID()},guest)
  blocked(s,'redeem',{...preview(s,guest),requestId:cmd.requestId},guest)
  blocked(s,'place',{...place(),requestId:cmd.requestId},guest)
  const projected=project(s,staff).rewards[0]
  for(const key of ['code','stamps','member','requestId'])assert(!Object.hasOwn(projected,key))
  assert.deepEqual(project(s,other),{orders:[],rewards:[]})
  assert.equal(project(s,guest).rewards[0].code,gift.code)
  apply(s,'collect',verify(gift),staff)
  apply(s,'redeem',{...preview(s,guest),gift:'roast'},guest)
  const saved=JSON.parse(JSON.stringify(s))
  assert.equal(balance(saved,guest).length,0)
  assert.equal(new Set(saved.rewards.flatMap(r=>r.stamps)).size,6)
  assert.equal(balance(saved,demo).length,3)
})
test('bonbon · bounded storage and no partial writes at capacity',()=>{
  const s=seed()
  for(let i=s.orders.length;i<360;i++)apply(s,'place',place(),guest)
  blocked(s,'place',place(),owner)
  s.rewards=Array.from({length:120},()=>({stamps:[],member:'other'}))
  blocked(s,'redeem',preview(s))
  assert(Buffer.byteLength(JSON.stringify(s))<1024**2)
})
test('bonbon · indexed meshes and the opening, seating and inspection transforms are finite',()=>{
  const {vertices,indices,parts}=moulds()
  assert(vertices.every(Number.isFinite))
  assert(indices.every(i=>i<vertices.length/10))
  assert.equal(Object.keys(parts).length,9)
  assert.equal(stage({time:0}).draws.length,5)
  const settled=stage({time:2.7})
  assert.equal(settled.draws.length,8)
  assert(!settled.draws.some(([key])=>key==='lid'))
  assert(settled.models.slice(2).every(m=>m[15]===1))
  for(let i=0;i<6;i++){
    const lift=classic.map((_,j)=>Number(i===j))
    const scene=stage({time:4,lifts:lift,flips:lift})
    assert(scene.models.flat().every(Number.isFinite))
    assert(scene.models[i+2][10]<0)
    for(const [x,y] of scene.centres)assert(Math.abs(x)<width/2&&Math.abs(y)<height/2)
  }
})
