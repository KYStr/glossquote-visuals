import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed,authorize,apply,project} from '../domains/aperture.mjs'
import {fields,options,standard} from '../public/aperture/options.mjs'

const staff={id:'22',role:'staff'},owner={id:'1',role:'owner'}
const a={id:'100',role:'guest'},b={id:'200',role:'guest'}
const order={requestId:'trial-guest-001',nickname:'小泉',options:standard}
const ref=({id,revision})=>({id,revision})
function rejected(s,action,payload,actor){
  const orig=structuredClone(s)
  assert.throws(()=>apply(s,action,payload,actor),/ \| /)
  assert.deepEqual(s,orig)
}
test('aperture: 36 prices from the store catalog, strict order fields',()=>{
  const s=seed()
  const specs=fields.reduce((rows,f)=>rows.flatMap(row=>Object.keys(options[f].choices).map(v=>({...row,[f]:v}))),[{}])
  assert.equal(specs.length,36)
  for(const [i,spec] of specs.entries()){
    apply(s,'place',{...order,options:spec,requestId:'order-reference-'+i},owner)
    assert.equal(s.orders[0].total,24800+(spec.mount==='e'?0:800)+(spec.finish==='silver'?1200:0)+{lens:0,hood:1600,field:2400}[spec.kit])
  }
  for(const p of [{...order,total:100},{...order,options:{...standard,kit:'other'}},{...order,options:{mount:'e'}},
    {...order,nickname:'1'},{...order,nickname:''},{...order,requestId:'small'},{...order,options:{...standard,shop:['taipei']}}])rejected(s,'place',p,a)
})
test('aperture: customer privacy, staff fulfillment and owner boundaries',()=>{
  const s=seed()
  apply(s,'place',order,a)
  const o=s.orders[0]
  assert.equal(project(s,b).orders.length,0)
  apply(s,'place',{...order,nickname:'Snow'},b)
  assert.deepEqual(project(s,a).orders.map(x=>x.nickname),['小泉'])
  assert.equal(project(s,a).orders[0].code,o.code)
  assert(!/requestId|buyer/.test(JSON.stringify(project(s,a))))
  const staffView=project(s,staff)
  assert.equal(staffView.orders.length,5)
  assert.equal(staffView.orders.find(x=>x.id===o.id).code,undefined)
  assert(!/requestId|buyer|total/.test(JSON.stringify(staffView)))
  assert(staffView.orders.filter(x=>x.sample).every(x=>x.code.length===6))
  for(const role of [staff,b,owner]){
    assert(!authorize(s,'revise',ref(o),role))
    rejected(s,'cancel',ref(o),role)
  }
  rejected(s,'place',order,staff)
  for(const action of ['prepare','ready','collect'])rejected(s,action,ref(o),a)
})
test('aperture: edits, duplicate submits, reload, stale revisions and reset',()=>{
  const s=seed()
  apply(s,'place',order)
  const o=s.orders[0],v1=ref(o)
  rejected(s,'place',order)
  const reset=seed()
  apply(reset,'place',order)
  rejected(reset,'cancel',v1)
  apply(s,'revise',{...v1,nickname:'Lin',options:{...standard,mount:'z',finish:'silver',kit:'field'}})
  assert.equal(o.total,29200)
  assert.notEqual(o.revision,v1.revision)
  rejected(s,'prepare',v1)
  rejected(s,'cancel',v1)
  const next=JSON.parse(JSON.stringify(s))
  apply(next,'cancel',ref(o))
  assert.equal(next.orders[0].status,'cancelled')
  rejected(next,'prepare',ref(next.orders[0]))
  rejected(next,'place',order)
})
test('aperture: no skipping or replaying fulfillment, require the matching code',()=>{
  const s=seed()
  apply(s,'place',order,a)
  const o=s.orders[0]
  rejected(s,'ready',ref(o),staff)
  for(const action of ['prepare','ready']){
    const token=ref(o)
    apply(s,action,token,staff)
    rejected(s,action,token,staff)
    rejected(s,'cancel',ref(o),a)
    rejected(s,'revise',{...ref(o),nickname:'snow',options:standard},a)
  }
  rejected(s,'collect',{...ref(o),code:'000000'},staff)
  apply(s,'collect',{...ref(o),code:o.code},staff)
  assert.equal(project(s,a).orders[0].status,'collected')
  rejected(s,'collect',{...ref(o),code:o.code},staff)
})
