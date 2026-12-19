import {camera,project,smooth,clamp} from './survey.mjs'

const $=s=>document.querySelector(s)
const label=(el,text)=>{el.setAttribute('aria-label',text);el.title=text}
export function explore(t){
  const stage=$('#stage'),canvas=$('[data-art]'),poster=$('#still'),map=$('#map')
  const orbit=$('#orbit'),motion=$('[data-motion]'),light=$('#light')
  const pins=[...document.querySelectorAll('.pin')]
  const reduce=matchMedia('(prefers-reduced-motion:reduce)')
  const frameControls=[$('#in'),$('#out'),$('#home'),light]
  const intro=$('.intro')
  let w=stage.clientWidth,h=stage.clientHeight,copyTop=intro.offsetTop,copyRight=intro.offsetLeft+intro.offsetWidth
  let visible=false,away=false,failed=false,pending=false,gpu=null,paused=reduce.matches
  let raf=0,last=0,time=0,flight=0,angle=0,zoom=1,dusk=0,night=false,shown=false
  let yaw=0,magnification=1
  const playing=()=>visible&&!away&&!document.hidden&&!$('#panel').open&&!paused&&!failed
  label(orbit,t('拖曳或按左右鍵旋轉，按加減鍵縮放，Home 重新飛行','Drag or use left and right to orbit, + and − to zoom, Home to replay'))
  label($('#in'),t('放大地圖','Zoom in'))
  label($('#out'),t('縮小地圖','Zoom out'))
  label($('#home'),t('重設視角並重播','Reset and replay'))
  const setLight=()=>{
    const value=night?t('傍晚','Dusk'):t('清晨','Dawn')
    $('#light span').textContent=value
    $('#light use').setAttribute('href',night?'#evening':'#morning')
    label(light,value+t('，切換至',' · Switch to ')+(night?t('清晨','dawn'):t('傍晚','dusk')))
    light.setAttribute('aria-pressed',String(night))
  }
  function tools(){
    map.dataset.mode=paused||failed?'still':'live'
    orbit.tabIndex=paused||failed?-1:0
    $('[data-pause]').hidden=paused
    $('[data-play]').hidden=!paused
    label(motion,paused?t('播放山脊飛行','Play mountain flight'):t('暫停飛行','Pause flight'))
    motion.hidden=failed
    for(const e of frameControls)e.hidden=failed||paused
    $('#hint').textContent=failed?t('靜態地圖・點選營地','Still map · Pick a camp'):
      paused?t('已暫停・點選營地','Paused · Pick a camp'):
      t('拖曳旋轉・點選營地','Drag to orbit · Choose a camp')
    setLight()
  }
  function place(coords){
    for(let i=0;i<3;i++){
      const [x,y]=coords[i],pin=pins[i]
      pin.style.transform='translate3d('+(x*w-22).toFixed(2)+'px,'+(y*h-22).toFixed(2)+'px,0)'
      const room=w>1120?196:116
      let right=i!==0||w/h>=1.08&&(x*w<copyRight+room||w<=900)
      if(x*w<room)right=true
      if((1-x)*w<room)right=false
      // Never put a label under the light switch in portrait.
      if(w/h<1.08&&y*h<150&&x>.44)right=false
      const side=right?'right':'left'
      if(pin.dataset.side!==side)pin.dataset.side=side
      if(!pin.classList.contains('ready'))pin.classList.add('ready')
    }
  }
  function still(){
    // Apply the same object-fit: cover crop to anchors in the offline projection.
    const slim=matchMedia('(max-aspect-ratio:3/5)').matches
    const small=matchMedia('(max-aspect-ratio:1079/1000)').matches
    const aspect=slim?780/1688:small?850/1070:1.55
    const points=slim?[[.315596,.506190],[.720897,.316087],[.496030,.179943]]:
      small?[[.353581,.545732],[.655835,.302008],[.488141,.127465]]:
      [[.556270,.728812],[.737038,.447800],[.636806,.246962]]
    const fit=Math.max(w/aspect,h)
    const offsetX=small||w<640?.48:.62,offsetY=matchMedia('(max-width:639px) and (max-height:710px)').matches?.36:small||w<640?.22:.26
    place(points.map(([x,y])=>[offsetX+(x-offsetX)*fit*aspect/w,offsetY+(y-offsetY)*fit/h]))
  }
  function stop(){
    if(raf)cancelAnimationFrame(raf)
    last=raf=0
  }
  function fallback(){
    failed=true
    stop()
    shown=false
    canvas.dataset.status='fallback'
    canvas.style.visibility='hidden'
    poster.hidden=false
    gpu?.dispose()
    gpu=null
    tools()
    still()
  }
  function draw(now){
    raf=0
    if(!gpu||!playing())return
    const dt=last?clamp((now-last)/1000,0,.06):0
    last=now
    time+=dt
    flight=Math.min(1,flight+dt/2.65)
    const factor=1-Math.exp(-dt*14)
    yaw+=(angle-yaw)*factor
    magnification+=(zoom-magnification)*factor
    dusk+=(Number(night)-dusk)*(1-Math.exp(-dt*4))
    const frame=camera(w/h,time,yaw,magnification,smooth(flight),dusk,h)
    if(w/h<1.08){
      // Fit the actual projected summits between the header and the live text.
      // Move the whole camera so neither the trail nor its labels slide off the rock.
      const rough=gpu.pins.map(p=>project(p,frame))
      const top=Math.min(...rough.map(q=>q[1])),bottom=Math.max(...rough.map(q=>q[1]))
      const y0=(w<=370?79:87)/h,y1=(copyTop-36)/h
      const factor=clamp((y1-y0)/(bottom-top),.6,1)
      frame[6]*=factor
      frame[5]=clamp(frame[5],y0-(top-frame[5])*factor,y1-(bottom-frame[5])*factor)
      const left=Math.min(...rough.map(q=>q[0])),right=Math.max(...rough.map(q=>q[0]))
      frame[4]=clamp(frame[4],28/w-(left-frame[4])*factor,1-28/w-(right-frame[4])*factor)
    }else{
      const [x]=project(gpu.pins[0],frame)
      frame[4]+=Math.max(0,(copyRight+34)/w-x)
    }
    const coords=gpu.pins.map(p=>project(p,frame))
    try{gpu.draw(frame,w,h)}catch{return fallback()}
    place(coords)
    if(!shown){
      shown=true
      canvas.style.visibility='visible'
      poster.hidden=true
    }
    if(canvas.dataset.status!=='active')canvas.dataset.status='active'
    raf=requestAnimationFrame(draw)
  }
  async function sync(){
    if(failed)return
    if(!playing()){
      stop()
      canvas.dataset.status=paused?'paused':'idle'
      return
    }
    if(pending||raf)return
    if(!gpu){
      pending=true
      try{
        const {landscape}=await import('./gpu.mjs')
        if(!playing())return
        const result=await landscape(canvas,fallback)
        if(failed||away){result.dispose();return}
        gpu=result
      }catch{return fallback()}
      finally{pending=false}
    }
    if(playing())raf=requestAnimationFrame(draw)
  }
  function pause(value){
    paused=value
    tools()
    sync()
  }
  motion.onclick=()=>pause(!paused)
  reduce.onchange=()=>pause(reduce.matches)
  light.onclick=()=>{night=!night;setLight()}
  function rotate(value){
    const limit=w/h<1.08?Math.min(.43,.73*w/h):.59
    angle=clamp(value,-limit,limit)
  }
  function scale(value){
    const max=w/h<1.08?1.12:1.18
    zoom=clamp(value,.8,max)
    $('#in').disabled=zoom>=max
    $('#out').disabled=zoom<=.8
  }
  function reset(){
    rotate(0);scale(1);time=flight=yaw=dusk=0;magnification=1;night=false;setLight()
  }
  $('#home').onclick=reset
  $('#in').onclick=()=>scale(zoom+.1)
  $('#out').onclick=()=>scale(zoom-.1)
  const pointers=new Map()
  const span=()=>{
    const [a,b]=[...pointers.values()]
    return Math.max(2,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))
  }
  let baseline=0,baseZoom=1
  orbit.onpointerdown=e=>{
    if(!playing()||e.button!==0)return
    orbit.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,e)
    if(pointers.size===2){baseline=span();baseZoom=zoom}
  }
  orbit.onpointermove=e=>{
    const before=pointers.get(e.pointerId)
    if(!playing()||!before)return
    pointers.set(e.pointerId,e)
    if(pointers.size===2)scale(baseZoom*span()/baseline)
    else rotate(angle+(e.clientX-before.clientX)*2.5/w)
  }
  orbit.onlostpointercapture=orbit.onpointercancel=orbit.onpointerup=e=>pointers.delete(e.pointerId)
  orbit.onkeydown=e=>{
    if(!playing()||e.metaKey||e.altKey||e.ctrlKey)return
    switch(e.key){
      case 'ArrowLeft':rotate(angle-.15);break
      case 'ArrowRight':rotate(angle+.15);break
      case '+':case '=':scale(zoom+.1);break
      case '-':scale(zoom-.1);break
      case 'Home':reset();break
      default:return
    }
    e.preventDefault()
  }
  const size=new ResizeObserver(()=>{
    w=stage.clientWidth;h=stage.clientHeight;copyTop=intro.offsetTop;copyRight=intro.offsetLeft+intro.offsetWidth
    rotate(angle);scale(zoom)
    if(!shown)still()
  })
  size.observe(stage)
  size.observe(intro)
  $('#still img').addEventListener('load',()=>{if(!shown)still()})
  new IntersectionObserver(items=>{
    visible=items.at(-1).intersectionRatio>=.001
    sync()
  },{threshold:.001}).observe(stage)
  document.addEventListener('visibilitychange',sync)
  new MutationObserver(sync).observe($('#panel'),{attributes:true,attributeFilter:['open']})
  addEventListener('pagehide',e=>{
    away=true
    stop()
    if(!e.persisted){gpu?.dispose();gpu=null}
  })
  addEventListener('pageshow',()=>{away=false;sync()})
  tools();still()
  if(!navigator.gpu)fallback()
  else sync()
}
