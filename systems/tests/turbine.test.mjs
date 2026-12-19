import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {seed,authorize,apply,project} from '../domains/turbine.mjs'
import {estimate,capacity,validCase} from '../public/turbine/plan.mjs'
import {sheet,chart} from '../public/turbine/sheet.mjs'
import {shot} from '../public/turbine/survey.mjs'
import {model} from '../public/turbine/rotor.mjs'
import {openWorkspace} from '../workspace.mjs'

const owner={role:'owner',id:'manager'},staff={role:'staff',id:'planner'}
const a={role:'guest',id:'guest-a'},b={role:'guest',id:'guest-b'}
const info={wind:8,count:12,company:'海岸電力',topic:'site',slot:'tue',note:'比較兩處淺灘'}
const request={...info,requestId:'consult-001-a'}
const ref=({id,revision})=>({id,revision})
function rejected(s,action,p,user){
  const before=structuredClone(s)
  assert.throws(()=>apply(s,action,p,user),/ \| /)
  assert.deepEqual(s,before)
}

test('turbine: 840 combinations use stated capacity, losses and GWh rounding',()=>{
  let points=0
  for(let wind=4;wind<=14;wind+=.5)for(let count=1;count<=40;count++){
    const p=estimate(wind,count)
    assert.equal(p.mw,count*12)
    assert.equal(p.percent,5*(wind-1))
    const full=p.mw*8760*.05*(wind-1)*.9/1000
    assert(Math.abs(full-p.gwh)<=.0500001)
    const c=chart({wind,count})
    assert(c.cx>=4&&c.cx<=144&&c.cy>=6&&c.cy<56)
    points++
  }
  assert.equal(points,840)
  assert.equal(estimate(8,12).gwh,397.4)
  assert.notEqual(chart(info).curve,chart({...info,count:13}).curve)
})
test('turbine: strict request shape, ranges and server-only fields',()=>{
  const s=seed()
  for(const patch of [{wind:4.2},{wind:'7'},{wind:14.5},{wind:3},{wind:Infinity},{wind:null},{count:41},{count:0},
    {count:3.2},{count:'3'},{slot:'toString'},{topic:['layout']},{note:{}},{company:' '},{company:'Desk\nname'},
    {note:'<img>'},{note:'a'.repeat(241)},{requestId:'short'},{requestId:'_'.repeat(65)},{gwh:2},{total:1},
    {status:'scheduled'},{reply:'spoof'},{creator:b.id},{mw:999}]){
    rejected(s,'request',{...request,...patch},a)
  }
  for(const user of [staff,{id:'',role:'owner'},null,{id:'5',role:'admin'}])rejected(s,'request',request,user)
  for(const payload of [null,[],1,{}])rejected(s,'request',payload,a)
  apply(s,'request',request,a)
  assert.equal(s.requests[0].gwh,397.4)
})
test('turbine: separate guest scopes, team projections, no guessed ownership',()=>{
  const s=seed()
  apply(s,'request',request,a)
  const r=s.requests[0]
  apply(s,'request',{...request,company:'Elsewhere'},b)
  assert.equal(project(s,a).requests.length,1)
  assert.equal(project(s,a).requests[0].company,info.company)
  assert.equal(project(s,b).requests[0].company,'Elsewhere')
  for(const user of [a,b,staff])assert.doesNotMatch(JSON.stringify(project(s,user)),/creator|requestId/)
  assert.equal(project(s,staff).requests.length,3)
  assert.equal(project(s,owner).requests.length,3)
  assert.deepEqual(project(s,null).requests,[])
  for(const user of [b,owner,staff]){
    assert(!authorize(s,'cancel',ref(r),user))
    rejected(s,'cancel',ref(r),user)
    rejected(s,'revise',{...ref(r),...info},user)
  }
  for(const op of ['schedule','complete','createCase','publishCase','saveCase','withdrawCase','__reset','bad']) {
    assert(!authorize(s,op,ref(r),a))
    rejected(s,op,ref(r),a)
  }
})
test('turbine: demo edit, stale form, cancellation, retry and serialization',()=>{
  const s=seed()
  apply(s,'request',request)
  const r=s.requests[0],old=ref(r)
  rejected(s,'request',request)
  apply(s,'revise',{...old,...info,wind:14,count:40,slot:'wed'})
  assert.equal(r.gwh,2459.8)
  assert.equal(s.remaining.tue,capacity)
  rejected(s,'cancel',old)
  rejected(s,'schedule',{...old,reply:'Next week'})
  rejected(seed(),'cancel',ref(r))
  const next=JSON.parse(JSON.stringify(s))
  apply(next,'cancel',ref(r))
  assert.equal(next.requests[0].status,'cancelled')
  rejected(next,'cancel',ref(next.requests[0]))
  rejected(next,'request',request)
  rejected(next,'schedule',{...ref(next.requests[0]),reply:'test'})
})
test('turbine: capacity is shared, same-slot edit, reassignment and release',()=>{
  const s=seed()
  for(let i=0;i<capacity;i++)apply(s,'request',{...request,requestId:randomUUID()},a)
  assert.equal(project(s,b).remaining.tue,0)
  rejected(s,'request',request,b)
  apply(s,'request',{...request,slot:'fri'},b)
  rejected(s,'revise',{...ref(s.requests[0]),...info},b)
  const r=s.requests[1]
  apply(s,'revise',{...ref(r),...info,count:3},a)
  apply(s,'schedule',{...ref(r),reply:'已安排'},staff)
  assert.equal(s.remaining.tue,0)
  apply(s,'cancel',ref(r),a)
  assert.equal(s.remaining.tue,1)
  apply(s,'revise',{...ref(s.requests[0]),...info},b)
  assert.equal(s.remaining.fri,capacity)
})
test('turbine: owner and staff follow-up requires current revision, valid reply and ordered stages',()=>{
  const s=seed()
  apply(s,'request',request,a)
  const r=s.requests[0]
  rejected(s,'complete',{...ref(r),reply:'done'},staff)
  for(const reply of ['',null,{},'<html>', 'x'.repeat(241)])rejected(s,'schedule',{...ref(r),reply},staff)
  const first={...ref(r),reply:'Bring a map'}
  apply(s,'schedule',first,staff)
  rejected(s,'schedule',first,owner)
  rejected(s,'revise',{...info,...ref(r)},a)
  const second={...ref(r),reply:'Agreed layout'}
  apply(s,'complete',second,owner)
  rejected(s,'complete',second,staff)
  rejected(s,'cancel',ref(r),a)
  assert.equal(project(s,a).requests[0].reply,first.reply)
  assert.equal(project(s,a).requests[0].outcome,second.reply)
  assert.equal(s.remaining.tue,capacity)
})
test('turbine: staged bilingual drafts never replace the live article before publication',()=>{
  const s=seed(),existing=s.cases[0]
  const publicTitle=existing.live.titleEn
  const write={...ref(existing),...existing.draft,titleZh:'新稿',titleEn:'Hidden project'}
  apply(s,'saveCase',write,staff)
  const publicState=project(s,a)
  assert.equal(publicState.cases[0].titleEn,publicTitle)
  assert.doesNotMatch(JSON.stringify(publicState),/draft|Hidden project|新稿|pending/)
  rejected(s,'publishCase',ref(write),owner)
  rejected(s,'saveCase',write,staff)
  apply(s,'publishCase',ref(existing),owner)
  assert.equal(project(s,b).cases[0].titleZh,'新稿')
  assert.equal(project(s,b).cases[0].titleEn,'Hidden project')
  rejected(s,'publishCase',ref(existing),owner)
  apply(s,'withdrawCase',ref(existing),staff)
  assert.equal(project(s,a).cases.length,2)
  rejected(s,'withdrawCase',ref(existing),staff)
  apply(s,'publishCase',ref(existing),staff)
  assert.equal(project(s,a).cases.length,3)
})
test('turbine: new cases are private, validated, replay-safe and image selections are local',()=>{
  const s=seed()
  assert(s.cases.every(e=>validCase(e.draft)))
  const payload={...s.cases[1].draft,titleEn:'Draft A',requestId:randomUUID()}
  for(const patch of [{titleEn:''},{bodyZh:'<iframe>'},{titleZh:'a\u202eb'},{bodyEn:'x'.repeat(501)},{wind:15},{count:1.25},
    {photo:'../cover'},{photo:'constructor'},{coast:[1]},{coast:{toString:null}},{live:true},{draft:null}]){
    rejected(s,'createCase',{...payload,...patch},staff)
  }
  apply(s,'createCase',payload,staff)
  rejected(s,'createCase',payload,staff)
  assert.doesNotMatch(JSON.stringify(project(s,a)),/Draft A/)
  const entry=project(s,staff).cases[0]
  assert.equal(entry.draft.titleEn,'Draft A')
  apply(s,'publishCase',ref(entry),staff)
  assert.equal(project(s,a).cases[0].titleEn,'Draft A')
})
test('turbine: one-page files reflect the chosen language and exact values without client text',()=>{
  const s=seed()
  apply(s,'request',request)
  const plan=s.requests[0]
  for(const en of [true,false]){
    const html=sheet(plan,en)
    for(const expected of ['397.4 GWh','144 MW','12 × 12 MW','8 m/s','35%','8,760',en?'Site screening':'場址初選',en?'Tue':'週二',
      en?'Requested':'待安排',en?'lang="en"':'lang="zh-Hant"','size:A4'])assert(html.includes(expected),expected)
    assert.doesNotMatch(html,/海岸電力|比較兩處淺灘|<script|https?:/)
  }
})
test('turbine: mesh buffers and camera remain finite through full control limits',()=>{
  for(const far of [false,true]){
    const {vertices,indices}=model(far)
    assert.equal(vertices.length%8,0)
    assert.equal(indices.byteLength%4,0)
    assert(indices.every(i=>i*8<vertices.length))
    assert(vertices.every(Number.isFinite))
  }
  for(const aspect of [320/720,390/844,768/1024,1440/900,720/450])for(const count of [1,12,40]){
    for(const time of [0,.25,1.5,2.5,4,9])for(const wind of [4,8,14]){
      const {camera,sites}=shot(aspect,time,3.46-time*.9,wind,count)
      assert.equal(camera.length,12)
      assert.equal(sites.length,count*8)
      assert([...camera,...sites].every(Number.isFinite))
    }
  }
})
test('turbine: in-memory workspace serializes competing versions, scopes demos and persists JSON',async t=>{
  const db=await openWorkspace({databasePath:':memory:'})
  t.after(()=>db.close())
  const domain={seed,project,run:(s,{action,payload},actor)=>apply(s,action,payload,actor)}
  const access=(key,command)=>db.access('',key,'turbine',domain,command)
  const {version}=await access('demo-one')
  const send=()=>access('demo-one',{version,action:'request',payload:request})
  const result=await Promise.allSettled([send(),send()])
  assert.equal(result.filter(p=>p.status==='fulfilled').length,1)
  assert.equal(result.find(p=>p.status==='rejected').reason.status,409)
  assert.equal((await access('demo-one')).state.requests.length,2)
  assert.equal((await access('demo-two')).state.requests.length,1)
})

