import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, seed, authorize, project } from '../domains/proof.mjs'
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

const owner = {role:'owner', id:'manager'}
const staff = {role:'staff', id:'designer'}
const guest = {role:'guest', id:'client'}
const account = {name:'Echo Demo',contact:'Test Contact',email:'alias@echo.example'}
const profile = { ...account,internalNote:'Private memo' }
const run = (s,who,action,data={}) => apply(s,action,{version:current(s).version,...data},who)
const approve = s => run(apply(s,'send',payload(s),staff),guest,'approve')

test('only designers maintain contacts and prepare quotes, only clients review as guests', () => {
  const before = run(seed(),owner,'updateClient',profile)
  const s = run(before,staff,'updateClient',{...account,contact:'Updated contact'})
  assert.equal(s.client.internalNote,profile.internalNote)
  assert.equal(project(s,staff).client.contact,'Updated contact')
  assert.equal(project(s,staff).client.internalNote,undefined)
  assert.equal(project(s,guest).versions.length,1)
  assert.equal(project(s,guest).client,undefined)
  assert.equal(authorize(s,'updateClient',profile,staff),false)
  assert.throws(() => run(s,staff,'updateClient',profile))
  for (const who of [staff,guest,{role:'other',id:'1'},{role:'owner',id:''},null]) {
    for (const action of ['__reset','issue','recordPayment','remind','constructor','unknown']) {
      assert.equal(authorize(s,action,{},who),false)
      assert.throws(() => run(s,who,action))
    }
  }
  for (const action of ['save','send','revise','updateClient','approve','request']) {
    assert.equal(authorize(s,action,payload(s),guest),false)
    assert.throws(() => apply(s,action,payload(s),guest))
  }
  const sent = apply(s,'send',payload(s),staff)
  const version = current(sent).version
  assert.equal(authorize(sent,'approve',{version},guest),true)
  assert.equal(authorize(sent,'request',{version},guest),true)
  assert.throws(() => run(sent,staff,'approve'))
  assert.throws(() => run(sent,staff,'request',{note:'forbidden'}))
  assert.throws(() => run(sent,guest,'approve',{version:version-1}))
  const changes = run(sent,guest,'request',{note:'Another poster'})
  assert.equal(current(project(changes,staff)).note,'Another poster')
  const draft = run(sent,staff,'revise')
  assert.equal(current(project(draft,guest)).status,'replaced')
  assert.equal(current(project(draft,guest)).version,version)
  assert.throws(() => run(draft,guest,'approve',{version}))
})

test('client and contract snapshot survives profile changes, guest and staff projections exclude collections', () => {
  const s = run(seed(),owner,'updateClient',profile)
  const locked = approve(s)
  const renamed = run(locked,owner,'updateClient',{...profile,name:'Next client'})
  assert.deepEqual(locked.contract,renamed.contract)
  assert.equal(renamed.contract.clientName,profile.name)
  assert.equal(current(renamed).clientName,profile.name)
  const billed = run(renamed,owner,'issue',{installment:1})
  const paid = run(billed,owner,'recordPayment',{installment:1,amount:5000,reference:'Secret receipt'})
  current(paid).privateField = 'Sensitive'
  paid.someNewPrivateField = 'Another secret'
  for (const who of [staff,guest]) {
    const visible = project(paid,who)
    assert.equal(visible.ledger,undefined)
    assert.deepEqual(visible.contract,locked.contract)
    assert.doesNotMatch(JSON.stringify(visible),/Private memo|Secret receipt|Sensitive|Another secret/)
  }
  assert.doesNotMatch(JSON.stringify(project(paid,guest)),/Next client|Test Contact|alias@/)
  assert.equal(project(paid,owner).ledger[0].payments[0].by,owner.id)
  assert.throws(() => project(paid,{role:'unknown',id:'bad'}))
})

test('two installments reconcile odd totals, partial payments and reminders without overpayment', () => {
  const draft = seed()
  const first = {installment:1}
  const second = {installment:2}
  assert.throws(() => run(draft,owner,'issue',first))
  const sent = apply(draft,'send',{ ...payload(draft),items:[{service:'web',quantity:1,price:101}],discount:0 })
  const locked = run(sent,guest,'approve')
  assert.deepEqual(locked.contract.installments,[
    {id:1,amount:51,dueOn:taipeiDay()}, {id:2,amount:50,dueOn:taipeiDay(30)},
  ])
  const receipt = {...first,amount:20,reference:'A-01'}
  assert.throws(() => run(locked,owner,'recordPayment',receipt))
  assert.throws(() => run(locked,owner,'remind',first))
  for (const installment of [0,3,'1',null]) assert.throws(() => run(locked,owner,'issue',{installment}))
  assert.throws(() => run(locked,owner,'issue',{...first,amount:42}))
  const billed = run(locked,owner,'issue',first)
  assert.throws(() => run(billed,owner,'issue',first))
  const partial = run(billed,owner,'recordPayment',receipt)
  assert.deepEqual(billed.ledger[0].payments,[])
  for (const amount of [0,-1,'2',null,1.2,32,Infinity]) {
    assert.throws(() => run(partial,owner,'recordPayment',{...first,amount,reference:'ref'}))
  }
  for (const reference of ['', ' a-01 ', 'a'.repeat(49),{}, 'x\ny']) {
    assert.throws(() => run(partial,owner,'recordPayment',{...receipt,reference}))
  }
  const logged = run(partial,owner,'remind',first)
  assert.equal(logged.ledger[0].reminders[0].amount,31)
  assert.throws(() => run(logged,owner,'remind',first))
  const deposit = run(logged,owner,'recordPayment',{...first,amount:31,reference:'A-02'})
  assert.throws(() => run(deposit,owner,'remind',first))
  assert.throws(() => run(deposit,owner,'recordPayment',{...receipt,reference:'A-03'}))
  const final = run(deposit,owner,'issue',second)
  assert.throws(() => run(final,owner,'recordPayment',{...receipt,...second}))
  const paid = run(final,owner,'recordPayment',{...second,amount:50,reference:'B-01'})
  assert.equal(paid.ledger.flatMap(b=>b.payments).reduce((sum,p)=>sum+p.amount,0),101)
  assert.deepEqual(current(paid),current(locked))
  assert.throws(() => run(paid,staff,'revise'))
})

test('old quotes and zero balance remain usable, contact validation is strict', () => {
  const {id,number,versions} = seed()
  const legacy = {id,number,versions}
  const migrated = approve(legacy)
  delete migrated.client
  delete migrated.ledger
  delete migrated.contract
  delete current(migrated).clientName
  assert.equal(project(migrated,guest).contract.total,87400)
  assert.equal(run(migrated,owner,'issue',{installment:1}).ledger[0].amount,43700)
  for (const patch of [{email:'bad'}, {contact:''},{name:'x'.repeat(61)}, {internalNote:9}, {extra:'?' }]) {
    assert.throws(() => run(legacy,owner,'updateClient',{...profile,...patch}))
  }
  const free = respond(apply(legacy,'send',{...payload(legacy),discount:100}),'approve')
  assert.equal(free.contract.total,0)
  assert.throws(() => run(free,owner,'issue',{installment:1}))
})
