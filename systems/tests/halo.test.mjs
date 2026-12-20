import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed,apply,project} from '../domains/halo.mjs'
import {compose,wav} from '../public/halo/audio.mjs'
const guest={id:'G1',role:'guest'}, other={role:'guest',id:'G2'}, staff={id:'S',role:'staff'}
const pick={voice:'velvet',tail:'float',usage:'digital',cut:'logo'}
const order={...pick,requestId:'halo-test-case-01'}
test('HALO quotes and confirms a versioned creative brief',()=>{
  const s=seed()
  apply(s,'place',order,guest)
  const {id,revision,total}=s.orders[0]
  assert.equal(total,18000)
  assert.throws(()=>apply(s,'place',order,guest))
  assert.deepEqual(project(s,other),{orders:[]})
  assert(!('total' in project(s,staff).orders[0]))
  assert.throws(()=>apply(s,'cancel',{id,revision},other))
  assert.throws(()=>apply(s,'accept',{id,revision},guest))
  apply(s,'revise',{id,revision,...pick,usage:'brand',cut:'pair'},guest)
  assert.equal(s.orders[0].total,36500)
  assert.throws(()=>apply(s,'accept',{id,revision},staff))
  const act=(action,actor)=>apply(s,action,{id,revision:s.orders[0].revision},actor)
  assert.throws(()=>act('deliver',staff))
  act('accept',staff)
  assert.throws(()=>act('cancel',guest))
  act('deliver',staff)
  assert.equal(project(s,guest).orders[0].stage,'done')
  assert.throws(()=>act('deliver',staff))
})
test('HALO rejects unknown products, changed prices and replayed transitions',()=>{
  const s=seed()
  for(const delta of [{voice:'other'},{usage:'free'},{total:0},{cut:[]},{tail:null},{requestId:'a'}]){
    assert.throws(()=>apply(s,'place',{...order,...delta},guest))
  }
  assert.equal(s.orders.length,1)
  apply(s,'place',order,guest)
  const {id,revision}=s.orders[0]
  apply(s,'cancel',{id,revision},guest)
  assert.throws(()=>apply(s,'cancel',{id,revision},guest))
  assert.equal(project(s,guest).orders[0].stage,'cancelled')
})
test('HALO six variants, sound envelope, 48 kHz WAV and cue lengths',async()=>{
  const energies=new Set()
  for(const voice of ['ripple','velvet','spark'])for(const tail of ['float','clean']){
    const samples=compose({voice,tail})
    assert.equal(samples.length,192000)
    assert(samples.every(n=>Math.abs(n)<.62))
    const energy=samples.reduce((s,v)=>s+v*v,0)
    assert(energy>1)
    energies.add(energy)
  }
  assert.equal(energies.size,6)
  for(const cue of [true,false]){
    const data=new DataView(await wav(pick,cue).arrayBuffer())
    assert.equal(data.getUint32(24,true),48000)
    assert.equal(data.byteLength,44+96000*(cue?1:4))
  }
})