test('turbine: real workspace sessions, staff publication and guest follow-up across reloads',async t=>{
  const db=await openWorkspace({databasePath:':memory:'})
  t.after(()=>db.close())
  const slug='turbine'
  const user=()=>({username:'qa_'+randomUUID().slice(0,8),password:randomUUID()})
  const {token:manager}=await db.account('register',{slug,name:'Fictional Harbour',...user()})
  async function member(role){
    const account=user()
    await db.account('add',{role,...account},manager)
    return (await db.account('login',{scope:'visuals',...account})).token
  }
  const client=await member('guest'),planner=await member('staff')
  const domain={seed,project,run:(s,{action,payload},actor)=>apply(s,action,payload,actor)}
  const get=(token,command)=>db.access(token,'',slug,domain,command)
  const put=(token,action,payload,version)=>get(token,{action,payload,version})
  const initial=await get(manager)
  const submitted=await put(client,'request',request,initial.version)
  const r=submitted.state.requests[0]
  assert.equal(submitted.state.requests.length,1)
  await assert.rejects(put(planner,'schedule',{...ref(r),reply:'Meet at port'},initial.version),{status:409})
  const accepted=await put(planner,'schedule',{...ref(r),reply:'Meet at port'},submitted.version)
  const entry=accepted.state.cases[0]
  const saved=await put(planner,'saveCase',{...ref(entry),...entry.draft,titleEn:'Draft harbour'},accepted.version)
  assert.doesNotMatch(JSON.stringify((await get(client)).state),/Draft harbour/)
  await assert.rejects(put(client,'publishCase',ref(saved.state.cases[0]),saved.version),/ \| /)
  await put(manager,'publishCase',ref(saved.state.cases[0]),saved.version)
  const synced=await get(client)
  assert.equal(synced.state.cases[0].titleEn,'Draft harbour')
  assert.equal(synced.state.requests[0].reply,'Meet at port')
  assert.equal(synced.state.requests[0].status,'scheduled')
})
