import {init} from './device.mjs'
const $=selector=>document.querySelector(selector)
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
export function glass(t){
  const canvas=$('canvas'),player=$('#player'),readout=$('#readout'),key=$('#listen'),control=$('[data-motion]')
  const bars=Array.from({length:9},()=>$('#spectrum').appendChild(document.createElement('i')))
  const pref=matchMedia('(prefers-reduced-motion: reduce)')
  const photo=new Image()
  const touch={x:0,y:0,dx:0,dy:0,tx:0,ty:0}
  let time=0,stamp=0,raf=0,visible=true,pause=pref.matches,gpu,loading=false,serial=0,press=0,hover=0
  let audio=false,amp=0,voice=0,start=0,cycle=true,arc=2.31,r=100,y,x,collapsed=-10
  function fitPoster(){
    const img=$('picture img')
    if(gpu||!img.naturalWidth)return
    const radii={small:93.6,square:125,cover:138,wide:81}
    const name=img.currentSrc.split('/').at(-1).split('.')[0]
    const scale=Math.max(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight)
    player.style.setProperty('--r',(radii[name]||138)*scale+'px')
  }
  $('picture img').addEventListener('load',fitPoster)
  new ResizeObserver(fitPoster).observe(canvas)
  function status(name){
    canvas.dataset.status=name
    const active=name==='active'
    control.querySelector('[data-pause]').toggleAttribute('hidden',!active)
    control.querySelector('[data-play]').toggleAttribute('hidden',active)
    control.setAttribute('aria-label',active?t('暫停動畫','Pause animation'):t('開啟動畫','Play animation'))
    control.title=control.ariaLabel
    if(name==='fallback'||name==='reduced'){
      player.removeAttribute('style');fitPoster()
      readout.style.opacity='1'
      $('#guide').textContent=t('按下試聽 · 選一款音色','Press play · Choose your sound')
    }
  }
  function fallback(){
    serial++
    cancelAnimationFrame(raf);raf=0;loading=false
    gpu?.dispose();gpu=null
    status('fallback')
    if(!navigator.gpu)control.hidden=true
  }
  function loop(now){
    raf=0
    if(!visible||document.hidden||pause||!gpu)return
    const dt=Math.min(.045,Math.max(0,(now-stamp)/1000))
    stamp=now;time+=dt
    const w=canvas.clientWidth,h=canvas.clientHeight
    const ratio=Math.min(devicePixelRatio||1,1.7,1850/Math.max(w,h))
    let phase=(time-start)%12
    const intro=cycle?1-smooth(phase/1.32)+smooth((phase-11)/1):0
    const closing=cycle?1-smooth((phase-.34)/1.18)+smooth((phase-10.2)/1.05):0
    const pinch=cycle?0:1-smooth((time-collapsed-.2)/.76)
    const open=1-Math.max(closing,pinch)
    const lean=-intro*.35
    const scale=1-intro*.18
    r=Math.min(w*(w/h<=.8||w<=720 ? .13 : .0908),h*.1453)*(1+(h<600 ? .32:.66)*intro+.29*pinch)
    arc=2.31*open
    x=w*.5;y=.51*h
    const width=Math.max(w,h*1.55)*(1+.094*intro)
    const envelope=audio?amp:.28+.15*Math.sin(time*2.35)+.07*Math.sin(time*7)
    const k=Math.min(1,dt*17)
    touch.dx+=(touch.tx-touch.dx)*k;touch.dy+=(touch.ty-touch.dy)*k
    const frame=new Float32Array([Math.round(w*ratio),Math.round(h*ratio),r*ratio,arc,x*ratio,y*ratio,
      Math.cos(lean),Math.sin(lean),scale,intro,time,envelope,
      touch.x,touch.y,touch.dx,touch.dy,
      1/(width*ratio),1.5/(width*ratio),.5-x/width,.49-y*1.5/width,press,hover,open,voice])
    try{gpu.draw(frame)}catch{fallback();return}
    player.style.cssText='--r:'+r+'px;--arc:'+arc+';--lean:'+lean+'rad;--s:'+scale
    readout.style.opacity=smooth((open-.72)/.28)
    bars.forEach((el,i)=>el.style.setProperty('--len',.12+Math.abs(Math.sin(i*.53+time*3.1)*(.25+envelope*.55))*Math.sin((i+1)*.314)))
    raf=requestAnimationFrame(loop)
  }
  function sync(){
    cancelAnimationFrame(raf);raf=0
    if(!gpu)return
    status(pause?'paused':!visible||document.hidden?'idle':'active')
    if(!pause&&visible&&!document.hidden){stamp=performance.now();raf=requestAnimationFrame(loop)}
  }
  async function load(){
    if(gpu||loading)return
    loading=true
    const ticket=++serial
    try{
      if(!navigator.gpu)throw Error('GPU')
      photo.src='felt.webp'
      await photo.decode()
      const scene=await init(canvas,photo,()=>{if(ticket===serial)fallback()})
      if(ticket!==serial||pause){scene.dispose();return}
      gpu=scene
      $('#guide').textContent=t('按下試聽　·　拖拉玻璃邊緣','Press play to listen · Pull the glass edge')
      sync()
    }catch{if(ticket===serial)fallback()}
    finally{if(ticket===serial)loading=false}
  }
  control.onclick=()=>{
    if(!gpu){pause=false;load();return}
    pause=!pause;sync()
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas)
  document.addEventListener('visibilitychange',sync)
  pref.onchange=()=>{pause=pref.matches;if(!pause&&!gpu)load();else sync()}
  key.onpointerenter=()=>hover=1
  key.onpointerleave=()=>{press=0;hover=0}
  key.onpointerdown=()=>press=1
  key.onpointerup=()=>press=0
  let grab
  player.onpointerdown=event=>{
    if(key.contains(event.target)||!gpu||pause||event.button!==0||grab)return
    player.setPointerCapture(event.pointerId)
    const box=canvas.getBoundingClientRect()
    touch.x=(event.clientX-box.left-x)/r
    touch.y=(event.clientY-box.top-y)/r
    grab={id:event.pointerId,x:event.clientX,y:event.clientY}
    cycle=false
  }
  player.onpointermove=event=>{
    if(event.pointerId!==grab?.id)return
    touch.tx=Math.tanh((event.clientX-grab.x)/r)*.68
    touch.ty=Math.tanh((event.clientY-grab.y)/r)*.81
  }
  player.onlostpointercapture=()=>{grab=null;touch.tx=touch.ty=0}
  bars.forEach((el,i)=>el.style.setProperty('--len',.24+Math.abs(Math.sin(i*1.34))*.48))
  if(pause)status('reduced');else load()
  return {
    audio(active,level){
      if(active&&!audio){cycle=false;collapsed=time-.14}
      if(!active&&audio)collapsed=time
      audio=active;amp=level
    },
    setVoice(i){voice=i}
  }
}
