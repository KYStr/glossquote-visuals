import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {seed,authorize,project,apply} from '../domains/forma.mjs'
import {products,mesh} from '../public/forma/furniture.mjs'
import {gallery} from '../public/forma/gallery.mjs'
import {pose,view} from '../public/forma/lens.mjs'
import {mergeSelection,receipt,usage,times,total} from '../public/forma/catalog.mjs'

const guest={id:'guest-a',role:'guest'},other={id:'guest-b',role:'guest'}
const staff={id:'staff-a',role:'staff'},owner={id:'owner-a',role:'owner'}
const chair={sku:'cove',finish:'poppy',qty:1},table={sku:'tide',finish:'walnut',qty:2}
const draft={requestId:'forma-request-001',slot:'',items:[chair]}
const ref=({id,revision})=>({id,revision})
function reject(state,action,payload,who){
  const before=structuredClone(state)
  assert.throws(()=>apply(state,action,payload,who))
  assert.deepEqual(state,before)
}

test('FORMA private list → visit → reschedule after confirmation → staff completion',()=>{
  const s=seed(), [slot,later]=times()
  assert.deepEqual(project(s,guest).orders,[])
  apply(s,'save',draft,guest)
  const order=s.orders[0],key=ref(order)
  assert.equal(order.total,38600)
  assert.equal(project(s,staff).orders.length,1)
  assert.equal(project(s,owner).orders[0].buyer,guest.id)
  for(const role of [staff,other])reject(s,'cancel',key,role)
  assert.ok(!('requestId' in project(s,guest).orders[0]))
  assert.ok(!('buyer' in project(s,guest).orders[0]))
  reject(s,'save',draft,guest)
  reject(s,'confirm',key,staff)
  reject(s,'revise',{...key,slot:'',items:[chair]},guest)
  const update={...key,items:[{...chair,finish:'moss'},table],slot}
  reject(s,'revise',update,other)
  reject(s,'revise',update,staff)
  apply(s,'revise',update,guest)
  assert.equal(order.total,82200)
  assert.equal(order.status,'pending')
  assert.equal(project(s,other).used[slot],1)
  assert.deepEqual(project(s,other).orders,[])
  assert.deepEqual(Object.keys(project(s,staff).orders[0]).sort(),['id','items','revision','slot','status'])
  reject(s,'revise',update,guest)
  reject(s,'cancel',key,guest)
  reject(s,'complete',ref(order),staff)
  reject(s,'confirm',ref(order),guest)
  apply(s,'confirm',ref(order),staff)
  assert.equal(order.status,'confirmed')
  const first=ref(order)
  reject(s,'revise',{...first,items:[chair],slot:''},guest)
  apply(s,'revise',{...first,items:[table],slot:later},guest)
  assert.equal(order.status,'pending')
  assert.equal(usage(s.orders)[slot],undefined)
  assert.equal(order.total,43600)
  reject(s,'complete',first,staff)
  apply(s,'confirm',ref(order),owner)
  apply(s,'complete',ref(order),staff)
  assert.equal(order.status,'done')
  for(const a of ['cancel','complete','confirm'])reject(s,a,ref(order),owner)
  reject(s,'revise',{...ref(order),slot,items:[chair]},guest)
  assert.match(receipt(order,true),/Tide table \/ Walnut \/ 84 × 84 × 36 cm/)
  assert.match(receipt(order,false),/汐紋圓几 \/ 胡桃木/)
  assert.match(receipt(order,false),/NT\$21,800 × 2 = NT\$43,600/)
  assert.ok(receipt(order,true).includes(later.replace('T',' ')))
  assert.ok(!receipt(order,true).includes(guest.id))
})

test('FORMA capacity, cancellations, stale arrivals, replay and date rules',()=>{
  const s=seed(),slot=times()[1],booking={...draft,slot}
  apply(s,'book',booking,guest)
  apply(s,'book',booking,other)
  const a=s.orders[0],b=s.orders[1]
  assert.equal(usage(s.orders)[slot],2)
  reject(s,'book',booking,owner)
  apply(s,'revise',{...ref(a),slot,items:[table]},other)
  reject(s,'book',booking,staff)
  apply(s,'cancel',ref(b),guest)
  assert.equal(usage(s.orders)[slot],1)
  reject(s,'book',booking,guest)
  apply(s,'book',booking,owner)
  assert.equal(usage(s.orders)[slot],2)
  for(const action of ['cancel','confirm'])reject(s,action,ref(b),owner)
  a.slot='2000-01-02T11:00'
  reject(s,'cancel',ref(a),other)
  reject(s,'confirm',ref(a),owner)
  const window=times('2026-12-20T18:00')
  assert.equal(window.length,12)
  assert.equal(window[0],'2026-12-22T11:00')
})

