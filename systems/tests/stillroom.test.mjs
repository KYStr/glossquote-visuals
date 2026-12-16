import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {seed,apply,project,authorize} from '../domains/stillroom.mjs'
import {openWorkspace} from '../workspace.mjs'
import {shows,films,findShow,tariffs,seats,time,chooseShow,clash} from '../public/stillroom/programme.mjs'
import {itinerary} from '../public/stillroom/card.mjs'
import {timecode,makeProjector} from '../public/stillroom/projector.mjs'

const a={role:'guest',id:'a'},b={role:'guest',id:'b'}
const owner={role:'owner',id:'o'},staff={role:'staff',id:'s'}
const ref=({id,revision})=>({id,revision})
const spec=(show='A1',qty=1,type='standard')=>({show,qty,type,total:qty*tariffs[type]})
const booking=(id='A1',n=1,k='standard',req='request_still_1')=>({requestId:req,...spec(id,n,k)})
const pick=(film=0)=>({film,revision:null,saved:true})
function rejects(state,action,p,actor=a,pattern=/ \| /){
  const before=structuredClone(state)
  assert.throws(()=>apply(state,action,p,actor),pattern)
  assert.deepEqual(state,before)
}

test('stillroom / every listed screening, tariff and quantity uses server pricing',()=>{
  assert.equal(films.length,3)
  assert.equal(shows.length,9)
  assert.equal(new Set(shows.map(s=>s.id)).size,9)
  for(const show of shows){
    assert.equal(show.end-show.start,films[show.film].length)
    assert.match(time(show),/^\d\d:\d\d–\d\d:\d\d$/)
    for(const [type,price] of Object.entries({student:160,standard:220})){
      for(let qty=1;qty<=4;qty++){
        const s=seed(),p=booking(show.id,qty,type)
        const left=seats(s.orders,show)
        if(qty>left){rejects(s,'place',p,a,/Not enough seats/);continue}
        apply(s,'place',p,a)
        assert.equal(s.orders[0].total,price*qty)
        assert.equal(project(s,b).available[show.id],left-qty)
      }
    }
  }
})
test('stillroom / reject malformed fields, price tampering and identities before mutation',()=>{
  const s=seed()
  for(const changes of [{qty:'1'},{qty:1.1},{qty:0},{qty:-1},{qty:5,total:1100},{type:'__proto__'},
    {type:'constructor'},{type:['standard']},{type:'student'},{total:0},{total:'220'},{show:'A4'},
    {show:['A1']},{buyer:b.id},{requestId:'bad'},{requestId:' '.repeat(16)},{requestId:'x'.repeat(65)}]){
    rejects(s,'place',{...booking(),...changes})
  }
  for(const actor of [null,{},staff,{role:'owner',id:''},{role:'demo',id:'guest'},{role:'unknown',id:'a'}]){
    rejects(s,'place',booking(),actor)
    rejects(s,'save',pick(),actor)
  }
  rejects(s,'save',pick(3))
  rejects(s,'save',pick('1'))
  rejects(s,'save',{...pick(),saved:'yes'})
  for(const action of ['__reset','constructor','admit','verify','revise','cancel','oops'])rejects(s,action,{})
  assert.throws(()=>project(s,null))
})
test('stillroom / saved collection is private, reversible, persisted and replay-safe',()=>{
  const s=seed()
  apply(s,'save',pick(),a)
  rejects(s,'save',pick())
  const list=project(s,a).shelves[0]
  assert.deepEqual(list.films,[0])
  const payload={...pick(2),revision:list.revision}
  apply(s,'save',payload,a)
  rejects(s,'save',payload)
  assert.deepEqual(project(s,b).shelves,[])
  assert.deepEqual(project(s,staff).shelves,[])
  const after=JSON.parse(JSON.stringify(s))
  assert.deepEqual(project(after,a).shelves[0].films,[0,2])
  apply(after,'save',{...pick(),saved:false,revision:after.shelves[0].revision},a)
  assert.deepEqual(project(after,a).shelves[0].films,[2])
  rejects(after,'save',pick())
})
test('stillroom / conflicting screenings, quantity, capacity release and stale edits',()=>{
  const s=seed()
  apply(s,'place',booking('A1',3),a)
  const o=s.orders[0],initial=ref(o),code=o.code
  rejects(s,'place',booking('C1'),a,/Duplicate/)
  rejects(s,'place',booking('A1',1,'student','another_request'),a,/Already booked/)
  rejects(s,'place',booking('A2',1,'student','another_request'),a,/overlaps/)
  rejects(s,'revise',{...initial,...spec('A1',3)})
  rejects(s,'revise',{...initial,...spec('A2',3)})
  rejects(s,'revise',{...initial,...spec('A2'),total:1})
  apply(s,'revise',{...initial,...spec('A2',2,'student')},a)
  assert.notEqual(o.code,code)
  assert.equal(o.total,320)
  assert.equal(seats(s.orders,findShow('A2')),0)
  assert.equal(seats(s.orders,findShow('A1')),20)
  rejects(s,'place',booking('A2'),b,/Not enough seats/)
  rejects(s,'verify',{...ref(o),code},staff)
  rejects(s,'cancel',initial)
  rejects(s,'revise',{...initial,...spec()})
  apply(s,'place',booking('C2',1,'student','another_request'),a)
  rejects(s,'revise',{...ref(o),...spec('C1')},a,/overlaps/)
  apply(s,'cancel',ref(o),a)
  rejects(s,'cancel',ref(o))
  rejects(s,'verify',{...ref(o),code:o.code},owner)
  rejects(s,'place',booking(),a,/Duplicate/)
  apply(s,'place',booking('A2',2),b)
  assert.equal(project(s,a).available.A2,0)
})
test('stillroom / authorization, actor projections and two-step admission',()=>{
  const s=seed()
  apply(s,'place',booking(),a)
  const o=s.orders[0],token=ref(o)
  apply(s,'place',booking(),b)
  assert.deepEqual(project(s,a).orders.map(o=>o.id),[token.id])
  assert.doesNotMatch(JSON.stringify(project(s,b)),/buyer|requestId/)
  assert.equal(project(s,staff).orders.length,5)
  assert.doesNotMatch(JSON.stringify(project(s,staff)),/buyer|requestId|total/)
  assert(project(s,staff).orders.every(o=>o.sample?!!o.code:!o.code))
  for(const other of [b,staff,owner]){
    assert(!authorize(s,'cancel',token,other))
    rejects(s,'cancel',token,other)
    rejects(s,'revise',{...token,...spec('A3')},other)
  }
  rejects(s,'verify',{...token,code:o.code},a)
  rejects(s,'admit',token,owner)
  rejects(s,'verify',{...token,code:'000000'},staff)
  rejects(s,'verify',{...token,code:Number(o.code)},staff)
  apply(s,'verify',{...token,code:o.code},staff)
  assert.equal(o.status,'verified')
  rejects(s,'verify',{...token,code:o.code},staff)
  rejects(s,'cancel',ref(o),a)
  rejects(s,'revise',{...ref(o),...spec('B1')},a)
  rejects(s,'admit',token,owner)
  rejects(s,'admit',ref(o),a)
  apply(s,'admit',ref(o),owner)
  assert.equal(project(s,a).orders[0].status,'admitted')
  rejects(s,'admit',ref(o),staff)
  rejects(s,'cancel',ref(o),a)
})
test('stillroom / offline itinerary follows the latest edit, order, code and language',()=>{
  const s=seed()
  apply(s,'place',booking('C1',2,'student'),a)
  apply(s,'place',booking('A1',1,'standard','another_request'),a)
  apply(s,'place',booking('B1',1,'standard','third_booking'),a)
  apply(s,'cancel',ref(s.orders[0]),a)
  const rows=project(s,a).orders
  const zh=itinerary(rows,'zh-Hant'),en=itinerary(rows,'en')
  assert(zh.indexOf('末班電車')<zh.indexOf('天光之前'))
  assert(en.indexOf('Last Train')<en.indexOf('First Sun'))
  assert.match(zh,/學生票 × 2/)
  assert.match(en,/Student × 2/)
  for(const card of [zh,en]){
    assert.match(card,/NT\$540/)
    assert(card.includes(rows[1].code)&&card.includes(rows[2].code))
    assert(!card.includes(rows[0].id))
    assert.doesNotMatch(card,/script|https?:\/\/|requestId|buyer/)
  }
})
test('stillroom / real in-memory team, competing transactions and version conflict rollback',async t=>{
  const db=await openWorkspace({databasePath:':memory:'})
  t.after(()=>db.close())
  const password='fictional-sample-2027'
  const slug='stillroom'
  const {token}=await db.account('register',{name:'Projection room',slug,username:'box_office',password})
  const login=async(username,role)=>{
    await db.account('add',{username,password,role},token)
    return (await db.account('login',{username,password,scope:'visuals'})).token
  }
  const guest1=await login('cine_1','guest'),guest2=await login('cine_2','guest')
  const worker=await login('gate_1','staff')
  const engine={seed,project,run:(s,c,user)=>apply(s,c.action,c.payload,user)}
  const access=(id,command)=>db.access(id,'',slug,engine,command)
  const {version}=await access(guest1)
  const cmd={version,action:'place',payload:booking('A2',2)}
  const results=await Promise.allSettled([access(guest1,cmd),access(guest2,cmd)])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409)
  const [winner,loser]=results[0].status==='fulfilled'?[guest1,guest2]:[guest2,guest1]
  const o=(await access(winner)).state.orders[0]
  const after=await access(loser)
  assert.deepEqual(after.state.orders,[])
  assert.equal(after.state.available.A2,0)
  await assert.rejects(access(loser,{...cmd,version:after.version}),/Not enough seats/)
  await assert.rejects(access(loser,{version:after.version,action:'cancel',payload:ref(o)}),/Access denied/)
  assert.equal((await access(worker)).version,after.version)
  await access(worker,{version:after.version,action:'verify',payload:{...ref(o),code:o.code}})
  assert.equal((await access(winner)).state.orders[0].status,'verified')
})
test('stillroom / 24 fps strip, local assets and aggregate gzip cap',()=>{
  for(const [frame,label] of [[0,'00:00:00'],[239,'00:09:23'],[240,'00:10:00'],[480,'00:20:00'],[719,'00:29:23']]){
    assert.equal(timecode(frame),label)
  }
  const root=new URL('../public/stillroom/',import.meta.url)
  const files=[...readdirSync(root),'../client.mjs']
  const bytes=files.reduce((n,f)=>n+gzipSync(readFileSync(new URL(f,root))).length,0)
  assert(bytes<2*1024*1024,bytes+' gzip bytes')
  const html=readFileSync(new URL('index.html',root),'utf8')
  assert.equal(html.match(/<canvas/g).length,1)
  for(const f of films)assert(files.includes(f.image+'.webp'))
  for(const [,src] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert(files.includes(src))
})
test('stillroom / unavailable device and pipeline creation failure clean up',async t=>{
  let destroyed=0,lost=0,uncaptured
  const original=Object.getOwnPropertyDescriptor(navigator,'gpu')
  const gpu={getPreferredCanvasFormat:()=>'bgra8unorm',requestAdapter:async()=>null}
  Object.defineProperty(navigator,'gpu',{value:gpu,configurable:true})
  t.after(()=>{if(original)Object.defineProperty(navigator,'gpu',original);else delete navigator.gpu})
  const canvas={getContext:()=>({unconfigure:()=>{}})}
  await assert.rejects(makeProjector(canvas,()=>lost++),/unavailable/)
  const device={
    lost:new Promise(()=>{}),destroy:()=>destroyed++,addEventListener:(name,fn)=>{uncaptured=fn},
    createShaderModule:()=>({}),createRenderPipelineAsync:async()=>{throw Error('pipeline failed')}
  }
  gpu.requestAdapter=async()=>({requestDevice:async()=>device})
  await assert.rejects(makeProjector(canvas,()=>lost++),/pipeline failed/)
  uncaptured()
  assert.equal(destroyed,1)
  assert.equal(lost,0)
})

test('stillroom / preselect respects explicit, filtered, alternate and unavailable shows',()=>{
  const s=seed()
  const preferred=(id,scope=[],qty=1)=>{
    const view=project(s,a)
    return chooseShow(1,id,scope,qty,show=>clash(view.orders,show)?0:view.available[show.id])
  }
  assert.equal(preferred('B1',['A2','C3']),'B1')
  assert.equal(preferred(null,['C3']),'C3')
  assert.equal(preferred('A2',[],4),'B1')
  apply(s,'place',booking('A2',2),b)
  assert.equal(preferred('A2',['A2']),'B1','sold out, broaden dates')
  assert.equal(preferred('A2',['A2','C3']),'C3','sold out, prefer filtered alternate')
  apply(s,'cancel',ref(s.orders[0]),b)
  apply(s,'place',booking('A1'),a)
  assert.equal(preferred(null,['A2','B1','C3']),'B1','poster after booking A1')
  assert.equal(preferred(null,['A2']),'B1','A2 conflicts, broaden dates')
  assert.equal(preferred('A2',['A2','C3']),'C3','A2 conflicts, prefer filtered alternate')
  apply(s,'place',booking('B2',1,'standard','second_booking'),a)
  assert.equal(preferred(null,['A2','B1']),'C3')
  apply(s,'place',booking('C3',1,'standard','third_booking'),a)
  assert.equal(preferred(null,['A2','B1','C3']),undefined)
})
