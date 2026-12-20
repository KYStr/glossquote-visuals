import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {openWorkspace} from '../workspace.mjs'
import {seed,authorize,apply,project} from '../domains/sillage.mjs'
import {standard,totalFor,blends,sizes} from '../public/sillage/formulas.mjs'
import {scentCard} from '../public/sillage/card.mjs'
import {appear} from '../public/sillage/light.mjs'

const guest={id:'A',role:'guest'},other={id:'B',role:'guest'},staff={id:'S',role:'staff'},owner={id:'O',role:'owner'}
const ref=({id,revision})=>({id,revision})
function order(custom={}){
  const options={...standard,...custom}
  return {nickname:'阿森',options,total:totalFor(options)}
}
const place=custom=>({...order(custom),requestId:randomUUID()})
function denied(s,action,payload,actor){
  const old=structuredClone(s)
  assert.throws(()=>apply(s,action,payload,actor),/ \| /)
  assert.deepEqual(s,old,'failed command must leave data intact')
}
test('sillage | price and volume for all 108 configurations',()=>{
  const table={ambre:[2680,3680,5280],rose:[2880,3980,5680],bois:[2780,3780,5480]}
  let count=0
  for(const {key} of blends)for(const [i,size] of sizes.entries()){
    for(const qty of [1,2,3])for(const mark of ['','M. ORI'])for(const gift of [false,true]){
      const s=seed()
      apply(s,'place',place({formula:key,qty,mark,gift,size}))
      const received=s.orders[0]
      assert.equal(received.total,(table[key][i]+(mark?200:0)+(gift?360:0))*qty)
      assert.equal(received.options.size,size)
      count++
    }
  }
  assert.equal(count,108)
})
test('sillage | reject tampered amounts, input types, hidden fields and replays',()=>{
  const s=seed(),p=place()
  for(const extra of [{requestId:'bad'},{requestId:[p.requestId]},{total:1},{total:'3680'},{buyer:'A'},
    {options:[]},{options:null},{nickname:' '},{nickname:'a'.repeat(21)},{nickname:'a<script>'},{nickname:123}]){
    denied(s,'place',{...p,...extra},guest)
  }
  for(const extra of [{formula:'constructor'},{size:'50'},{size:120},{qty:0},{qty:4},{qty:1.1},{qty:'1'},
    {gift:0},{mark:'Z'.repeat(13)},{mark:'\u0000'},{mark:'A\nB'},{mark:'<img>'},{mark:['x']},{price:1}]){
    denied(s,'place',{...p,options:{...p.options,...extra}},guest)
  }
  apply(s,'place',p,guest)
  denied(s,'place',p,guest)
  const row=s.orders[0],old=ref(row)
  denied(s,'revise',{...old,...order()},guest)
  denied(s,'revise',{...old,...order({size:30}),total:1},guest)
  apply(s,'revise',{...old,...order({formula:'rose',size:30,qty:2,mark:'N.',gift:true})},guest)
  assert.equal(row.total,6880)
  denied(s,'cancel',old,guest)
  denied(s,'blend',old,staff)
  const reset=seed()
  apply(reset,'place',p,guest)
  denied(reset,'cancel',old,guest)
  apply(s,'cancel',ref(row),guest)
  denied(s,'place',p,guest)
  denied(s,'blend',ref(row),owner)
})
test('sillage | guests see their own work, staff get packing details only',()=>{
  const s=seed()
  apply(s,'place',place(),guest)
  const a=s.orders[0],key=ref(a)
  assert.equal(project(s,other).orders.length,0)
  apply(s,'place',place({formula:'bois'}),other)
  assert.equal(project(s,guest).orders.length,1)
  assert.equal(project(s,guest).orders[0].total,3680)
  assert.doesNotMatch(JSON.stringify(project(s,guest)),/buyer|requestId|serial/)
  assert.doesNotMatch(JSON.stringify(project(s,staff)),/buyer|requestId|total|serial/)
  assert.equal(project(s,staff).orders.length,5)
  for(const actor of [other,owner,staff,{id:'A',role:'unknown'}]){
    assert.equal(authorize(s,'cancel',key,actor),false)
    denied(s,'cancel',key,actor)
    denied(s,'revise',{...key,...order({gift:true})},actor)
  }
  for(const action of ['blend','pack','ship'])denied(s,action,key,guest)
  denied(s,'place',place(),staff)
  denied(s,'__reset',{},guest)
  assert.throws(()=>project(s,{role:'staff'}))
})
test('sillage | capacity, last slot, failed transfer, cancellation and shipment',()=>{
  const s=seed(),initial=structuredClone(s.available)
  apply(s,'place',place({formula:'rose',qty:2}),guest)
  const rose=s.orders[0]
  for(const qty of [3,3,3,1])apply(s,'place',place({qty}),other)
  assert.equal(s.available.ambre,0)
  denied(s,'place',place(),other)
  denied(s,'revise',{...ref(rose),...order({qty:2})},guest)
  const one=s.orders[0]
  apply(s,'cancel',ref(one),other)
  assert.equal(s.available.ambre,1)
  apply(s,'revise',{...ref(rose),...order()},guest)
  assert.equal(s.available.rose,initial.rose)
  assert.equal(s.available.ambre,0)
  denied(s,'ship',ref(rose),staff)
  denied(s,'pack',ref(rose),staff)
  for(const [action,status] of [['blend','blending'],['pack','packed'],['ship','shipped']]){
    const before=ref(rose)
    apply(s,action,before,action==='pack'?owner:staff)
    assert.equal(rose.status,status)
    denied(s,action,before,staff)
    denied(s,action,ref(rose),owner)
    denied(s,'cancel',ref(rose),guest)
    denied(s,'revise',{...ref(rose),...order({gift:true})},guest)
  }
  assert.equal(s.available.ambre,1)
  const full=seed()
  full.orders=Array(600).fill(full.orders[0])
  denied(full,'place',place())
})
test('sillage | team transaction, version conflict and cross-session persistence in memory',async t=>{
  const ws=await openWorkspace({databasePath:':memory:'})
  t.after(()=>ws.close())
  const password=randomUUID(),slug='sillage'
  const manager=await ws.account('register',{username:'qa_owner',password,slug,name:'Sillage trial'})
  const domain={seed,project,run:(s,c,a)=>apply(s,c.action,c.payload,a)}
  function session(token){return command=>ws.access(token,'',slug,domain,command)}
  async function login(username,role){
    await ws.account('add',{username,password,role},manager.token)
    return session((await ws.account('login',{username,password,scope:'visuals'})).token)
  }
  const buyer=await login('qa_momo','guest')
  const stranger=await login('qa_guest','guest')
  const atelier=await login('qa_staff','staff')
  const first=await buyer()
  const payload=place({size:100,mark:"D'Arcy",qty:3})
  const submit={version:first.version,action:'place',payload}
  const placed=await buyer(submit)
  assert.equal(placed.version,first.version+1)
  await assert.rejects(buyer(submit),e=>e.status===409)
  await assert.rejects(buyer({...submit,version:placed.version}),/Already received/)
  assert.deepEqual((await stranger()).state.orders,[])
  const key=ref(placed.state.orders[0])
  const cmd={version:placed.version,action:'blend',payload:key}
  await assert.rejects(stranger(cmd),/Access denied/)
  const next=await atelier(cmd)
  assert.equal(next.state.orders[0].status,'blending')
  assert(!('total' in next.state.orders[0]))
  const persisted=await session(manager.token)()
  assert.equal(persisted.state.orders[0].total,16440)
  assert.equal(persisted.version,next.version)
  assert.equal((await buyer()).state.orders[0].status,'blending')
})
test('sillage | downloadable SVG has the selected details in each language',()=>{
  const row={...order({formula:'rose',size:30,qty:2,gift:true,mark:"D'Arcy"}),id:'SL-1234',status:'packed'}
  for(const en of [true,false]){
    const card=scentCard(row,en)
    for(const token of ['SL-1234','D&apos;Arcy','Velours','30 mL × 2','NT$6,880',en?'Damask rose':'大馬士革玫瑰',
      en?'Packed':'已裝盒',en?'Ribbon gift box':'緞帶禮盒'])assert(card.includes(token),token)
    assert(!/script|requestId|buyer|<image|href=/i.test(card))
  }
})
test('sillage | first three seconds show a pour, rotation and a damped return',()=>{
  const a=appear(0),b=appear(1.45),c=appear(3)
  assert(a.level<0&&b.level>.37&&c.level>.48)
  assert(a.roll<-.16&&b.roll>.08&&c.roll<.05)
  assert(c.yaw-a.yaw>.64)
  assert(Math.abs(appear(.2).slosh)>Math.abs(appear(3.2).slosh)*4)
})

