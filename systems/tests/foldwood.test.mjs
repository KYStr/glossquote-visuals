import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,project,apply,authorize} from '../domains/foldwood.mjs';
import {code,ended,shows,occupancy,available,seats,amount} from '../public/foldwood/seats.mjs';
import {unfold} from '../public/foldwood/book.mjs';

const anne={id:'101',role:'guest'}, bill={id:'102',role:'guest'},staff={id:'201',role:'staff'}, owner={id:'301',role:'owner'};
const [d0,d1,d2,d3]=shows();
const details={date:d0,family:1,adult:1,kits:1};
const booking={...details,requestId:'sample-order-0001'};
const ref=({id,revision})=>({id,revision});
function fails(s,action,payload,user) {
  const copy=structuredClone(s);
  assert.throws(()=>apply(s,action,payload,user),/ \| /);
  assert.deepEqual(s,copy);
}

test('six upcoming Taipei matinees including Saturday until curtain-up',()=>{
  assert.deepEqual(shows('2026-12-19T14:29'),['2026-12-19','2026-12-20','2026-12-26','2026-12-27','2027-01-02','2027-01-03']);
  assert.equal(shows('2026-12-19T14:30')[0],'2026-12-20');
  assert.equal(shows('2026-12-20T14:30')[0],'2026-12-26');
  assert.equal(ended({date:'2026-12-20'},'2026-12-20T14:30'),true);
  assert.equal(ended({date:'2026-12-20'},'2026-12-20T14:29'),false);
});

test('server rejects overbooking and holds the final seat across check-in',()=>{
  const s=seed();
  const left=d=>available(occupancy(s.orders),d);
  assert.deepEqual([d0,d1,d2,d3].map(left),[12,1,0,18]);
  fails(s,'book',{...booking,date:d1});
  fails(s,'book',{...booking,date:d2,family:0});
  const last={...booking,date:d1,family:0};
  apply(s,'book',last,anne);
  assert.equal(left(d1),0);
  fails(s,'book',last,bill);
  const id=ref(s.orders[0]);
  apply(s,'checkIn',id,staff);
  assert.equal(left(d1),0);
  fails(s,'checkIn',id,owner);
  fails(s,'revise',{...id,...details},anne);
  fails(s,'cancel',id,anne);
  assert.equal(s.orders[0].status,'checked');
});

test('idempotency, server pricing, seat transfers, old pass rejection and releasing seats',()=>{
  let s=seed();
  const left=d=>available(occupancy(s.orders),d);
  apply(s,'book',booking);
  const o=s.orders[0],ref1=ref(o),issued=code(o);
  assert.equal(left(d0),9);
  assert.equal(seats(o),3);assert.equal(o.total,1780);
  assert.equal(o.buyer,'demo');
  fails(s,'book',booking);
  fails(s,'revise',{...ref1,...details});
  fails(s,'revise',{...ref1,...details,date:d1});
  apply(s,'revise',{...ref1,...details,date:d3,family:2,adult:2,kits:6});
  assert.equal(o.total,4520);
  assert.equal(o.revision,2);assert.notEqual(code(o),issued);
  assert.equal(left(d0),12);assert.equal(left(d3),12);
  fails(s,'checkIn',ref1,staff);fails(s,'cancel',ref1);
  fails(s,'revise',{...ref1,...details});
  s=JSON.parse(JSON.stringify(s));
  apply(s,'cancel',ref(o));
  assert.equal(left(d3),18);
  assert.equal(s.orders[0].status,'cancelled');
  fails(s,'checkIn',ref(o));fails(s,'cancel',ref(o));fails(s,'book',booking);
});

