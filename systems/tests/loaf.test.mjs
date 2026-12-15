import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {apply,authorize,project,seed} from '../domains/loaf.mjs';
import {dayAt,stock,plan,phase,cutoff,available} from '../public/loaf/bakery.mjs';
const guest={id:'private-buyer-a',role:'guest'},other={id:'private-buyer-b',role:'guest'};
const staff={id:'baker',role:'staff'},owner={id:'manager',role:'owner'};
const order=(date,items={croissant:2,bagel:1})=>({key:randomUUID(),shop:'daan',date,items});
const act=(s,action,payload,actor=staff)=>apply(s,action,{epoch:s.epoch,...payload},actor);
const invalid=(s,...args)=>{
  const copy=structuredClone(s);
  assert.throws(()=>act(s,...args),/ \| /);
  assert.deepEqual(s,copy);
};
test('LOAF · basket bounds, server pricing, duplicate requests, stock release and stale edits',()=>{
  const s=seed(),date=dayAt(6);
  const p=order(date),before=stock(s,date);
  for(const items of [{},{bagel:0},{bagel:-1},{milk:2.5},{bagel:9},{bagel:'3'},{bagel:8,milk:5},{flour:1},{constructor:1},[],null]){
    invalid(s,'placeOrder',{...p,items},guest);
  }
  for(const extra of [{key:''},{shop:'invalid'},{total:1},{date:dayAt(8)},{date:dayAt(-1)},{date:dayAt(0)},{by:other.id}]){
    invalid(s,'placeOrder',{...p,...extra},guest);
  }
  act(s,'placeOrder',p,guest);
  const row=s.orders.at(-1),id=row.id,rev=row.rev;
  assert.equal(row.total,215);
  assert.equal(stock(s,date).croissant,before.croissant-2);
  invalid(s,'placeOrder',p,guest);
  const edit={id,rev,date,shop:'minsheng',items:{croissant:8,bagel:4}};
  act(s,'reviseOrder',edit,guest);
  assert.equal(stock(s,date).croissant,before.croissant-8);
  assert.equal(row.total,860);
  invalid(s,'reviseOrder',edit,guest);
  invalid(s,'cancelOrder',{id,rev},guest);
  act(s,'cancelOrder',{id,rev:row.rev},guest);
  assert.deepEqual(stock(s,date),before);
  assert.equal(phase(s,row),'cancelled');
  invalid(s,'cancelOrder',{id,rev:row.rev},guest);
});
test('LOAF · every order consumes real capacity, no overselling, Taipei cutoff inclusive',()=>{
  const s=seed(),date=dayAt(5);
  let free=stock(s,date).country;
  while(free>0){
    const n=Math.min(free,8);
    act(s,'placeOrder',order(date,{country:n}),guest);
    free-=n;
  }
  assert.equal(stock(s,date).country,0);
  invalid(s,'placeOrder',order(date,{country:1}),other);
  assert(available(s,date,cutoff(date)-1));
  assert(!available(s,date,cutoff(date)));
});
test('LOAF · guest isolation, reduced staff fields and action permissions',()=>{
  const s=seed(),date=dayAt(2);
  const p=order(date);
  act(s,'placeOrder',p,guest);
  const {id,rev}=s.orders.at(-1);
  assert.equal(project(s,guest).orders.length,1);
  assert.equal(project(s,other).orders.length,0);
  assert(!JSON.stringify(project(s,other)).includes(guest.id));
  assert(!JSON.stringify(project(s,staff)).includes(guest.id));
  const ticket=project(s,staff).orders.at(-1);
  for(const field of ['code','by','key','total'])assert(!(field in ticket));
  assert(!authorize(s,'cancelOrder',{id,rev},other));
  invalid(s,'cancelOrder',{id,rev},other);
  invalid(s,'placeOrder',p,staff);
  invalid(s,'closeExpired',{date,revision:s.changes[date]},guest);
  assert.throws(()=>project(s,{role:'forged',id:'bad'}));
  for(const role of [guest,staff,owner])assert(!authorize(s,'__reset',{},role));
});
test('LOAF · frozen bake sheet, pack by shop, real passcode, no double collection',()=>{
  const s=seed(),date=dayAt(4),shop='daan';
  const outdated=s.changes[date];
  act(s,'placeOrder',order(date),guest);
  const row=s.orders.at(-1);
  const {id,rev,code}=row;
  const sheet=plan(s,date);
  for(const b of sheet.lines){
    assert.equal(b.trays,Math.ceil(b.count/b.tray));
    assert.equal(b.byShop.daan+b.byShop.minsheng,b.count);
    assert.equal(b.grams.flour,b.recipe.flour*b.count);
  }
  invalid(s,'startBatch',{date,revision:outdated});
  const start={date,revision:s.changes[date]};
  invalid(s,'startBatch',start,guest);
  invalid(s,'finishBatch',{date});
  act(s,'startBatch',start);
  assert.deepEqual(s.batches[date].sheet,sheet.lines);
  invalid(s,'startBatch',start);
  invalid(s,'cancelOrder',{id,rev},guest);
  invalid(s,'placeOrder',order(date),other);
  invalid(s,'readyShop',{date,shop});
  act(s,'finishBatch',{date});
  invalid(s,'finishBatch',{date});
  invalid(s,'collectOrder',{id,date,shop,code});
  act(s,'readyShop',{date,shop});
  invalid(s,'readyShop',{date,shop});
  invalid(s,'collectOrder',{id,date,shop,code:'0000'});
  invalid(s,'collectOrder',{id,date,shop:'minsheng',code});
  act(s,'collectOrder',{id,date,shop,code});
  assert.equal(project(s,guest).orders[0].phase,'collected');
  invalid(s,'collectOrder',{id,date,shop,code});
});
test('LOAF · an old form cannot target a freshly reset team with recycled IDs',()=>{
  const a=seed(),b=seed(),date=dayAt(3),epoch=a.epoch;
  const p=order(date);
  assert.notEqual(a.epoch,b.epoch);
  act(a,'placeOrder',p,guest);act(b,'placeOrder',order(date),guest);
  const {id,rev}=a.orders.at(-1);
  assert.equal(b.orders.at(-1).id,id);
  invalid(b,'cancelOrder',{epoch,id,rev},guest);
  invalid(b,'placeOrder',{epoch,...p},guest);
  invalid(b,'startBatch',{epoch,date,revision:a.changes[date]});
  act(b,'startBatch',{date,revision:b.changes[date]});
  invalid(b,'finishBatch',{epoch,date});
  act(b,'finishBatch',{date});
  invalid(b,'readyShop',{date,epoch,shop:'daan'});
});
test('LOAF · close only past unbaked dates, retain a visible customer record',t=>{
  const s=seed(),date=dayAt(2);
  act(s,'placeOrder',order(date),guest);
  const payload={date,revision:s.changes[date]};
  invalid(s,'closeExpired',payload);
  t.mock.method(Date,'now',()=>cutoff(date)+86400000);
  assert.equal(project(s,guest).orders[0].phase,'expired');
  invalid(s,'startBatch',payload);
  invalid(s,'closeExpired',{date,revision:-1});
  act(s,'closeExpired',payload);
  assert.equal(project(s,guest).orders[0].phase,'closed');
  assert.equal(plan(s,date).orders.length,0);
  invalid(s,'closeExpired',{date,revision:s.changes[date]});
});
