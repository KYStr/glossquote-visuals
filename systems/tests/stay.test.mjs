import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apply,authorize,project,seed} from '../domains/stay.mjs';
import {active,conflict,day,lapsed,plus,roomView,validPeriod} from '../public/stay/rooms.mjs';
const staff={role:'staff',id:'clerk'},owner={role:'owner',id:'owner'},guest={role:'guest',id:'traveller'};
const r=(s,id)=>s.rooms.find(x=>x.id===id);
const roomRef=(s,room)=>({room,revision:r(s,room).revision});
const ref=b=>({id:b.id,revision:b.revision});
const period=(start=1,end=3)=>({start:plus(day(),start),end:plus(day(),end)});
const place=(s,id='404')=>({...roomRef(s,id),people:2,...period()});
function rejects(s,...args){
  const previous=structuredClone(s);
  assert.throws(()=>apply(s,...args),/ \| /);
  assert.deepEqual(s,previous);
}
test('STAY · dates, room capacity, calendar boundaries and duplicate booking',()=>{
  const s=seed(), p=place(s);
  assert(validPeriod(day(),plus(day(),30)));
  assert(validPeriod(plus(day(),364),plus(day(),365)));
  for(const change of [{start:day().slice(0,4)+'-02-30'},{start:null},period(-1,2),period(1,1),period(0,31),period(364,366),
    {people:0},{people:1.5},{people:5},{people:'2'},{payment:0},{revision:'stale'},{room:'000'}]){
    rejects(s,'book',{...p,...change});
  }
  apply(s,'book',p,owner);
  assert.equal(s.bookings.at(-1).total,11200);
  rejects(s,'book',p,staff);
  rejects(s,'book',{...place(s),...period(2,4)},staff);
  assert(!conflict(s,'404',day(),p.start));
  apply(s,'book',{...place(s),...period(0,1)},staff);
  assert.equal(s.bookings.at(-1).total,5600);
});
test('STAY · changing rooms frees the original nights, stale forms fail, cancellation reopens',()=>{
  const s=seed(),p={...place(s),...period(8,10)};
  apply(s,'book',p,staff);
  const b=s.bookings.at(-1),old=ref(b);
  const move={...old,room:'202',...period(8,10),people:1};
  rejects(s,'amend',{...move,...period(2,3)});
  apply(s,'amend',move);
  assert.equal(b.total,7200);
  assert.equal(s.log[0].from.room,'404');
  assert(!conflict(s,'404',p.start,p.end));
  assert(conflict(s,'202',p.start,p.end));
  rejects(s,'cancel',old);
  rejects(s,'checkIn',ref(b));
  rejects(s,'amend',{...move,...ref(b)});
  apply(s,'cancel',ref(b));
  assert(!conflict(s,'202',p.start,p.end));
  rejects(s,'cancel',ref(b));
});
test('STAY · complete same-day turnover with rework and independent staff history',()=>{
  const s=seed(),id='201',room=r(s,id);
  const [out,arrive]=s.bookings.filter(b=>b.room===id);
  const state=()=>roomView(s,room,day()).status;
  const next=action=>apply(s,action,roomRef(s,id),staff);
  assert.equal(state(),'occupied');
  assert.equal(roomView(s,room,plus(day(),1)).status,'booked');
  rejects(s,'checkIn',ref(arrive));
  apply(s,'checkOut',ref(out),owner);
  assert.equal(state(),'dirty');
  rejects(s,'approve',roomRef(s,id));
  rejects(s,'checkIn',ref(arrive));
  const key=roomRef(s,id);
  next('startClean');
  rejects(s,'finishClean',key);
  next('finishClean');
  assert.equal(state(),'inspect');
  rejects(s,'checkIn',ref(arrive));
  rejects(s,'returnClean',{...roomRef(s,id),reason:'broken'});
  apply(s,'returnClean',{...roomRef(s,id),reason:'bath'},staff);
  assert.equal(room.reason,'bath');
  next('startClean');next('finishClean');
  assert(!room.reason);
  next('approve');
  assert.equal(state(),'booked');
  apply(s,'checkIn',ref(arrive),staff);
  assert.equal(state(),'occupied');
  rejects(s,'checkIn',ref(arrive));
  assert.equal(project(s,owner).log[0].actorId,staff.id);
  assert(project(s,staff).log.every(row=>!('actorId' in row)));
});
test('STAY · maintenance lock excludes active reservations and occupants, not past no-shows',t=>{
  const s=seed(),id='204',b=s.bookings.find(x=>x.room===id);
  const lock=room=>({...roomRef(s,room),reason:'ac'});
  rejects(s,'lock',lock(id));
  rejects(s,'lock',lock('303'));
  rejects(s,'book',place(s,'403'));
  const future=Date.parse(b.end+'T00:00:00+08:00');
  t.mock.method(Date,'now',()=>future);
  assert(lapsed(b));assert(!active(b));assert.equal(roomView(s,r(s,id),day()).status,'ready');
  rejects(s,'checkIn',ref(b));
  rejects(s,'cancel',ref(b));
  rejects(s,'amend',{...ref(b),room:id,people:1,...period()});
  rejects(s,'lock',lock('303'));
  apply(s,'lock',lock(id));
  assert.equal(r(s,id).condition,'locked');
  rejects(s,'book',place(s,id));
  apply(s,'unlock',roomRef(s,id));
  assert.equal(r(s,id).condition,'inspect');
  apply(s,'approve',roomRef(s,id));
  assert.equal(r(s,id).condition,'ready');
});
test('STAY · staff scope and prior reset protection',()=>{
  const s=seed(),p=place(s),other=seed();
  for(const actor of [guest,null,{id:'',role:'staff'},{id:'fake',role:'visitor'}]){
    assert.deepEqual(project(s,actor),{});
    assert(!authorize(s,'book',p,actor));
    rejects(s,'book',p,actor);
  }
  rejects(other,'book',p,staff);
  rejects(other,'checkOut',ref(s.bookings[0]),staff);
  assert(!authorize(s,'__reset',{},staff));
  assert(!authorize(s,'amend',null,staff));
  assert(!authorize(s,'book',{...p,guest:'text'},owner));
});
