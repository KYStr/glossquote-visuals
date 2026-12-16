import {defaults,voices} from './kit.mjs'
const rate=44100,tau=Math.PI*2
const {sin,exp,min,max}=Math
const period=s=>15/s.bpm
// Render one voice in the time domain, including a dotted-eighth echo.
// Both the real-time sampler and PCM export consume these exact samples.
export function tone(id,kit){
  const [bright,decay,drive,mix]=kit.dial?kit.song.knobs:defaults
  const echo=kit.echo&&kit.keys&&id<13
  const delay=echo?Math.round(rate*period(kit.song)*3):0
  const duration=id<13?.22+decay*.79:[.083,.13,.22,.27,.43,.42][id-13]
  const frames=Math.ceil(rate*duration)
  const out=new Float32Array(frames+delay*3)
  const hz=130.812783*2**(id/12)
  let seed=35821,prev=0
  const amount=1+drive*3
  for(let i=0;i<frames;i++){
    const t=i/rate
    const x=t*tau
    let v
    if(id<13){
      const p=x*hz
      const bell=sin(p+.72*bright*exp(-24*t)*sin(p*2.005))
      const partials=.36*sin(2*p)+.19*sin(3.008*p)+.13*sin(4*p)
      const env=min(1,t*350)*exp(-6*t/duration)
      v=.245*env*(.6+mix*.65)*Math.tanh((bell+.29*sin(.5*p)+bright*partials)*amount)
    }else{
      seed=seed*16807%2147483647
      const noise=seed/1073741824-1,hp=noise-prev
      prev=noise
      switch(id){
        case 13:v=.087*hp*exp(-70*t);break
        case 14:v=.118*(sin(x*970)+sin(x*1370))*exp(-56*t);break
        case 15:v=(.18*noise+.16*sin(x*185))*exp(-28*t);break
        case 16:v=.117*hp*(exp(-31*t)+.7*exp(-260*Math.abs(t-.014))+.54*exp(-260*Math.abs(t-.028)));break
        case 17:v=.424*sin(52*x+10*(1-exp(-42*t)))*exp(-12*t)+.06*noise*exp(-450*t);break
        case 18:v=.27*sin(98*x+6*(1-exp(-34*t)))*exp(-16*t);break
      }
      v*=min(1,t*1600)
    }
    v*=min(1,(frames-i)/125)
    out[i]+=v
    if(echo)for(let j=1;j<=3;j++)out[i+delay*j]+=v*.32**j
  }
  return out
}
export function mixLoop(kit){
  const {song}=kit,length=Math.round(song.steps*period(song)*rate)
  const data=new Float32Array(length),tones=[]
  for(let i=0;i<song.steps;i++)for(const id of voices(kit,i)){
    const at=Math.round(i*period(song)*rate),wave=tones[id]??=tone(id,kit)
    for(let j=0;j<wave.length;j++)data[(at+j)%length]+=wave[j]
  }
  return data
}
export function wav(kit){
  const wave=mixLoop(kit),file=new DataView(new ArrayBuffer(44+2*wave.length))
  function tag(pos,s){for(let i=0;i<s.length;i++)file.setUint8(pos+i,s.charCodeAt(i))}
  const u32=(pos,n)=>file.setUint32(pos,n,true)
  tag(0,'RIFF');u32(4,file.byteLength-8);tag(8,'WAVEfmt ');u32(16,16)
  file.setUint16(20,1,true);file.setUint16(22,1,true)
  u32(24,rate);u32(28,2*rate);file.setUint16(32,2,true);file.setUint16(34,16,true)
  tag(36,'data');u32(40,2*wave.length)
  for(let i=0;i<wave.length;i++)file.setInt16(44+i*2,Math.round(max(-1,min(1,wave[i]*.89))*32767),true)
  return new Blob([file.buffer],{type:'audio/wav'})
}

export function synth(getKit,beat,fail){
  let audio,master,playing=false,next=0,index=0,clock,epoch=0,cache=[],pending=[]
  const ringing=new Set()
  function stop(){
    epoch++
    clearInterval(clock)
    pending.forEach(clearTimeout);pending=[]
    for(const source of ringing)source.stop()
    ringing.clear()
    playing=false
    beat(-1,[])
  }
  function error(){stop();fail()}
  async function unlock(fn){
    const token=epoch
    try{
      if(!audio){
        audio=new AudioContext({latencyHint:'interactive'})
        master=audio.createGain()
        master.gain.value=.89
        master.connect(audio.destination)
      }
      if(audio.state!=='running')await audio.resume()
      if(token===epoch&&!document.hidden)fn()
    }catch{error()}
  }
  function voice(id,start){
    let buffer=cache[id]
    if(!buffer){
      const samples=tone(id,getKit())
      buffer=audio.createBuffer(1,samples.length,rate)
      buffer.copyToChannel(samples,0);cache[id]=buffer
    }
    const source=audio.createBufferSource()
    source.buffer=buffer
    source.connect(master)
    source.onended=()=>{ringing.delete(source);source.disconnect()}
    ringing.add(source)
    source.start(start)
  }
  function pump(){
    try{
      const kit=getKit(),now=audio.currentTime
      if(next<now-.065)next=now+.01
      while(next<now+.073){
        const step=index%kit.song.steps,ids=voices(kit,step)
        for(const id of ids)voice(id,next)
        const timer=setTimeout(()=>{pending=pending.filter(n=>n!==timer);if(playing)beat(step,ids)},max(0,next-audio.currentTime)*1000)
        pending.push(timer)
        next+=period(kit.song);index=step+1
      }
    }catch{error()}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('pagehide',event=>{stop();if(!event.persisted)audio?.close().catch(()=>{})})
  return {
    stop,get playing(){return playing},
    play(){
      stop()
      unlock(()=>{
        next=audio.currentTime+.026;index=0;playing=true
        clock=setInterval(pump,21);pump()
      })
    },
    preview(id){unlock(()=>voice(id,audio.currentTime+.004))},
    invalidate(){cache=[]}
  }
}
