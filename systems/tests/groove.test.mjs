import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed,apply,authorize,project } from '../domains/groove.mjs'

const a = {id:'guest-1',role:'guest'}, b = {id:'guest-2',role:'guest'}
const staff = {id:'staff-1',role:'staff'}, owner = {id:'owner-1',role:'owner'}
const details = { record:'red',edition:'color',qty:2,alias:'Mika' }
const hold = { ...details, requestId:'req-1000000000001' }
const ref = s => ({ id:s.orders[0].id,revision:s.orders[0].revision })
function reject(s, ...args) {
  const before = structuredClone(s)
  assert.throws(() => apply(s,...args), / \| /)
  assert.deepEqual(s,before)
}
test('hold, change same edition, replace, cancel, prevent double release',() => {
  const s = apply(seed(),'place',hold)
  const first = ref(s)
  assert.equal(s.orders[0].total,2360)
  assert.equal(s.stock.red.color,0)
  reject(s,'place',hold)
  reject(s,'place',{...hold,requestId:hold.requestId+'2'})
  reject(s,'revise',{...first,...details,qty:3})
  apply(s,'revise',{...first,...details,qty:1})
  assert.equal(s.stock.red.color,1)
  reject(s,'cancel',first)
  apply(s,'revise',{...ref(s),...details,record:'odd',edition:'black',qty:3})
  assert.equal(s.orders[0].total,2760)
  assert.equal(s.stock.red.color,2)
  assert.equal(s.stock.odd.black,6)
  const last = ref(s)
  apply(s,'cancel',last)
  assert.deepEqual(s.stock,seed().stock)
  reject(s,'cancel',last)
  reject(s,'cancel',ref(s))
  reject(s,'prepare',ref(s))
  reject(s,'place',hold)
})
test('invalid fields and forged prices never change state',() => {
  const s = seed()
  for (const bad of [{alias:'<test>'},{alias:1},{qty:0},{qty:-1},{qty:4},{qty:1.5},{qty:'1'},
    {record:'__proto__'},{edition:'mint'},{record:['red']},{requestId:'short'},{requestId:null},
    {price:0},{total:123},{buyer:'x'},{stage:'ready'},{revision:7}]) reject(s,'place',{...hold,...bad})
  for (const p of [null,[],{},1]) reject(s,'place',p)
  reject(s,'__reset',{})
  reject(s,'prepare',{...ref(s),alias:'Nico'})
})
test('guest sees only own receipts, staff sees operational fields only',() => {
  const s = apply(seed(),'place',hold,a)
  const own = ref(s)
  const projected = project(s,a)
  assert.equal(projected.orders.length,1)
  assert.equal(projected.orders[0].total,2360)
  assert.equal(projected.stock.red.color,0)
  assert.deepEqual(project(s,b).orders,[])
  assert.equal(project(s,staff).orders.length,3)
  for (const role of [a,staff]) {
    const order = project(s,role).orders[0]
    for (const field of ['requestId','buyer']) assert(!Object.hasOwn(order,field))
  }
  assert(!Object.hasOwn(project(s,staff).orders[0],'total'))
  assert.equal(project(s,owner).orders[0].buyer,a.id)
  for (const action of ['cancel','revise']) {
    assert.equal(authorize(s,action,own,b),false)
    reject(s,action,own,b)
    reject(s,action,own,staff)
    assert.equal(authorize(s,action,own,a),true)
  }
  reject(s,'place',hold,staff)
  reject(s,'prepare',own,b)
  reject(s,'collect',own,a)
  for (const actor of [{role:'owner',id:1},{role:'guest',id:''},{role:'unknown',id:'demo'}]) {
    assert.equal(authorize(s,'place',hold,actor),false)
    assert.deepEqual(project(s,actor).orders,[])
  }
  for (const actor of [a,b,owner,staff]) {
    for (const action of ['__reset','changePrice','toString']) assert.equal(authorize(s,action,{},actor),false)
  }
})
test('only staff and operators fulfill, once in order, no further deduction',() => {
  const s = apply(seed(),'place',hold,a)
  const original = ref(s)
  reject(s,'collect',original,staff)
  apply(s,'prepare',original,staff)
  assert.equal(s.orders[0].stage,'ready')
  reject(s,'prepare',original,staff)
  reject(s,'prepare',ref(s),staff)
  reject(s,'cancel',ref(s),a)
  reject(s,'revise',{...ref(s),...details},a)
  reject(s,'collect',original,owner)
  apply(s,'collect',ref(s),owner)
  assert.equal(s.orders[0].stage,'collected')
  assert.equal(s.stock.red.color,0)
  reject(s,'collect',ref(s),owner)
  reject(s,'cancel',ref(s),owner)
})
test('cannot gain another buyer’s order by probing ids or replaying revisions',() => {
  const s = apply(seed(),'place',hold,a)
  const original = ref(s)
  apply(s,'place',{...hold,record:'blue'},b)
  reject(s,'revise',{...original,...details,record:'odd'},b)
  reject(s,'cancel',original,b)
  apply(s,'cancel',original,a)
  assert.equal(s.stock.blue.color,0)
  assert.equal(s.stock.red.color,2)
  assert.equal(project(s,b).orders[0].stage,'held')
})
