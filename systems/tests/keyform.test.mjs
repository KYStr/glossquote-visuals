import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed,apply,authorize,project} from '../domains/keyform.mjs';
import {defaults,catalog,fields} from '../public/keyform/catalog.mjs';
import {keys,buildMesh} from '../public/keyform/parts.mjs';
import {frame} from '../public/keyform/gpu.mjs';
const alice={id:'101',role:'guest'},bob={id:'102',role:'guest'};
const staff={id:'201',role:'staff'},owner={id:'301',role:'owner'};
const config={shell:'flare',caps:'mist',stem:'silent',kit:'desk'};
const order={nickname:'梔子 7',options:config,requestId:'A001-K65-example'};
const token=({id,revision})=>({id,revision});
function reject(state,action,payload,actor){
  const old=structuredClone(state);
  assert.throws(()=>apply(state,action,payload,actor),/ \| /);
  assert.deepEqual(state,old);
}
test('demo trial, correct itemization, revisions and cancellation survive a JSON reload',()=>{
  let s=seed();
  assert.deepEqual(s.orders.map(o=>o.status),['placed','accepted','delivered']);
  s=apply(s,'place',order);
  const o=s.orders[0];
  assert.equal(o.total,6750);
  assert.equal(o.buyer,'demo');
  assert.match(o.created,/^\d{4}-\d\d-\d\d/);
  reject(s,'place',order);
  const before=token(o);
  reject(s,'revise',{...before,nickname:o.nickname,options:o.options});
  apply(s,'revise',{...before,options:defaults,nickname:'Mock'});
  assert.equal(o.total,4280);
  assert.equal(o.revision,2);
  reject(s,'cancel',before);
  s=JSON.parse(JSON.stringify(s));
  apply(s,'cancel',token(o));
  assert.equal(s.orders[0].status,'cancelled');
  reject(s,'accept',token(s.orders[0]));
  reject(s,'cancel',token(s.orders[0]));
  reject(s,'place',order);
});
test('strict schema rejects coercion, excess fields, forged price, actor and invalid nickname',()=>{
  const s=seed();
  for(const payload of [null,undefined,{},[],{...order,total:5},{...order,buyer:'staff'},
    {...order,requestId:'short'}, {...order,requestId:'Z'.repeat(65)}, {...order,requestId:['test-1234567890']},
    ...['',' ','11','@name','<script>','a@b','a\nname','a'.repeat(21),null,[],1,{},'a'.repeat(41)].map(nickname=>({...order,nickname})),
    ...[{},null,[],{...config,price:0},{...config,kit:null},{...config,shell:'toString'},
        {...config,caps:['porcelain']},{...config,stem:'__proto__'},{...config,stem:'constructor'}].map(options=>({...order,options}))
  ])reject(s,'place',payload,alice);
  apply(s,'place',{...order,nickname:'音'.repeat(20),requestId:'q'.repeat(64)},alice);
  const ref=token(s.orders[0]);
  reject(s,'revise',{...ref,nickname:'T',options:{...defaults,caps:'unknown'}},alice);
  reject(s,'cancel',{...ref,revision:'1'},alice);
  reject(s,'accept',{...ref,extra:0},staff);
  reject(s,'accept',{id:'unknown',revision:1},staff);
});
test('all 81 combinations priced from the server catalog',()=>{
  const s=seed();
  const all=fields.reduce((rows,key)=>rows.flatMap(row=>Object.keys(catalog[key].options).map(v=>({...row,[key]:v}))),[{}]);
  assert.equal(all.length,81);
  for(const [i,options] of all.entries()){
    apply(s,'place',{...order,options,requestId:'example-build-C-'+i},owner);
    const {shell,caps,stem,kit}=options;
    assert.equal(s.orders[0].total,4280+({graphite:0,silver:480,flare:680})[shell]+
      ({porcelain:0,carbon:200,mist:320})[caps]+({linear:0,tactile:380,silent:580})[stem]+({core:0,travel:690,desk:890})[kit]);
  }
});
test('guest ownership, staff fulfillment only and isolated projections',()=>{
  const s=seed();
  apply(s,'place',order,alice);
  const ref=token(s.orders[0]);
  assert.equal(project(s,bob).orders.length,0);
  apply(s,'place',{...order,nickname:'Rain'},bob);
  assert.equal(project(s,bob).orders.length,1);
  assert.equal(project(s,alice).orders[0].total,6750);
  assert.equal(project(s,owner).orders.length,5);
  const worker=project(s,staff);
  assert.equal(worker.orders.length,5);
  assert(!/requestId|buyer|total|next/.test(JSON.stringify(worker)));
  assert(!/requestId|buyer|Rain|sample|next/.test(JSON.stringify(project(s,alice))));
  worker.orders[0].options.kit='fake';assert.equal(s.orders[0].options.kit,'desk');
  for(const actor of [staff,bob,{role:'other',id:'x'},{role:'guest',id:101}]){
    for(const op of ['revise','cancel','__reset','__proto__','toString','other']){
      assert.equal(authorize(s,op,ref,actor),false);
      reject(s,op,ref,actor);
    }
  }
  assert.throws(()=>project(s,{role:'owner',id:null}));
  reject(s,'place',order,staff);
  for(const op of ['accept','assemble','deliver'])reject(s,op,ref,alice);
  apply(s,'revise',{...ref,nickname:'Tune',options:defaults},alice);
  reject(s,'accept',ref,staff);
});
test('ordered fulfillment cannot skip, replay or edit a locked build',()=>{
  const s=seed();
  apply(s,'place',order,alice);
  const o=s.orders[0];
  reject(s,'deliver',token(o),staff);
  reject(s,'assemble',token(o),staff);
  for(const [op,status] of [['accept','accepted'],['assemble','built'],['deliver','delivered']]){
    const ref=token(o);
    apply(s,op,ref,staff);assert.equal(o.status,status);
    assert.equal(project(s,alice).orders[0].status,status);
    reject(s,op,ref,staff);reject(s,op,token(o),owner);
    reject(s,'cancel',token(o),alice);reject(s,'revise',{...token(o),nickname:'Mock',options:defaults},alice);
  }
});
test('68-key geometry has aligned rows, valid indices and finite projection',()=>{
  assert.equal(keys.length,68);
  for(let i=0;i<5;i++)assert.equal(keys.filter(k=>k.row===i).reduce((sum,k)=>sum+k.w,0),16);
  for(const detail of [true,false]){
    const {vertices,indices,solid}=buildMesh(detail);
    assert(vertices.every(Number.isFinite));assert(indices.every(i=>i<vertices.length/12));
    assert(solid%3===0&&solid<indices.length);
  }
  const shot=frame({width:350,height:450,yaw:-.78,pitch:.66,lift:0});
  assert(shot.values.every(Number.isFinite));
  assert(shot.hit(175,225,new Float32Array(272))>=0);
});