test('same-show edits credit existing seats and check the new total',()=>{
  const s=seed();
  for(let i=0;i<2;i++)apply(s,'book',{...booking,requestId:booking.requestId+i,family:3,adult:0},anne);
  const order=s.orders[0];
  assert.equal(available(occupancy(s.orders),d0),0);
  apply(s,'revise',{...ref(order),...details,family:0,adult:6},anne);
  assert.equal(available(occupancy(s.orders),d0),0);
  apply(s,'revise',{...ref(order),...details},anne);
  assert.equal(available(occupancy(s.orders),d0),3);
  apply(s,'book',booking,bill);
  fails(s,'revise',{...ref(order),...details,family:2},anne);
});

test('same request keys across accounts, guest isolation and staff fulfillment only',()=>{
  const s=seed();
  apply(s,'book',booking,anne);
  const id=ref(s.orders[0]);
  apply(s,'book',booking,bill);
  assert.equal(project(s,anne).orders.length,1);
  assert.equal(project(s,anne).orders[0].id,id.id);
  assert.equal(project(s,anne).used[d0],12);
  assert.equal(project(s,bill).orders.length,1);
  assert.notEqual(project(s,bill).orders[0].id,id.id);
  assert.equal(project(s,staff).orders.length,s.orders.length);
  assert(project(s,staff).orders.every(o=>!('buyer'in o)&&!('total'in o)&&!('requestId'in o)));
  assert(!('buyer'in project(s,anne).orders[0]));
  assert(!('requestId'in project(s,anne).orders[0]));
  for(const u of [bill,staff]){
    fails(s,'revise',{...id,...details,date:d3},u);
    fails(s,'cancel',id,u);
  }
  assert.equal(authorize(s,'book',booking,staff),false);
  assert.equal(authorize(s,'cancel',id,bill),false);
  assert.equal(authorize(s,'checkIn',id,anne),false);
  fails(s,'book',booking,staff);fails(s,'checkIn',id,anne);
  apply(s,'checkIn',id,staff);
  assert.equal(project(s,anne).orders[0].status,'checked');
  assert.equal(project(s,bill).orders[0].status,'reserved');
  assert(project(s,owner).orders.every(o=>o.total===amount(o)));
});

test('schema checks and closed performances fail without touching state',()=>{
  const s=seed();
  for(const actor of [null,{role:'owner',id:''},{role:'other',id:'100'},{role:'staff',id:100}]){
    fails(s,'book',booking,actor);assert.throws(()=>project(s,actor));
  }
  for(const p of [null,{},[],{date:'2020-01-01'},{date:'__proto__'},{date:[d0]},{family:0,adult:0},{family:4},
    {family:1.5},{adult:'1'},{adult:-1},{adult:6},{kits:4},{kits:-1},{kits:0.5},{kits:true},{total:0},
    {status:'checked'},{buyer:'other'},{requestId:'short'},{requestId:'x'.repeat(65)},{requestId:['abc-123456789']}])
    fails(s,'book',p===null||Array.isArray(p)||!Object.keys(p).length?p:{...booking,...p},anne);
  fails(s,'__proto__',booking);fails(s,'toString',booking);
  apply(s,'book',booking,owner);
  const o=s.orders[0],id=ref(o);
  fails(s,'checkIn',{...id,total:0},staff);
  fails(s,'checkIn',{...id,revision:'1'},staff);
  o.date='2021-05-02';
  fails(s,'checkIn',id,staff);fails(s,'revise',{...id,...details},owner);fails(s,'cancel',id,owner);
});

test('opening spring and reversible chapter geometry stay finite and inside the vertex buffer',()=>{
  const rect=new Proxy({},{get:()=>[0,0,.2,.2,1.2]});
  const mesh=new Float32Array(9*6*1280);
  for(const aspect of [.65,1.55,1.8])for(const t of [0,.14,.54,.95,4.7])for(const act of [0,.2,1,1.3,2,2.5,3,1,0]){
    const {count,view}=unfold(mesh,rect,t,act,.3,-.5,aspect);
    assert(count<mesh.length&&count>0&&count%54===0);
    assert(view.every(Number.isFinite)&&mesh.subarray(0,count).every(Number.isFinite));
  }
});
