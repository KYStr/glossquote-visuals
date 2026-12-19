import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed,apply,authorize,project} from '../domains/ridge.mjs'
import {openWorkspace} from '../workspace.mjs'
import {trips,gear,totalFor,seats} from '../public/ridge/trips.mjs'
import {terrain,track,stops,project as position,camera} from '../public/ridge/survey.mjs'

const guest={role:'guest',id:'taro'},other={role:'guest',id:'yuki'}
const owner={role:'owner',id:'owner'},staff={role:'staff',id:'staff'}
const base={alias:'Aria',trip:'cloud',date:'2027-04-10',party:2,gear:'pack'}
const spec=(v={})=>{
  const p={...base,...v}
  return {...p,total:totalFor(p)}
}
const order=(v={})=>({...spec(v),requestId:'order-ridge-000100'})
const key=b=>({id:b.id,revision:b.revision})
function reject(s,op,p,a){
  const original=structuredClone(s)
  assert.throws(()=>apply(s,op,p,a),/ \| /)
  assert.deepEqual(s,original)
}

test('ridge • 3 treks × 4 equipment options × 4 party sizes, no client pricing',()=>{
  for(const [index,trip] of trips.entries())for(const [g,kit] of gear.entries())for(let party=1;party<=4;party++){
    const s=seed()
    const p=order({party,trip:trip.id,date:trip.dates[1],gear:kit.id})
    reject(s,'reserve',{...p,total:p.total-1},guest)
    apply(s,'reserve',p,guest)
    const booking=project(s,guest).bookings[0]
    assert.equal(booking.total,([1680,4680,7980][index]+[0,180,320,450][g])*party)
    assert.equal(booking.status,'pending')
    assert.equal(seats(s,trip,p.date),trip.capacity-party)
  }
})
test('ridge • reject forged, malformed, duplicate and over-capacity requests atomically',()=>{
  const s=seed()
  for(const patch of [{id:'x'},{alias:'<> X'},{alias:' '},{alias:'A\nB'},{alias:'山'.repeat(21)},
    {alias:'1'},{alias:'Pine '},{alias:['X']},{requestId:'short'},{requestId:'A'.repeat(65)},
    {trip:'constructor'},{trip:['cloud']},{gear:3},{gear:'__proto__'},{date:trips[0].dates[0]},
    {date:'2027-05-08'},{party:1.5},{party:5},{party:0},{party:'2'},{total:'10000'}]){
    reject(s,'reserve',{...order(),...patch},guest)
  }
  reject(s,'reserve',{},guest)
  reject(s,'reserve',null,guest)
  apply(s,'reserve',order({party:4}),guest)
  const b=s.bookings[0],before=key(b)
  assert.equal(seats(s,trips[1],base.date),0)
  reject(s,'reserve',order({party:1}),other)
  reject(s,'change',{...spec({party:3,date:'2027-05-08'}),...before},guest)
  reject(s,'change',{...spec({party:4}),...before},guest)
  apply(s,'change',{...spec({gear:'set',party:4}),...before},guest)
  assert.equal(seats(s,trips[1],base.date),0)
  reject(s,'cancel',before,guest)
  apply(s,'change',{...spec({date:trips[1].dates[1]}),...key(b)},guest)
  assert.equal(seats(s,trips[1],base.date),4)
  assert.equal(seats(s,trips[1],b.date),4)
  apply(s,'cancel',key(b),guest)
  assert.equal(seats(s,trips[1],b.date),6)
  reject(s,'reserve',order(),guest)
  reject(s,'change',{...key(b),...spec()},guest)
  reject(s,'cancel',key(b),guest)
  reject(s,'accept',key(b),staff)
})
test('ridge • guest privacy, guide permissions, stale revisions and terminal check-in',()=>{
  const s=seed()
  apply(s,'reserve',order(),guest)
  const b=s.bookings[0],pending=key(b)
  const foreign=project(s,other)
  assert.deepEqual(foreign.bookings,[])
  assert(!JSON.stringify(foreign).includes(b.alias))
  assert.equal(seats(foreign,trips[1],b.date),2)
  const visible=project(s,guest)
  assert.equal(visible.bookings.length,1)
  assert.equal(visible.bookings[0].total,b.total)
  assert.equal(seats(visible,trips[1],b.date,b.id),4)
  assert(!/buyer|requestId/.test(JSON.stringify(visible)))
  assert(!/total|buyer|requestId/.test(JSON.stringify(project(s,staff))))
  for(const a of [other,owner,staff,{id:guest.id,role:'fake'}]){
    assert.equal(authorize(s,'cancel',pending,a),false)
    reject(s,'cancel',pending,a)
    reject(s,'change',{...spec({party:1}),...pending},a)
  }
  reject(s,'accept',pending,guest)
  reject(s,'checkin',pending,owner)
  reject(s,'reserve',order(),staff)
  reject(s,'unknown',pending,owner)
  assert.equal(authorize(s,'accept',pending,staff),true)
  apply(s,'accept',pending,staff)
  reject(s,'accept',pending,owner)
  reject(s,'checkin',pending,staff)
  reject(s,'checkin',key(b),guest)
  apply(s,'change',{...key(b),...spec({trip:'amber',date:'2027-04-09'})},guest)
  assert.equal(b.status,'pending')
  assert.equal(b.total,16600)
  apply(s,'accept',key(b),owner)
  const accepted=key(b)
  apply(s,'checkin',accepted,staff)
  assert.equal(b.status,'arrived')
  assert.equal(seats(s,trips[2],b.date),3)
  reject(s,'checkin',accepted,staff)
  reject(s,'checkin',key(b),staff)
  reject(s,'cancel',key(b),guest)
  reject(s,'change',{...key(b),...spec({alias:'Iris'})},guest)
})
test('ridge • demo and owner book independently, release confirmed seats and isolate samples',()=>{
  for(const a of [undefined,owner]){
    const s=seed()
    reject(s,'cancel',key(s.bookings[0]),a)
    apply(s,'reserve',order(),a)
    const b=s.bookings[0]
    apply(s,'accept',key(b),a)
    apply(s,'cancel',key(b),a)
    assert.equal(b.status,'cancelled')
    assert.equal(seats(s,trips[1],b.date),4)
  }
})
test('ridge • shared workspace serializes competing writes, projects guests and rejects replay',async()=>{
  const store=await openWorkspace({databasePath:':memory:'})
  try{
    const domain={seed,project,run:(s,{action,payload},actor)=>apply(s,action,payload,actor)}
    const access=(token,command)=>store.access(token,'example','ridge',domain,command)
    const credentials=username=>({username,password:'fictional-ridge-2027'})
    const {token}=await store.account('register',{...credentials('guide'),name:'Ridge',slug:'ridge'})
    await store.account('add',{...credentials('visitor'),role:'guest'},token)
    const client=(await store.account('login',credentials('visitor'))).token
    const initial=await access(client)
    assert.deepEqual(initial.state.bookings,[])
    const command={version:initial.version,action:'reserve',payload:order()}
    const results=await Promise.allSettled([access(client,command),access(client,command)])
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
    assert.equal(results.find(r=>r.status==='rejected').reason.status,409)
    await assert.rejects(access(client,{...command,version:1}),/Already submitted/)
    const after=await access(token)
    assert.equal(after.version,1)
    const ref=key(after.state.bookings[0])
    await access(token,{version:1,action:'accept',payload:ref})
    assert.equal((await access(client)).state.bookings[0].status,'accepted')
    await assert.rejects(access(client,{version:2,action:'cancel',payload:ref}),/Booking changed/)
    assert.equal((await access(token)).version,2)
    assert.equal((await access('')).version,0)
  }finally{await store.close()}
})
test('ridge • all 133 elevations, distances and camps match the triangulated surface',()=>{
  const {at}=terrain()
  let length=0,old=track(0)
  const points=trips[2].points
  assert.equal(points.length,133)
  points.forEach(([distance,height],i)=>{
    const [x,z]=track(i/4)
    length+=Math.hypot(x-old[0],z-old[1])
    assert.equal(distance,Math.round(length*200))
    assert.equal(height,Math.round(1000*at(x,z))+1000)
    old=[x,z]
  })
  for(const [idx,k] of stops.entries()){
    assert.equal(trips[idx].stop,k*4)
    const [x,z]=track(k)
    for(const a of [320/620,390/844,768/1024,1.6])for(const fly of [0,.5,1]){
      const [u,v]=position([x,at(x,z),z],camera(a,0,0,1,fly))
      assert(u>.1&&u<.9&&v>.1&&v<.85)
    }
  }
})
