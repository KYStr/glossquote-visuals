import {parts,pose,defaults,pick,width,height,clamp,factory} from './model.mjs'
import {sample,voices} from './kit.mjs'
import {init} from './gpu.mjs'

export function stage({getKit,hit,turn,t},initialize=init){
  const canvas=document.querySelector('canvas'),poster=document.querySelector('#photo')
  const control=document.querySelector('[data-motion]'),replay=document.querySelector('#replay')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let paused=reduced.matches,shown=false,loading=false,dead=false,gpu,ticket=0,frame=0,last=0,time=0,start=0
  let hover=-1,drag,step=-1,beat=-10,manual=-10,previewId=0,playing=false
  let u=pose(),posterVersion=0,url,dirty=false,seen=false,initial=true
  const travel=[0,0,0,1],struck=new Float32Array(19).fill(-20)
  const demo=sample()
  const visible=()=>shown&&!document.hidden&&!dead
  const moving=()=>visible()&&!paused
  function status(name){
    canvas.dataset.status=name
    const playing=name==='active'
    control.querySelector('[data-play]').toggleAttribute('hidden',playing)
    control.querySelector('[data-pause]').toggleAttribute('hidden',!playing)
    control.ariaLabel=control.title=playing?t('暫停動畫','Pause animation'):t('播放動畫','Play animation')
    control.hidden=name==='fallback'&&!navigator.gpu
    replay.hidden=name==='fallback'&&!navigator.gpu
  }
  function configuration(){
    const kit=getKit()
    return {kit,bpm:kit.song.bpm,knobs:kit.dial?kit.song.knobs:defaults,count:kit.song.steps}
  }
  async function still(){
    if(seen||!visible()||!dirty)return
    const version=++posterVersion
    dirty=false
    const target=pose({...configuration(),step:3,travel:parts.map(id=>getKit()[id]?0:1)})
    try{
      const proof=await import('./still.mjs')
      if(version!==posterVersion||seen||dead)return
      if(!visible()){dirty=true;return}
      const image=proof.still(target)
      if(url)URL.revokeObjectURL(url)
      poster.src=url=image
      u=target
    }catch{dirty=true}
  }
  function cancel(){
    cancelAnimationFrame(frame)
    frame=0
  }
  function fallback(){
    ticket++;cancel();loading=false
    gpu?.dispose();gpu=null;seen=false
    canvas.classList.remove('drawn')
    status('fallback')
    // Loss can occur while the three inserts are still travelling.
    // Restore hit testing to the assembled poster until a new still is ready.
    u=pose({step:3})
    if(url||dirty){dirty=true;still()}
  }
  function draw(now){
    frame=0
    if(!gpu||!moving())return
    const dt=Math.min(.056,Math.max(0,(now-last)/1000))
    time+=dt;last=now
    const {kit,bpm,knobs,count}=configuration()
    const progress=time-start
    parts.forEach((id,i)=>{travel[i]=clamp(travel[i]+(kit[id]?-1:1)*dt*1.72)})
    const duration=15/bpm
    const tick=Math.floor((time+duration*.4)/duration)
    const live=playing&&step>=0
    const current=live?step:tick%count
    const pulse=time-(live?beat:tick*duration-duration*.4)
    const press=Array.from(struck,v=>clamp(1-(time-v)*5.5))
    const auto=progress>1.45&&!live&&time-manual>.7
    if(auto){
      const group=voices(kit,current)
      const ids=group.length?group:voices({...factory,song:demo},tick%16)
      for(const i of ids)press[i]=Math.max(press[i],Math.pow(Math.max(0,Math.sin(Math.PI*pulse/duration)),.65))
    }
    if(time-manual<.26)press[previewId]=Math.max(press[previewId],clamp(1-(time-manual)*4))
    u=pose({kit,time,intro:progress,bpm,count,knobs,step:current,press,travel,hover,playing})
    try{gpu.draw(u)}catch{fallback();return}
    if(!seen){seen=true;posterVersion++;canvas.classList.add('drawn');status('active')}
    frame=requestAnimationFrame(draw)
  }
  function sync(){
    cancel()
    if(dead)return
    if(!moving()){
      if(loading){ticket++;loading=false}
      if(canvas.dataset.status!=='fallback')status(paused?'paused':'idle')
      if(!seen)still()
      return
    }
    if(!gpu){
      if(canvas.dataset.status==='fallback'){still();return}
      if(!loading)load()
      return
    }
    last=performance.now()
    if(seen)status('active')
    frame=requestAnimationFrame(draw)
  }
  async function load(){
    loading=true
    const token=++ticket
    try{
      const next=await initialize(canvas,()=>{if(token===ticket)fallback()},()=>token===ticket&&moving())
      if(token!==ticket||!moving()){next.dispose();return}
      gpu=next;loading=false;sync()
    }catch{if(token===ticket)fallback()}
  }
  function update(){
    if(initial){initial=false;return}
    dirty=true
    if(seen&&paused){
      // Keep an undisturbed paused frame frozen. An explicit kit change
      // replaces it with a static proof without submitting a GPU frame.
      seen=false;canvas.classList.remove('drawn')
    }
    if(!seen&&!loading)still()
  }
  control.onclick=()=>{
    if(!gpu){paused=loading;status(paused?'paused':'idle')}
    else paused=!paused
    sync()
  }
  replay.onclick=()=>{
    start=time;paused=false
    if(!gpu)status('idle')
    sync()
  }
  function at(event){
    const box=canvas.getBoundingClientRect()
    return pick((event.clientX-box.left)*width/box.width,(event.clientY-box.top)*height/box.height,u)
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag)return
    const id=at(e)
    if(id<0)return
    if(id>=19&&id<23&&getKit().dial){
      const k=id-19
      drag={pointer:e.pointerId,id:k,y:e.clientY,x:e.clientX,start:getKit().song.knobs[k],moved:false}
      canvas.setPointerCapture(e.pointerId)
    }else hit(id)
  }
  canvas.onpointermove=e=>{
    if(drag?.pointer===e.pointerId){
      const offset=(drag.y-e.clientY)+(e.clientX-drag.x)
      if(Math.abs(offset)>2)drag.moved=true
      if(drag.moved)turn(drag.id,clamp(drag.start+offset/115),false)
      return
    }
    hover=at(e)
    canvas.style.cursor=hover<0?'default':hover>=19&&hover<23?'ns-resize':'pointer'
  }
  canvas.onpointerup=e=>{
    if(drag?.pointer===e.pointerId){
      const {id,moved,start}=drag
      turn(id,moved?getKit().song.knobs[id]:start>=.96?0:clamp(start+.12),true)
      drag=null
    }
  }
  canvas.onlostpointercapture=()=>drag=null
  canvas.onpointerleave=()=>hover=-1
  canvas.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    const i='awsedftgyhujk123456'.indexOf(e.key.toLowerCase())
    if(i>=0||e.key===' '||e.key==='Enter'){
      e.preventDefault()
      if(!e.repeat)hit(i<0?(playing?24:23):i)
    }
  }
  const observer=new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;sync()})
  observer.observe(canvas)
  document.addEventListener('visibilitychange',sync)
  reduced.onchange=()=>{paused=reduced.matches;sync()}
  window.addEventListener('pagehide',e=>{
    shown=false;sync()
    if(!e.persisted){
      dead=true;ticket++;gpu?.dispose();observer.disconnect()
      if(url)URL.revokeObjectURL(url)
    }
  })
  window.addEventListener('pageshow',e=>{
    if(e.persisted){observer.disconnect();observer.observe(canvas)}
  })
  status(paused?'paused':'idle')
  return {
    update,
    tap(i){if(i>=0&&i<19){manual=time;previewId=i}},
    beat(i,notes){
      step=i;beat=time;playing=step>=0
      for(const id of notes)struck[id]=time
    }
  }
}
