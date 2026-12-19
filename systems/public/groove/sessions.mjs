import { records } from './catalog.mjs'

// Four-bar originals in sixteenths. Each B side transposes the harmony and
// shifts the bass pattern. No samples, microphone or network audio.
const scores = [
  { bass:[38,43,36,41], keys:[0,3,7,10,14], accents:[0,3,7,10,14],
    kicks:[0,6,8,11], snares:[4,12], hats:[0,2,5,6,8,10,11,14], chords:[0,6,11], swing:.17 },
  { bass:[33,29,36,31], keys:[0,7,10,14,19], accents:[0,10],
    kicks:[0,8], snares:[12], hats:[2,6,10,14], chords:[2,10], swing:0 },
  { bass:[36,36,39,34], keys:[0,3,5,10,12], accents:[1,5,8,10,15],
    kicks:[0,3,7,10,14], snares:[4,11,13], hats:[1,3,5,7,8,9,12,14,15], chords:[3,8,14], swing:.10 }
]

export function sessions(ended, fail) {
  let context, noise, current, timer
  function stop() {
    clearTimeout(timer)
    if (!current) return
    const t = context.currentTime, gain = current.master.gain
    gain.cancelScheduledValues(t)
    gain.setTargetAtTime(0,t,.009)
    const last = current
    setTimeout(() => {
      for (const node of last.sources) node.stop()
      last.delay.disconnect()
      last.master.disconnect()
    },60)
    current = null
  }
  function arm(index,track) {
    stop()
    try {
      if (!context) {
        context = new AudioContext()
        noise = context.createBuffer(1,context.sampleRate/4,context.sampleRate)
        const data = noise.getChannelData(0)
        for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1
      }
      const master = context.createGain(), delay = context.createDelay()
      master.gain.value = .52
      master.connect(context.destination)
      const session = current = { index,track,master,delay,sources:[],started:false }
      context.resume().catch(() => { if (current === session) {stop(); fail()} })
      return true
    } catch { fail(); return false }
  }
  function start() {
    if (!current || current.started) return
    current.started = true
    const {index,track,master,delay,sources} = current
    const score = scores[index], dub = index === 1, cuts = index === 2
    const beat = 60/records[index].bpm, step = beat/4, zero = context.currentTime+.03
    const end = zero+64*step
    const feedback = context.createGain()
    delay.delayTime.value = beat*.75
    feedback.gain.value = dub ? .39 : .13
    delay.connect(feedback)
    feedback.connect(delay)
    feedback.connect(master)
    const hz = midi => 440*2**((midi-69)/12)
    function hit(node,t,length,volume,attack=.004,echo=false,filter=0) {
      const env = context.createGain()
      env.gain.setValueAtTime(.0001,t)
      env.gain.linearRampToValueAtTime(volume,t+attack)
      env.gain.exponentialRampToValueAtTime(.0001,t+length)
      if (filter) {
        const high = context.createBiquadFilter()
        high.type = 'highpass'
        high.frequency.value = filter
        node.connect(high).connect(env)
      } else node.connect(env)
      env.connect(master)
      if (echo) env.connect(delay)
      node.start(t)
      node.stop(t+length+.01)
      sources.push(node)
    }
    function tone(t,note,length,vol,shape='sine',echo=false,attack) {
      const osc = context.createOscillator()
      osc.type = shape
      osc.frequency.value = hz(note)
      hit(osc,t,length,vol,attack,echo)
    }
    function hiss(t,vol,length,filter) {
      const node = context.createBufferSource()
      node.buffer = noise
      hit(node,t,length,vol,.002,false,filter)
    }
    for (let tick=0;tick<64;tick++) {
      const j = tick%16, bar = Math.floor(tick/16)
      const t = zero + (tick + (j%2)*score.swing)*step
      const root = score.bass[(bar+track)%4]+[0,5,-2][track]
      if (score.kicks.includes(j)) {
        const kick = context.createOscillator()
        kick.frequency.setValueAtTime(155,t)
        kick.frequency.exponentialRampToValueAtTime(46,t+.07)
        hit(kick,t,.38,.71)
      }
      if (score.snares.includes(j)) {
        hiss(t,.23,.19,1500)
        tone(t,54,.18,.12)
      }
      if (score.hats.includes(j)) hiss(t,j%4===2?.097:.061,j===14?.16:.065,6700)
      if (score.accents.includes((j+track*2)%16)) {
        const note = root+(j===10?7:j===14?12:0)
        tone(t,note,dub?1.3:.44,.32)
        tone(t,note+12,.23,.09,'triangle')
      }
      if (score.chords.includes(j)) {
        score.keys.slice(1).forEach((note,k) => {
          tone(t+k*.008,root+12+note,dub?2.8:cuts?.26:1.1,.083,cuts?'triangle':'sine',true,dub?.11:.007)
          if (!cuts && !dub) tone(t+k*.008,root+31+note,.14,.015)
        })
      }
      if ([2,7,13].includes(j) && (bar+track)%2===1) {
        const lead = score.keys[(bar+j+track)%5]
        tone(t,root+24+lead,beat,.093,'sine',true)
      }
    }
    master.gain.setValueAtTime(.52,end-.32)
    master.gain.linearRampToValueAtTime(0,end)
    timer = setTimeout(ended,(end-context.currentTime)*1000+30)
  }
  window.addEventListener('pagehide',() => { stop(); context?.close(); context = null })
  return { arm, start, stop }
}
