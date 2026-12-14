import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apply, authorize, project, seed } from '../domains/morrow.mjs'
import { localDay } from '../public/morrow/collection.mjs'

const guest = { role: 'guest', id: 'fern' }
const other = { role: 'guest', id: 'iris' }
const staff = { role: 'staff', id: 'florist' }
const owner = { role: 'owner', id: 'boss' }
const details = () => ({
  flower:'velvet', size:'petite', alias:' 金魚 ', day:localDay(1), message:'<i>Stay</i> & bloom.\n明日見！',
})
const place = () => ({ ...details(), requestId:'new-request-01' })

function rejects(state, action, payload, actor) {
  const before = structuredClone(state)
  assert.throws(() => apply(state, action, payload, actor), /[^|]+ \| [^|]+/)
  assert.deepEqual(state, before)
}

test('anonymous orders can be repriced and revised, and progress through all four florist actions', () => {
  const s = apply(seed(), 'place', place())
  const [o] = s.orders
  assert.match(o.code, /^MW-[A-F0-9]{6}$/)
  assert.equal(o.total, 2680)
  assert.equal(o.alias, '金魚')
  assert.equal(o.message, details().message)
  const key = {code:o.code}
  const update = {...details(), ...key, day:localDay(30), flower:'moon', size:'grand', message:''}
  apply(s, 'amend', update)
  assert.equal(o.total, 3980)
  assert.equal(o.day, localDay(30))
  assert.equal(o.message, '')
  rejects(s, 'ready', key, staff)
  for (const [action,stage] of Object.entries({accept:'accepted', arrange:'making', ready:'ready', collect:'collected'})) {
    assert.equal(authorize(s,action,key,staff), true)
    apply(s,action,key,staff)
    assert.equal(o.stage, stage)
    rejects(s,action,key,staff)
    rejects(s,'cancel',key)
    rejects(s,'amend',update)
  }
  rejects(s,'place',place())
  assert.deepEqual(JSON.parse(JSON.stringify(s)),s)
})

test('guest projection excludes all other receipts, private fields and florist operations', () => {
  const s = seed()
  assert.deepEqual(project(s,guest),{orders:[]})
  apply(s,'place',place(),guest)
  const key = {code:s.orders[0].code}
  apply(s,'place',{...place(),alias:'Someone else'},other)
  const mine = project(s,guest)
  assert.deepEqual(mine.orders.map(o=>o.code),[key.code])
  assert.ok(!JSON.stringify(mine).includes('Someone else'))
  assert.equal(project(s,staff).orders.length,4)
  for (const view of [mine, project(s,staff)]) for (const row of view.orders) {
    assert.ok(!('customer' in row || 'requestId' in row))
  }
  for (const [action,payload] of [['amend',{...details(), ...key}],['cancel',key]]) {
    assert.equal(authorize(s,action,payload,guest),true)
    assert.equal(authorize(s,action,payload,other),false)
    rejects(s,action,payload,other)
    rejects(s,action,payload,staff)
  }
  rejects(s,'place',place(),staff)
  for (const action of ['accept','arrange','ready','collect','__reset','constructor','__proto__','toString']) {
    assert.equal(authorize(s,action,key,guest),false)
    rejects(s,action,key,guest)
  }
  for (const actor of [null, {role:'guest',id:1}, {role:'x',id:'fern'}]) {
    assert.deepEqual(project(s,actor),{orders:[]})
    rejects(s,'place',place(),actor)
  }
  apply(s,'amend',{...details(),...key,size:'classic'},guest)
  assert.equal(project(s,guest).orders[0].total,3480)
  apply(s,'cancel',key,guest)
  assert.equal(project(s,guest).orders[0].stage,'cancelled')
  rejects(s,'accept',key,staff)
  rejects(s,'cancel',key,guest)
  assert.deepEqual(project(s,owner),s)
})

test('verifies prices, types, dates, text limits and exact payloads before mutation', () => {
  const s = seed()
  for (const change of [
    {flower:'__proto__'},{flower:['velvet']},{size:'constructor'},{size:null},
    {day:localDay(0)},{day:localDay(31)},{day:'2030-02-30'},{day:localDay(1)+'T00:00Z'},
    {alias:' '},{alias:'a'.repeat(21)},{alias:'a\nb'},{alias:{id:'a'}},{message:null},
    {message:'\u202e'},{message:'\ud800'},{message:'\0'},{message:'x'.repeat(81)},
    {message:'a\nb\nc\nd\ne\nf'},{requestId:''},{requestId:[]},{total:0},{customer:'fern'},{stage:'ready'},
  ]) rejects(s,'place',{...place(),...change},owner)
  for (const payload of [null, {}, [], 1]) rejects(s,'place',payload)
  apply(s,'place',{...place(),alias:'花'.repeat(20),message:'花'.repeat(80)},owner)
  const key = {code:s.orders[0].code}
  rejects(s,'accept',{...key,stage:'collected'},staff)
  rejects(s,'collect',{code:'MW-000000'},staff)
  rejects(s,'accept',{code:'bad'},staff)
  apply(s,'accept',key,owner)
  assert.equal(s.orders[0].stage,'accepted')
})

test('duplicate clicks, replay and collision with a second request are rejected', () => {
  const s = apply(seed(),'place',place(),guest)
  const second = {...place(),requestId:'second-request'}
  rejects(s,'place',place(),guest)
  rejects(s,'place',second,guest)
  rejects(s,'place',{...place(),size:'grand'},guest)
  apply(s,'place',{...second,size:'grand'},guest)
  rejects(s,'amend',{...details(),code:s.orders[0].code},guest)
  apply(s,'cancel',{code:s.orders[1].code},guest)
  rejects(s,'place',place(),guest)
  apply(s,'place',{...second,requestId:'third-request'},guest)
  assert.equal(new Set(s.orders.map(o=>o.code)).size,s.orders.length)
})

test('Taipei midnight and calendar overflow', () => {
  const now = Date.UTC(2028,1,28,15,59,59,999)
  assert.equal(localDay(0,now),'2028-02-28')
  assert.equal(localDay(0,now+1),'2028-02-29')
  assert.equal(localDay(1,now+1),'2028-03-01')
})

test('a malformed place request never discloses a matching pickup code or stage', () => {
  const s = seed()
  const original = structuredClone(s)
  for (const code of [...s.orders.map(o=>o.code), 'MW-000000']) {
    assert.throws(() => apply(s,'place',{ ...place(), code },guest),
      { message: '請核對訂單欄位。 | Check the order details.' })
  }
  assert.deepEqual(s, original)
})
