import { test } from 'node:test';
import assert from 'node:assert/strict';
import {seed,apply,project,authorize} from '../domains/pelagic.mjs';
import {capacity,dates,expired,times,occupancy,remaining,total} from '../public/pelagic/sessions.mjs';

const guest={id:'sea-A',role:'guest'},other={id:'sea-B',role:'guest'};
const staff={id:'door',role:'staff'},owner={id:'owner',role:'owner'};
const booking=(extra={})=>({date:dates()[0],time:times[0],adult:2,concession:1,requestId:'test-request-93',...extra});
const ref=({id,revision})=>({id,revision});
const revised=(order,extra={})=>({...ref(order),date:dates()[1],time:times[2],adult:1,concession:3,...extra});
const left=(state,o)=>remaining(occupancy(state.orders),o);
function rejected(s,action,payload,actor,pattern=/ \| /){
  const before=structuredClone(s);
  assert.throws(()=>apply(s,action,payload,actor),pattern);
  assert.deepEqual(s,before);
}

test('Taipei dates, initial inventory and totals',()=>{
  const state=seed();
  assert.equal(dates().length,7);
  assert.deepEqual(times.map(time=>left(state,booking({time}))),[19,1,0]);
  for(const o of state.orders)assert.equal(o.total,total(o));
  apply(state,'book',booking());
  const o=state.orders[0];
  assert.equal(o.total,1280);
  assert.equal(o.buyer,'demo');
  assert.equal(left(state,o),16);
  rejected(state,'book',booking());
  rejected(state,'book',booking({date:dates()[2]}));
});
test('strict field validation, dates, counts, totals and role spoofing',()=>{
  const s=seed();
  for(const fields of [{adult:0,concession:0},{adult:-1},{adult:2.5},{adult:'1'},{concession:NaN},{concession:true},
    {adult:8,concession:1},{date:'2020-01-01'},{date:dates()[6]+'Z'},{time:'21:00'},{requestId:null},
    {requestId:'#'},{requestId:'a'.repeat(65)},{total:1},{status:'checked'},{buyer:other.id},{revision:1}]){
    rejected(s,'book',booking(fields),guest);
  }
  for(const data of [undefined,{},null,[],1,'ticket'])rejected(s,'book',data,guest);
  for(const action of ['__reset','void','__proto__','toString'])rejected(s,action,{},owner);
  apply(s,'book',booking({adult:0,concession:8}),guest);
  assert.equal(s.orders[0].total,2560);
});
test('last seat, same-session reuse on sellout, atomic move, stale revision and cancellation',()=>{
  const s=seed();
  const last=booking({time:times[1],adult:1,concession:0});
  apply(s,'book',last,guest);
  const o=s.orders[0],old=ref(o);
  assert.equal(left(s,last),0);
  rejected(s,'book',last,other,/Not enough places/);
  rejected(s,'revise',revised(o,{date:last.date,time:times[2]}),guest,/Not enough places/);
  apply(s,'revise',revised(o,{date:last.date,time:last.time,adult:0,concession:1}),guest);
  assert.equal(left(s,o),0);
  assert.equal(o.total,320);
  rejected(s,'cancel',old,guest);
  rejected(s,'checkIn',old,staff);
  rejected(s,'revise',revised(o,{date:last.date,time:last.time,adult:0,concession:1}),guest);
  const next=revised(o),before=left(s,next);
  apply(s,'revise',next,guest);
  assert.equal(o.revision,3);
  assert.equal(left(s,last),1);
  assert.equal(left(s,next),before-4);
  apply(s,'cancel',ref(o),guest);
  assert.equal(left(s,next),before);
  rejected(s,'cancel',ref(o),guest);
  rejected(s,'checkIn',ref(o),staff);
  rejected(s,'revise',revised(o),owner);
  assert.equal(left(s,next),before);
});
test('guest sees only their bookings and aggregate availability, staff has no sales or customer data',()=>{
  const s=seed();
  apply(s,'book',booking(),guest);
  const first=s.orders[0];
  apply(s,'book',booking(),other);
  const mine=project(s,guest);
  assert.equal(mine.orders.length,1);
  assert.equal(mine.orders[0].id,first.id);
  assert.equal(mine.orders[0].total,1280);
  assert.equal(remaining(mine.used,first),13);
  assert(!JSON.stringify(mine).includes(s.orders[0].id));
  const team=project(s,staff);
  assert.equal(team.orders.length,s.orders.length);
  assert(team.orders.every(o=>!('buyer' in o||'total' in o||'requestId' in o)));
  assert.equal(project(s,owner).orders.length,s.orders.length);
  for(const actor of [guest,other,staff,{role:'director',id:'staff'},{role:'owner',id:9}]){
    assert(!authorize(s,'__reset',{},actor));
  }
  assert.throws(()=>project(s,{role:'admin',id:'admin'}));
  rejected(s,'cancel',ref(first),other);
  rejected(s,'revise',revised(first),other);
  rejected(s,'checkIn',ref(first),guest);
  rejected(s,'book',booking(),staff);
  rejected(s,'revise',revised(first),staff);
  rejected(s,'cancel',ref(first),staff);
  rejected(s,'checkIn',{...ref(first),status:'reserved'},staff);
  rejected(s,'checkIn',{...ref(first),revision:'1'},staff);
  const before=left(s,first);
  apply(s,'checkIn',ref(first),staff);
  assert.equal(first.status,'checked');
  assert.equal(left(s,first),before);
  rejected(s,'checkIn',ref(first),staff);
  rejected(s,'cancel',ref(first),guest);
  rejected(s,'revise',revised(first),guest);
  assert.equal(project(s,guest).orders[0].status,'checked');
});
test('Taipei midnight preserves an upcoming ticket and start time locks a missed ticket',t=>{
  const day=dates()[0];
  const midnight=Date.parse(day+'T00:00:00+08:00');
  t.mock.timers.enable({apis:['Date'],now:midnight-3000});
  const s=seed();
  apply(s,'book',booking(),guest);
  const o=s.orders[0];
  assert.equal(o.date,day);
  t.mock.timers.setTime(midnight);
  assert(!dates().includes(day));
  assert(!expired(o));
  rejected(s,'revise',revised(o,{date:day}),guest,/seven nights/);
  const move=structuredClone(s);
  apply(move,'revise',revised(o),guest);
  assert.equal(move.orders[0].date,dates()[1]);
  t.mock.timers.setTime(midnight+18*3600000-1);
  assert(!expired(o));
  apply(structuredClone(s),'checkIn',ref(o),staff);
  t.mock.timers.setTime(midnight+18*3600000);
  assert(expired(o));
  for(const actor of [guest,owner,undefined]){
    rejected(s,'revise',revised(o),actor,/expired/);
    rejected(s,'cancel',ref(o),actor,/expired/);
  }
  rejected(s,'checkIn',ref(o),staff,/expired/);
  t.mock.timers.setTime(midnight+86400000);
  rejected(s,'revise',revised(o),guest,/expired/);
  assert.equal(left(s,o),capacity-8);
});
