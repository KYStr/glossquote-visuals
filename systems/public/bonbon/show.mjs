import {stage,width,height} from './stage.mjs'
import {classic,recipe} from './collection.mjs'

const $=s=>document.querySelector(s)
const at=(el,[x,y])=>{
  el.style.left=(50+100*x/width)+'%'
  el.style.top=(50+100*y/height)+'%'
}
const empty=()=>classic.map(()=>0)
export function show(t,choose){
  const canvas=$('canvas'),frame=$('#frame'),play=$('[data-motion]'),restart=$('#replay')
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let wants=!motion.matches,visible=false,away=false,failed=false,device,loading=false
  let raf=0,previous=0,time=0,stamp=0,box=classic,slot=-1,cut=true,w=1,h=1
  let lifts=empty(),flips=empty()
  const sober=stage({still:true})
  const cells=sober.centres.map((point,i)=>{
    const b=document.createElement('button'),img=document.createElement('img')
    img.alt=''
    b.type='button';b.dataset.slot=i
    b.onclick=()=>choose(i)
    at(img,point);at(b,point)
    $('#pieces').append(img)
    $('#targets').append(b)
    return {b,img}
  })
  function position(lifted){
    const points=lifted?stage({still:true,lifts:[1]}).centres:sober.centres
    // Leave the original cell available when its sweet has been lifted.
    const vacant=lifted?stage({still:true,lifts:[0,1]}).centres[0]:null
    cells.forEach(({b},i)=>at(b,lifted&&i===0?vacant:points[i]))
  }
  function update(next,active=-1,inside=true){
    box=[...next];slot=active;cut=inside
    if(active!==-1)time=Math.max(2.6,time)
    if(!wants||!device){
      frame.classList.remove('rendered')
      lifts=empty();flips=empty()
      if(slot>=0){lifts[slot]=1;flips[slot]=cut?1:0}
    }
    cells.forEach(({b,img},i)=>{
      const name=t(...recipe(box[i]).name)
      b.setAttribute('aria-label',t('第 '+(i+1)+' 格，'+name,'Piece '+(i+1)+', '+name))
      b.setAttribute('aria-pressed',String(i===slot))
      const path='./piece'+classic.indexOf(box[i])+'.webp'
      if(img.getAttribute('src')!==path)img.src=path
      img.hidden=i===slot
    })
    frame.classList.toggle('inspecting',slot>=0)
    const detail=$('#detail')
    detail.hidden=slot<0
    if(slot>=0)detail.src='./'+(cut?'filling':'shell')+classic.indexOf(box[slot])+'.webp'
    position(slot>=0)
  }
  const shouldRun=()=>visible&&!away&&!document.hidden&&wants&&!failed
  function measure(){
    const {width:x,height:y}=canvas.getBoundingClientRect()
    const scale=Math.min(1.5,Math.max(1.12,devicePixelRatio),1584/Math.max(x,y,1))
    w=Math.max(1,Math.round(x*scale));h=Math.max(1,Math.round(y*scale))
  }
  function controls(){
    const running=wants&&!failed
    play.querySelector('[data-pause]').hidden=!running
    play.querySelector('[data-play]').hidden=running
    play.title=failed?t('重試動畫','Retry animation'):running?t('暫停動畫','Pause animation'):t('播放動畫','Play animation')
    play.setAttribute('aria-label',play.title)
    $('#static').hidden=!failed
    restart.hidden=failed||!running
    canvas.dataset.status=failed?'fallback':!wants?'paused':!shouldRun()||!device?'idle':'active'
  }
  function halt(){
    cancelAnimationFrame(raf)
    previous=raf=0
  }
  function dispose(){
    halt();stamp++
    device?.dispose()
    loading=false;device=null
    frame.classList.remove('rendered')
  }
  function fallback(){
    dispose()
    failed=true
    controls()
  }
  function frameTick(ts){
    raf=0
    if(!shouldRun()||!device)return
    const dt=previous?Math.min(.06,Math.max(0,(ts-previous)/1000)):0
    previous=ts;time+=dt
    const lower=lifts.some((v,i)=>i!==slot&&v>.02)
    for(let i=0;i<6;i++){
      const up=i===slot&&!lower
      lifts[i]=Math.min(1,Math.max(0,lifts[i]+(up?2.48:-3.4)*dt))
      flips[i]=Math.min(1,Math.max(0,flips[i]+(up&&cut&&lifts[i]>.49?2.18:-3.42)*dt))
    }
    const smooth=x=>x*x*(3-2*x)
    const scene=stage({time,box,lifts:lifts.map(smooth),flips:flips.map(smooth)})
    try{
      device.draw(scene,w,h)
      if(!frame.classList.contains('rendered')){
        frame.classList.add('rendered')
        controls()
      }
    }catch{return fallback()}
    raf=requestAnimationFrame(frameTick)
  }
  async function sync(){
    controls()
    if(!shouldRun()){halt();return}
    if(loading)return
    if(!device){
      loading=true
      const id=++stamp
      try{
        const {start}=await import('./gpu.mjs')
        if(stamp!==id)return
        const fresh=await start(canvas,()=>{if(stamp===id)fallback()})
        if(stamp!==id){fresh.dispose();return}
        device=fresh
        loading=false
        measure()
      }catch{if(stamp===id)fallback();return}
    }
    if(shouldRun()&&!raf)raf=requestAnimationFrame(frameTick)
  }
  play.onclick=()=>{
    if(failed){failed=false;wants=true}
    else wants=!wants
    sync()
  }
  restart.onclick=()=>{
    if(slot>=0)choose(-1)
    time=previous=0;lifts=empty();flips=empty()
    sync()
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(frame)
  new ResizeObserver(measure).observe(canvas)
  motion.addEventListener('change',e=>{wants=!e.matches;sync()})
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pagehide',()=>{away=true;dispose();controls()})
  window.addEventListener('pageshow',()=>{away=false;sync()})
  update(classic)
  controls()
  return update
}
