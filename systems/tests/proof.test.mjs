import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, seed } from '../domains/proof.mjs'
import { services, taipeiDay } from '../public/proof/quote.mjs'

const current = s => s.versions.at(-1)
const payload = s => {
  const {version, items, discount, validUntil} = current(s)
  return {version, items:structuredClone(items), discount, validUntil}
}
const send = s => apply(s,'send',payload(s))
const respond = (s,action,fields = {}) => apply(s,action,{version:current(s).version,...fields})

function rejected(state, action, data, expected = /.+ \| .+/) {
  const before = structuredClone(state)
  assert.throws(() => apply(state,action,data), error => {
    assert.equal(error.constructor,Error)
    assert.match(error.message, /.+ \| .+/)
    return expected.test(error.message)
  })
  assert.deepEqual(state,before)
}

test('seed is JSON-safe, dates use Taipei days and a fresh quote has its own identity', () => {
  const s = seed()
  assert.deepEqual(JSON.parse(JSON.stringify(s)),s)
  assert.notEqual(s.id,seed().id)
  assert.equal(current(s).status,'draft')
  assert.equal(current(s).validUntil,taipeiDay(14))
  assert.equal(current(s).total,87400)
  assert.equal(s.versions[0].total,78000)
})

test('save, send, request, revise, resend and approve preserve both earlier quotes', () => {
  let s = seed()
  const original = structuredClone(s.versions[0])
  const data = { ...payload(s),items:[{service:'web',quantity:3,price:101}],discount:50,validUntil:taipeiDay() }
  s = apply(s,'save',data)
  data.items[0].price = 42
  assert.equal(current(s).items[0].price,101)
  assert.equal(current(s).subtotal,303)
  assert.equal(current(s).deduction,152)
  assert.equal(current(s).total,151)
  s = send(JSON.parse(JSON.stringify(s)))
  assert.equal(current(s).status,'sent')
  assert.equal(current(s).sent,taipeiDay())
  s = respond(s,'request',{note:'  請調成兩份。  '})
  assert.equal(current(s).note,'請調成兩份。')
  const prior = structuredClone(current(s))
  s = respond(s,'revise')
  assert.equal(current(s).version,prior.version + 1)
  assert.equal(current(s).note,undefined)
  assert.equal(current(s).responded,undefined)
  assert.equal(current(s).sent,undefined)
  const edited = payload(s)
  edited.items[0].quantity = 2
  s = apply(s,'send',edited)
  current(s).total = 0
  s = respond(s,'approve')
  assert.equal(current(s).total,101)
  assert.equal(current(s).status,'approved')
  assert.equal(current(s).responded,taipeiDay())
  assert.deepEqual(s.versions.slice(0,-1),[original,prior])
  for (const action of ['save','send','request','revise','approve']) {
    rejected(s,action, ['save','send'].includes(action) ? payload(s) :
      {version:current(s).version,...(action === 'request' ? {note:'edit'} : {})},/locked/)
  }
})

test('stale and duplicate responses never approve the wrong quote', () => {
  const draft = seed()
  const version = current(draft).version
  for (const action of ['approve','request','revise']) {
    rejected(draft,action,{version,...(action === 'request' && {note:'test'})})
  }
  const sent = send(draft)
  rejected(sent,'send',payload(draft))
  rejected(sent,'save',payload(draft))
  const changes = respond(sent,'request',{note:'test'})
  rejected(changes,'request',{version,note:'test'})
  rejected(changes,'approve',{version})
  for (const previous of [sent,changes]) {
    const newer = respond(previous,'revise')
    rejected(newer,'revise',{version})
    rejected(newer,'approve',{version})
    rejected(newer,'send',payload(draft))
    const latest = send(newer)
    for (const v of [version,null,String(version+1),version+2]) {
      rejected(latest,'approve',{version:v},/latest version/)
      rejected(latest,'request',{version:v,note:'test'},/latest version/)
    }
  }
})

test('valid until the end of the Taipei date, expiry blocks review but permits revision', t => {
  const beforeMidnight = new Date(taipeiDay() + 'T23:59:59.999+08:00')
  t.mock.timers.enable({apis:['Date'],now:beforeMidnight.getTime()})
  const draft = seed()
  const sent = apply(draft,'send',{...payload(draft),validUntil:taipeiDay()})
  assert.equal(respond(sent,'approve').versions.at(-1).status,'approved')
  t.mock.timers.tick(1)
  const version = current(sent).version
  rejected(sent,'approve',{version},/expired/)
  rejected(sent,'request',{version,note:'late'},/expired/)
  const revised = respond(sent,'revise')
  assert.equal(current(revised).validUntil,taipeiDay(14))
  assert.equal(current(respond(send(revised),'approve')).status,'approved')
})

test('malformed dates, incomplete input and forged amount fields are refused', () => {
  const draft = seed()
  const data = payload(draft)
  const nextYear = Number(taipeiDay().slice(0,4)) + 1
  for (const validUntil of ['',null,{},0,taipeiDay(-1),nextYear+'-02-30',nextYear+'-13-01',taipeiDay()+'T23:59:59Z']) {
    rejected(draft,'send',{...data,validUntil})
  }
  for (const field of ['total','subtotal','deduction','status','created','number','note']) {
    rejected(draft,'save',{...data,[field]:0})
  }
  for (const v of [undefined,null,{},[],true,123,'send']) rejected(draft,'send',v)
  rejected(draft,'__reset',data)
  const sent = send(draft)
  rejected(sent,'approve',{version:data.version,total:0})
  for (const note of ['', '   ',9, [], '\u0000','a'.repeat(501)]) rejected(sent,'request',{version:data.version,note})
  assert.equal(current(respond(sent,'request',{note:'a'.repeat(500)})).note.length,500)
})

test('service whitelist, integer bounds, discount and money integrity', () => {
  const s = seed()
  const data = payload(s)
  const item = data.items[0]
  for (const items of [null,false,[],[null],[{}],[item,item],[{...item,amount:1}],
    [{...item,service:'__proto__'}],[{...item,service:'custom'}],Array(11).fill(item)]) {
    rejected(s,'send',{...data,items})
  }
  for (const [field, max] of [['quantity',999],['price',9999999],['discount',100]]) {
    for (const value of [-1,1.5,max+1,null,NaN,Infinity,true,'1',[],{},...(field === 'discount' ? [] : [0])]) {
      const edit = field === 'discount' ? {discount:value} : {items:[{...item,[field]:value}]}
      rejected(s,'send',{...data,...edit})
    }
  }
  const items = services.map(({id}) => ({service:id,price:9999999,quantity:999}))
  const full = current(apply(s,'send',{...data,items,discount:0}))
  assert.equal(full.total,9999999 * 999 * services.length)
  assert.ok(Number.isSafeInteger(full.total * 100))
  assert.equal(current(apply(s,'send',{...data,items,discount:100})).total,0)
})
