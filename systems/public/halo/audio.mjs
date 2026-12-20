const hz=48000
const score = {
  ripple:[[0,74,.95],[.34,81,.59],[.68,88,.51],[1.21,85,.48],[1.47,78,.5],[1.8,86,.61],[2.18,81,.52],[2.38,98,.26]],
  velvet:[[0,53,.84],[.08,60,.69],[.18,64,.64],[.5,67,.55],[.87,72,.56],[1.27,74,.69],[1.8,58,.81],[1.88,65,.71],[1.96,69,.65],[2.22,72,.64]],
  spark:[[0,62,.62],[.12,69,.57],[.24,78,.51],[.61,85,.52],[1.04,74,.56],[1.17,81,.46],[1.47,86,.57],[1.82,74,.55],[1.96,81,.6],[2.1,88,.71],[2.23,90,.63]]
}
export function compose({voice,tail},cue=false){
  const wave=new Float32Array(hz*(cue?1:4))
  const timbre=voice==='velvet'?[[1,1,2.4],[2,.25,5],[3.005,.095,7]]:voice==='spark'?[[1,1,7],[2,.28,15],[4,.123,17]]:[[1,1,3],[2.01,.13,5],[3.12,.16,12],[5.17,.06,15]]
  for(const [start,note,volume] of (cue?score[voice].slice(0,2):score[voice])){
    const f=2*Math.PI*440*2**((note-69)/12)
    const offset=Math.round(start*hz)
    for(let j=offset;j<wave.length&&j<offset+hz*2;j++){
      const s=(j-offset)/hz,mod=voice==='spark'?.18*(1-Math.exp(-s*22)):0
      for(const [k,amp,decay] of timbre)
        wave[j]+=volume*amp*Math.sin(f*k*s+mod)*(1-Math.exp(-s*220))*Math.exp(-decay*s)*Math.min(1,(2-s)*12)
    }
  }
  let peak=.001
  for(let j=0;j<wave.length;j++){
    if(tail==='float'&&j>=12000)wave[j]+=.37*wave[j-12000]+.1*wave[j-7324]
    wave[j]*=Math.min(1,(wave.length-1-j)/11000)
    peak=Math.max(peak,Math.abs(wave[j]))
  }
  return wave.map(x=>x*.61/peak)
}
export function wav(selection,cue=false){
  const data=compose(selection,cue),size=data.length*2
  const file=new DataView(new ArrayBuffer(size+44))
  function id(offset,name){for(let i=0;i<4;i++)file.setUint8(offset+i,name.charCodeAt(i))}
  id(0,'RIFF');id(8,'WAVE');id(12,'fmt ');id(36,'data')
  for(const [i,n] of [[4,size+36],[16,16],[24,hz],[28,hz*2],[40,size]])file.setUint32(i,n,true)
  for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]])file.setUint16(i,n,true)
  data.forEach((x,i)=>file.setInt16(44+i*2,Math.round(x*32767),true))
  return new Blob([file.buffer],{type:'audio/wav'})
}
export function deck(change){
  let ctx,current,clock,serial=0,frame,playing=false
  const stop=()=>{
    serial++
    cancelAnimationFrame(frame)
    if(current){current.onended=null;current.stop();current.disconnect();current=null}
    playing=false
    change(false,0,0)
  }
  async function play(config){
    stop()
    const instance=serial
    ctx??=new AudioContext()
    await ctx.resume()
    if(instance!==serial)return
    const data=compose(config)
    const buffer=ctx.createBuffer(1,data.length,hz)
    buffer.copyToChannel(data,0)
    current=ctx.createBufferSource()
    current.buffer=buffer
    current.connect(ctx.destination)
    current.onended=stop
    clock=ctx.currentTime
    current.start()
    playing=true
    function update(){
      const t=ctx.currentTime-clock
      const from=Math.floor(t*hz)
      let level=0
      for(let i=from;i<Math.min(data.length,from+1200);i+=5)level+=data[i]*data[i]
      change(true,t,Math.min(1,Math.sqrt(level/240)*5.4))
      frame=requestAnimationFrame(update)
    }
    update()
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  window.addEventListener('pagehide',stop)
  return {play,stop,get playing(){return playing}}
}