test('sillage | reduced motion, resume, hidden, device loss and late initialization without a browser',async t=>{
  // A controlled scheduler, not performance or GPU acceptance evidence.
  const {light}=await import('../public/sillage/light.mjs')
  const globals={}
  function install(key,value){
    globals[key]=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
  }
  t.after(()=>{
    for(const [key,old] of Object.entries(globals)){
      if(old)Object.defineProperty(globalThis,key,old)
      else delete globalThis[key]
    }
  })
  const listeners={},nodes=new Map(),frames=new Map()
  const addEventListener=(k,fn)=>{listeners[k]=fn}
  function node(name){
    if(!nodes.has(name))nodes.set(name,{dataset:{},style:{},querySelector:node,addEventListener,
      setAttribute(){},removeAttribute(){},clientWidth:480,clientHeight:510,
      getContext:()=>({configure(){},unconfigure(){},getCurrentTexture:()=>({createView(){}})})})
    return nodes.get(name)
  }
  const canvas=node('[data-art]'),toggle=node('[data-motion]')
  let observer,id=0,creates=0,draws=0,disposals=0,lose,fail=false,waitFor
  const gpu={
    getPreferredCanvasFormat:()=> 'bgra8unorm',
    async requestAdapter(){
      creates++
      if(fail)throw Error('simulated adapter rejection')
      if(waitFor)await waitFor
      return {async requestDevice(){
        return {lost:new Promise(resolve=>{lose=resolve}),destroy(){disposals++},addEventListener(){},removeEventListener(){},
          createTexture:()=>({createView(){}}),createShaderModule(){},createBuffer(){},createSampler(){},createBindGroup(){},
          async createRenderPipelineAsync(){return {getBindGroupLayout(){}}},
          createCommandEncoder:()=>({beginRenderPass:()=>({setPipeline(){},setBindGroup(){},draw(){},end(){}}),finish(){}}),
          queue:{copyExternalImageToTexture(){},writeBuffer(){},submit(){draws++}}}
      }}
    }
  }
  install('navigator',{gpu})
  install('document',{querySelector:node,addEventListener,hidden:false})
  install('addEventListener',addEventListener)
  install('devicePixelRatio',1)
  install('GPUTextureUsage',{COPY_DST:1,TEXTURE_BINDING:2,RENDER_ATTACHMENT:4})
  install('GPUBufferUsage',{COPY_DST:1,UNIFORM:2})
  install('Image',class{async decode(){}})
  install('IntersectionObserver',class{constructor(fn){observer=v=>fn([{isIntersecting:v}])}observe(){}})
  install('MutationObserver',class{observe(){}})
  install('matchMedia',q=>({matches:q.includes('reduced')}))
  install('requestAnimationFrame',fn=>{frames.set(++id,fn);return id})
  install('cancelAnimationFrame',key=>frames.delete(key))
  const tick=()=>{
    assert.equal(frames.size,1)
    const [k,fn]=frames.entries().next().value
    frames.delete(k);fn(id*16)
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve))
  t.mock.method(console,'warn',()=>{})
  light({choose(){},t:a=>a})
  observer(true)
  await settle()
  assert.equal(creates,0)
  assert.equal(canvas.dataset.status,'paused')
  toggle.onclick()
  await settle()
  tick()
  assert.equal(draws,1)
  assert.equal(canvas.dataset.status,'active')
  toggle.onclick()
  assert.equal(frames.size,0)
  assert.equal(canvas.style.visibility,'visible')
  toggle.onclick();toggle.onclick();toggle.onclick()
  tick()
  assert.equal(draws,2)
  observer(false)
  assert.equal(canvas.dataset.status,'idle')
  assert.equal(frames.size,0)
  observer(true)
  tick()
  assert.equal(creates,1)
  document.hidden=true;listeners.visibilitychange()
  assert.equal(frames.size,0)
  document.hidden=false;listeners.visibilitychange()
  tick()
  lose({message:'lost'})
  await settle()
  assert.equal(canvas.dataset.status,'fallback')
  assert.equal(canvas.style.visibility,'hidden')
  assert.equal(frames.size,0)
  assert.equal(disposals,1)
  fail=true
  toggle.onclick()
  await settle()
  assert.equal(canvas.dataset.status,'fallback')
  assert.equal(frames.size,0)
  fail=false
  let release
  waitFor=new Promise(resolve=>{release=resolve})
  toggle.onclick()
  listeners.pagehide({persisted:false})
  release()
  await settle()
  assert.equal(frames.size,0)
  assert.equal(disposals,2)
})
