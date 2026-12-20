import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openWorkspace} from '../workspace.mjs'
import {seed,project,authorize,apply} from '../domains/patch.mjs'
import {estimate,starter,sample,validate,voices} from '../public/patch/kit.mjs'
import {model,pose,screen,pick,keycaps,pads,dials,transport,group} from '../public/patch/model.mjs'
import {wav,mixLoop,tone} from '../public/patch/audio.mjs'
const guest={role:'guest',id:'G1'},other={role:'guest',id:'G2'},staff={role:'staff',id:'S'},owner={role:'owner',id:'O'}
const stamp=({id,revision})=>({id,revision})
const place=()=>({...starter(),requestId:'patch-order-123456'})
const variant=(extra={})=>{
  const k={...starter(),...extra}
  return {...k,total:estimate(k).total}
}
test('PATCH | all 16 configurations, module dependencies, slot, current and budget limits',()=>{
  assert.deepEqual(estimate(starter()),{total:10200,slots:5,ma:750,issues:[]})
  for(let i=0;i<16;i++){
    const k=variant({keys:!!(i&1),drums:!!(i&2),dial:!!(i&4),echo:!!(i&8)})
    const {issues}=estimate(k)
    const valid=!k.echo||(k.keys&&!k.drums)
    assert.equal(!issues.length,valid)
    if(valid)assert.equal(validate(k),k.total)
    else assert.throws(()=>validate(k))
  }
  assert.equal(estimate(variant({echo:true})).slots,6)
  assert.equal(estimate(variant({echo:true,dial:false})).ma,1030)
  assert.equal(estimate(variant({budget:10100})).issues.length,1)
  assert.equal(validate(variant({budget:10200})),10200)
})
test('PATCH | guest order, copied song, replay protection, staff projection and assembly stages',()=>{
  const s=seed(),p=place()
  apply(s,'place',p,guest)
  const selected=s.orders[0],first=stamp(selected)
  p.song.notes[0]=12
  assert.equal(selected.song.notes[0],0)
  assert.throws(()=>apply(s,'place',p,guest))
  assert.deepEqual(project(s,other).orders,[])
  assert.deepEqual(project(s,{id:'G1',role:'unknown'}).orders,[])
  assert.equal(project(s,guest).orders.length,1)
  assert.equal(project(s,staff).orders.length,2)
  for(const key of ['buyer','requestId','budget','total'])assert(!Object.hasOwn(project(s,staff).orders[0],key))
  assert.equal(project(s,guest).orders[0].total,10200)
  assert(!Object.hasOwn(project(s,guest).orders[0],'requestId'))
  for(const action of ['cancel','revise']){
    assert.equal(authorize(s,action,first,other),false)
    assert.throws(()=>apply(s,action,first,staff))
  }
  assert.throws(()=>apply(s,'assemble',first,guest))
  assert.throws(()=>apply(s,'place',p,staff))
  const changes=variant({drums:false,echo:true,finish:'mist',song:{...sample(),steps:8,bpm:99}})
  apply(s,'revise',{...first,...changes},guest)
  assert.equal(selected.total,10000)
  assert.equal(selected.song.steps,8)
  assert.notEqual(selected.revision,first.revision)
  assert.throws(()=>apply(s,'cancel',first,guest))
  assert.throws(()=>apply(s,'assemble',first,staff))
  assert.throws(()=>apply(s,'complete',stamp(selected),staff))
  apply(s,'assemble',stamp(selected),staff)
  assert.equal(selected.stage,'building')
  for(const action of ['assemble','cancel','revise'])assert.throws(()=>apply(s,action,stamp(selected),owner))
  assert.throws(()=>apply(s,'complete',stamp(selected),guest))
  apply(s,'complete',stamp(selected),owner)
  assert.equal(project(s,guest).orders[0].stage,'done')
  assert.throws(()=>apply(s,'complete',stamp(selected),staff))
})
test('PATCH | cancellation is final, even with a fresh revision',()=>{
  const s=seed()
  apply(s,'place',place())
  const o=s.orders[0],first=stamp(o)
  apply(s,'cancel',first)
  assert.equal(o.stage,'cancelled')
  assert.throws(()=>apply(s,'cancel',first))
  assert.throws(()=>apply(s,'assemble',stamp(o),staff))
  assert.throws(()=>apply(s,'revise',{...stamp(o),...starter()}))
  assert.throws(()=>apply(s,'place',place()))
})
test('PATCH | server rejects forged quotes, malformed inputs and storage overflow before mutation',()=>{
  const s=seed(),before=structuredClone(s)
  const invalid=[{requestId:''},{requestId:['patch-order-123456']},{total:'10200'},{total:1},{extra:true},{finish:'__proto__'},{keys:1},{echo:null},{budget:10100},{budget:13501},{budget:20000},{song:null},
    ...[{steps:4},{bpm:161},{bpm:60},{bpm:'112'},{bpm:121.5},{knobs:[1,0,-1,1]},{knobs:[NaN,1,1,1]},{knobs:[0,0,0]},{notes:[13]},{notes:Array(16).fill(13)},{hits:Array(6).fill('0100')},{hits:Array(6).fill('X'.repeat(16))},{extra:42}].map(p=>({song:{...sample(),...p}}))]
  for(const delta of invalid)assert.throws(()=>apply(s,'place',{...place(),...delta},guest))
  assert.throws(()=>apply(s,'cancel',{...stamp(s.orders[0]),buyer:'guest'},owner))
  assert.throws(()=>apply(s,'__reset',{},guest))
  assert.deepEqual(s,before)
  s.orders=Array(400).fill(s.orders[0])
  assert.throws(()=>apply(s,'place',place(),guest))
  assert.equal(s.orders.length,400)
})
test('PATCH | original voices, 8/16 step PCM, muted modules, delay and knob changes',async()=>{
  const kit=starter(),distinct=new Set()
  for(let i=0;i<19;i++){
    const samples=tone(i,kit)
    assert(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.7))
    distinct.add(samples.reduce((n,v)=>n+v*v,0).toFixed(4))
  }
  assert.equal(distinct.size,19)
  assert.deepEqual(voices(kit,0),[0,17])
  const dry=variant({drums:false})
  assert.deepEqual(voices(dry,0),[0])
  assert(tone(0,variant({drums:false,echo:true})).length>tone(0,dry).length)
  assert.notEqual(tone(0,kit)[581],tone(0,variant({song:{...sample(),knobs:[0,0,0,0]}}))[581])
  for(const steps of [8,16]){
    kit.song.steps=steps
    const view=new DataView(await wav(kit).arrayBuffer())
    assert.equal(view.getUint32(0),0x52494646)
    assert.equal(view.getUint32(24,true),44100)
    const bytes=2*Math.round(steps*44100*15/kit.song.bpm)
    assert.equal(view.getUint32(40,true),bytes)
    assert.equal(view.byteLength,44+bytes)
    assert(mixLoop(kit).some(x=>x>.05))
  }
  dry.song.notes.fill(-1)
  assert(mixLoop(dry).every(x=>x===0))
})
test('PATCH | indexed solids, projections, moving key and module poses agree with picking',()=>{
  const mesh=model()
  assert(mesh.vertices.every(Number.isFinite))
  assert(mesh.indices.every(i=>i<mesh.vertices.length/13))
  assert(mesh.opaque<mesh.indices.length)
  for(const time of [0,3,9]){
    const u=pose({time})
    for(const [i,o] of [...keycaps,...pads,...dials,...transport].entries()){
      const [x,y]=screen(o.x,o.sharp===false?145:o.y,o.z,u)
      assert.equal(pick(x,y,u),i)
    }
    const open=pose({intro:0,time}),pressed=pose({time,press:[1]})
    assert(open[4]<0&&open[5]>0&&open[8]>0&&open[13]<0)
    assert(pressed[group.keyboard*4+2]<u[group.keyboard*4+2])
    assert.equal(Math.abs(pressed[4]),0)
  }
  const noKeys=pose({travel:[1,0,0,1]})
  const [x,y]=screen(keycaps[0].x,146,keycaps[0].z,noKeys)
  assert.equal(pick(x,y,noKeys),-1)
})
test('PATCH | workspace version conflict and team actor projection via in-memory SQL',async()=>{
  const db=await openWorkspace({databasePath:':memory:'})
  const domain={seed,project,run:(state,cmd,actor)=>apply(state,cmd.action,cmd.payload,actor)}
  const access=(token,cmd)=>db.access(token,'patch-demo','patch',domain,cmd)
  try{
    const init=await access('')
    const cmd={version:init.version,action:'place',payload:place()}
    const demo=await access('',cmd)
    assert.equal(demo.version,1)
    await assert.rejects(access('',cmd),{status:409})
    const password='Patch-test-2026'
    const {token}=await db.account('register',{username:'patch_owner',name:'Patch Demo',slug:'patch',password})
    const members={}
    for(const role of ['guest','staff']){
      const username='patch_'+role
      await db.account('add',{username,password,role},token)
      members[role]=(await db.account('login',{username,password})).token
    }
    const blank=await access(members.guest)
    assert.deepEqual(blank.state.orders,[])
    const result=await access(members.guest,{...cmd,version:blank.version})
    assert.equal(result.state.orders.length,1)
    const pending=await access(members.staff)
    assert.equal(pending.state.orders.length,2)
    const build={version:pending.version,action:'assemble',payload:stamp(pending.state.orders[0])}
    await assert.rejects(access(members.guest,build))
    await access(members.staff,build)
    const ownerState=await access(token)
    assert.equal(ownerState.state.orders[0].stage,'building')
    assert.equal((await access('')).state.orders[0].stage,'new')
  }finally{await db.close()}
})