test('FORMA rejects malformed money, unknown design, invalid count, payload, actor and forged slot',()=>{
  const s=seed()
  for(const item of [null,{},[],{qty:1,finish:'ash',sku:'arc'},{...chair,price:1},{...chair,qty:'1'},
    {...chair,qty:1.5},{...chair,qty:7},{...chair,qty:0},{...chair,finish:'constructor'},{...chair,sku:['cove']}]){
    reject(s,'save',{...draft,items:[item]},guest)
  }
  for(const payload of [null,[]])reject(s,'save',payload,guest)
  for(const p of [{total:0},{requestId:'short'},{slot:null},{slot:times()[0]},{items:[]},
    {items:[chair,chair]},{items:[{...chair,qty:6},{...table,qty:6},{...chair,finish:'moss'}]}]){
    reject(s,'save',{...draft,...p},guest)
  }
  for(const slot of ['',[],null,'2011-02-02T15:00','__proto__','2041-05-02T12:30']){
    reject(s,'book',{...draft,slot},guest)
  }
  for(const actor of [null,{id:'',role:'staff'},{id:'z',role:'unknown'}]){
    assert.equal(authorize(s,'confirm',ref(s.orders[0]),actor),false)
    assert.throws(()=>project(s,actor))
    reject(s,'save',draft,actor)
  }
  reject(s,'__proto__',{},owner)
  apply(s,'save',draft)
  assert.equal(s.orders[0].status,'saved')
  assert.equal(total(s.orders[0].items),38600)
  s.orders=Array.from({length:400},()=>structuredClone(s.orders[0]))
  reject(s,'save',draft,guest)
})

test('FORMA shared triangle buffers stay grounded, centered, true to dimensions and normalized across all finishes',()=>{
  for(const p of products){
    const baseline=mesh(p.id,p.finishes[0].id)
    for(const f of p.finishes){
      const m=mesh(p.id,f.id)
      assert.ok(m instanceof Float32Array&&m.length>2700&&m.length%27===0&&m.length===baseline.length)
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
      let changed=false
      for(let i=0;i<m.length;i+=9){
        for(let j=0;j<3;j++){
          lo[j]=Math.min(lo[j],m[i+j])
          hi[j]=Math.max(hi[j],m[i+j])
          if(m[i+j]!==baseline[i+j])assert.fail('geometry moved')
          const color=m[i+6+j]
          if(!(color>=0&&color<=1))assert.fail('invalid sRGB')
          if(baseline[i+6+j]!==color)changed=true
        }
        if(!(Math.abs(Math.hypot(m[i+3],m[i+4],m[i+5])-1)<.00001))assert.fail('bad normal')
      }
      assert.equal(changed,f!==p.finishes[0])
      assert.equal(lo[1],0)
      assert.ok(Math.abs(lo[0]+hi[0])<.003&&Math.abs(lo[2]+hi[2])<.003)
      assert.deepEqual(hi.map((x,j)=>Math.round((x-lo[j])*100)),[p.width,p.height,p.depth])
    }
  }
})

test('FORMA irradiance atlas, indexed draw ranges, camera and image inventory',()=>{
  const {tri,data,objects,exterior}=gallery()
  assert.equal(data.length/10,89034)
  assert.ok(data.length/10<=512*192&&data.every(Number.isFinite))
  assert.ok(tri.every(i=>i<data.length/10)&&exterior<tri.length)
  const bytes=file=>readFileSync(new URL('../public/forma/'+file,import.meta.url))
  const atlas=bytes('occlusion.png')
  assert.deepEqual([atlas.readUInt32BE(16),atlas.readUInt32BE(20)],[512,704])
  for(const file of ['portrait','square','cover','small',...products.flatMap(p=>p.finishes.map(f=>f.id))]){
    assert.equal(bytes(file+'.webp').toString('ascii',8,12),'WEBP')
  }
  for(const [i,obj] of objects.entries()){
    assert.equal(obj.count*9,mesh(products[i].id).length)
    for(const [w,h] of [[320,510],[375,607],[390,784],[768,824],[1440,824],[720,398]]){
      const cam=pose(i,w/h,false,h),v=view(cam,4,w,h)
      assert.ok(v.length===28&&v.every(Number.isFinite))
      assert.ok(Math.abs(Math.hypot(...v.slice(4,7))-1)<1e-6)
      for(let k=0;k<obj.size;k++){
        const start=(obj.offset+k)*10
        const axis=j=>(data[start]-v[0])*v[j]+(data[start+1]-v[1])*v[j+1]+(data[start+2]-v[2])*v[j+2]
        const depth=axis(4)
        const x=(1+v[7]+v[11]*axis(8)/depth)*w/2
        const y=(1-v[19]-v[15]*axis(12)/depth)*h/2
        if(!(depth>0&&x>0&&x<w&&y>0&&y<h))assert.fail('Furniture outside camera')
        if(w<=390&&y>=h-283)assert.fail('Mobile controls overlap the selected piece')
      }
    }
  }
})

test('FORMA room import is atomic including duplicate finishes and exact limits',()=>{
  const items=[{...chair,qty:5},{...table,qty:5}]
  const before=structuredClone(items)
  for(const batch of [[],null,[chair,chair],[table,chair,chair],[chair,{...table,finish:'wrong'}],[table,null]]){
    assert.equal(mergeSelection(items,batch),null)
    assert.deepEqual(items,before)
  }
  const next=mergeSelection(items,[chair,table])
  assert.deepEqual(next,[{...chair,qty:6},{...table,qty:6}])
  assert.equal(mergeSelection(next,[{...chair,finish:'plum'}]),null)
  assert.deepEqual(items,before)
  assert.deepEqual(mergeSelection([],[table,table]),[table])
})