test('PATCH | reduced motion, late device cleanup, freeze, hidden/offscreen and device loss',async()=>{
  const {stage}=await import('../public/patch/stage.mjs')
  const frames=new Map(),events={},nodes={},pref={matches:true}
  let frameId=0,visible,draws=0,disposals=0,loading=[],lost
  function node(){return {dataset:{},classList:{add(){},remove(){}},querySelector(){return {toggleAttribute(){}}}}}
  for(const key of ['canvas','#photo','[data-motion]','#replay'])nodes[key]=node()
  const addEventListener=(type,fn)=>{events[type]=fn}
  const env={
    window:{addEventListener},document:{addEventListener,hidden:false,querySelector:q=>nodes[q]},
    requestAnimationFrame:fn=>{frames.set(++frameId,fn);return frameId},
    cancelAnimationFrame:id=>frames.delete(id),
    matchMedia:()=>pref,IntersectionObserver:class{
      constructor(callback){visible=flag=>callback([{isIntersecting:flag}])}
      disconnect(){}
      observe(){}
    }
  }
  const saved=Object.fromEntries(Object.keys(env).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
  Object.assign(globalThis,env)
  function init(canvas,onLoss,current){
    lost=onLoss
    return new Promise(resolve=>loading.push({current,ready:()=>resolve({
      draw(u){draws++;assert(u.every(Number.isFinite))},dispose(){disposals++}
    })}))
  }
  function frame(){
    assert.equal(frames.size,1)
    const [id,cb]=frames.entries().next().value
    frames.delete(id);cb(performance.now()+17)
  }
  try{
    let picked
    stage({getKit:starter,t:(zh,en)=>en,hit:id=>{picked=id}},init)
    const toggle=nodes['[data-motion]'].onclick,status=()=>nodes.canvas.dataset.status
    visible(true)
    assert.equal(status(),'paused');assert.equal(loading.length,0)
    toggle();assert.equal(loading.length,1)
    visible(false)
    assert(!loading[0].current())
    visible(true)
    assert.equal(loading.length,2)
    loading[1].ready();await Promise.resolve()
    loading[0].ready();await Promise.resolve()
    assert.equal(disposals,1)
    frame();frame();assert.equal(draws,2)
    toggle();assert.equal(status(),'paused');assert.equal(frames.size,0)
    toggle();toggle();assert.equal(frames.size,0)
    toggle();frame()
    document.hidden=true;events.visibilitychange()
    assert.equal(frames.size,0);assert.equal(status(),'idle')
    document.hidden=false;events.visibilitychange();frame()
    visible(false);assert.equal(frames.size,0);visible(true);frame()
    assert.equal(loading.length,2)
    lost();assert.equal(status(),'fallback');assert.equal(frames.size,0);assert.equal(disposals,2)
    nodes.canvas.getBoundingClientRect=()=>({left:0,top:0,width:376,height:242})
    const [clientX,clientY]=screen(24.25,145,29,pose())
    nodes.canvas.onpointerdown({clientX,clientY,button:0})
    assert.equal(picked,0,'A device lost mid-assembly must pick against the static cover')
    visible(false);visible(true);assert.equal(loading.length,2)
    toggle();assert.equal(loading.length,3)
    events.pagehide({persisted:false})
    loading[2].ready();await Promise.resolve()
    assert.equal(disposals,3);assert.equal(frames.size,0)
  }finally{
    for(const [key,descriptor] of Object.entries(saved)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor)
      else delete globalThis[key]
    }
  }
})
