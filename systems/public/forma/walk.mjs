import {pose,clamp} from './lens.mjs'
import {stands} from './gallery.mjs'
import {products} from './furniture.mjs'

const $=s=>document.querySelector(s)
const mix=(a,b,x)=>a+(b-a)*x
const angle=r=>Math.atan2(Math.sin(r),Math.cos(r))

export function walkthrough(t,finishes,select){
  const canvas=$('canvas[data-art]'),motion=$('[data-motion]'),media=matchMedia('(prefers-reduced-motion: reduce)')
  const still=$('#static-item'),keys=new Set(),pointers=new Map()
  let gpu,loading=false,failed=false,paused=media.matches,visible=false,away=false,blocked=false
  let frame=0,last=0,time=0,current=0,cam,trip,lens,gesture,ratio=canvas.clientWidth/canvas.clientHeight
  const allowed=()=>!paused&&!blocked&&!document.hidden&&!away&&visible&&!failed
  const targets=products.map((p,i)=>{
    const button=document.createElement('button')
    button.hidden=true
    button.setAttribute('aria-label',t('查看','View ')+t(p.zh,p.en))
    button.onclick=()=>{select(i);$('#next').focus({preventScroll:true})}
    $('#targets').append(button)
    return button
  })
  function markerPositions(){
    const w=canvas.clientWidth,h=canvas.clientHeight,points=[]
    const rect=canvas.getBoundingClientRect(),ticket=$('.fm-ticket').getBoundingClientRect(),bar=$('.fm-tools').getBoundingClientRect()
    for(const [i,button] of targets.entries()){
      const [x,z]=stands[i]
      const p=[[x,.56,z+.13],[x,.349,z+.25],[x+.18,.619,z+.06],[x-.519,1.066,z-.1]][i]
      const dot=k=>(p[0]-lens[0])*lens[k]+(p[1]-lens[1])*lens[k+1]+(p[2]-lens[2])*lens[k+2]
      const d=dot(4)
      const a=Math.round((1+lens[7]+dot(8)*lens[11]/d)*w*.5)
      const b=Math.round((1-lens[19]-dot(12)*lens[15]/d)*h*.5)
      const overlaps=r=>a+rect.left>r.left-24&&a+rect.left<r.right+24&&b+rect.top>r.top-24&&b+rect.top<r.bottom+24
      button.hidden=i===current||d<.2||a<25||a>w-25||b<25||b>h-25||overlaps(ticket)||overlaps(bar)||
        points.some(([ax,ay])=>Math.hypot(ax-a,ay-b)<48)
      if(!button.hidden){
        button.style.transform='translate('+a+'px,'+b+'px)'
        points.push([a,b])
      }
    }
  }
  function shot(i,opening=false){return pose(i,ratio,opening,canvas.clientHeight)}
  function animate(i,opening=false){
    current=i
    if(opening)cam=shot(i,true)
    const destination=shot(i)
    destination.yaw=cam.yaw+angle(destination.yaw-cam.yaw)
    trip={from:{...cam},to:destination,elapsed:0,duration:opening?2.55:1.06}
  }
  animate(0,true)
  function clear(){
    keys.clear();pointers.clear();gesture=null
  }
  function updateControls(){
    const manual=paused||failed
    motion.setAttribute('aria-label',failed?t('重試動畫','Retry animation'):paused?t('播放動畫','Play animation'):t('暫停動畫','Pause animation'))
    motion.querySelector('[data-play]').toggleAttribute('hidden',!manual)
    motion.querySelector('[data-pause]').toggleAttribute('hidden',manual)
    for(const s of ['#reset','#directions','#guide','#targets'])$(s).hidden=manual
    $('#still').hidden=!manual
    if(manual)clear()
  }
  function staticPreview(){
    const sku=products[current].id,tone=finishes[sku]
    still.hidden=!(failed||paused)||(!current&&tone==='poppy'&&!canvas.classList.contains('live'))
    if(!still.hidden)still.src='./'+tone+'.webp'
  }
  function fallback(){
    gpu?.dispose()
    gpu=null;failed=true;loading=false
    canvas.classList.remove('live')
    canvas.dataset.status='fallback'
    updateControls()
    staticPreview()
    cancelAnimationFrame(frame);frame=0;last=0
  }
  async function start(){
    loading=true
    try{
      const {renderer}=await import('./gpu.mjs')
      if(!allowed()){loading=false;return}
      const engine=await renderer(canvas,finishes,fallback)
      if(away||failed){engine.dispose();loading=false;return}
      gpu=engine;loading=false
      run()
    }catch{fallback()}
  }
  function run(){
    if(!allowed()){
      cancelAnimationFrame(frame);frame=0;last=0
      clear()
      canvas.dataset.status=failed?'fallback':paused||blocked?'paused':'idle'
      return
    }
    if(!gpu){if(!loading)start();return}
    if(!frame)frame=requestAnimationFrame(tick)
  }
  function free(x,z){
    if(x< -3.03||x>3.27||z< -2.26||z>4.26)return false
    if(x>1.57&&z< -1.62||Math.hypot(x+2.12,z+1.62)<.56)return false
    if(Math.hypot(x-.52,z-.64)<.585||Math.hypot(x+.52,z+.047)<.55)return false
    if(Math.hypot(x-1.83,z+1.12)<.32||Math.hypot(x-.73,z+1.32)<.29)return false
    return !(Math.abs(x+.55)<1.31&&Math.abs(z+1.33+.105*(x+.55))<.61)
  }
  function step(direction,amount){
    trip=null
    const a=cam.yaw+{w:0,s:Math.PI,d:Math.PI/2,a:-Math.PI/2}[direction]
    const x=cam.x+Math.sin(a)*amount,z=cam.z-Math.cos(a)*amount
    if(free(x,cam.z))cam.x=x
    if(free(cam.x,z))cam.z=z
  }
  function tick(now){
    frame=0
    if(!allowed()){run();return}
    const dt=last?clamp((now-last)/1000,0,.065):0
    last=now;time+=dt
    let changed=!!trip||keys.size||pointers.size||gesture||!lens
    if(trip){
      trip.elapsed+=dt
      const u=Math.min(1,trip.elapsed/trip.duration),ease=u*u*(3-2*u)
      for(const key in cam)cam[key]=mix(trip.from[key],trip.to[key],ease)
      if(u===1)trip=null
    }
    for(const key of [...keys,...pointers.values()]){
      if(key==='arrowup'||key==='arrowdown'){
        trip=null;cam.pitch=clamp(cam.pitch+(key==='arrowup'?1:-1)*dt,-1.1,1.05)
      }else step(key,dt*1.18)
    }
    try{
      const next=gpu.draw(cam,time)
      if(next){
        if(!canvas.classList.contains('live')){
          canvas.classList.add('live')
          still.hidden=true
        }
        lens=next
        if(changed)markerPositions()
        if(canvas.dataset.status!=='active')canvas.dataset.status='active'
      }
    }catch{fallback();return}
    run()
  }
  function toggle(){
    if(failed){failed=false;paused=false}
    else paused=!paused
    if(!paused){still.hidden=true;lens=null}
    updateControls();run()
  }
  motion.onclick=toggle
  $('#reset').onclick=()=>{time=0;select(0,true)}
  media.addEventListener('change',e=>{if(e.matches&&!paused&&!failed)toggle()})
  canvas.addEventListener('pointerdown',e=>{
    if(!allowed()||!lens||!e.isPrimary||e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,a:cam.yaw,p:cam.pitch,drag:false}
  })
  canvas.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
    if(!gesture.drag&&Math.hypot(dx,dy)<5)return
    trip=null;gesture.drag=true
    cam.yaw=gesture.a-dx*3.1/canvas.clientWidth
    cam.pitch=clamp(gesture.p+dy*2.2/canvas.clientHeight,-1.1,1.05)
  })
  canvas.addEventListener('pointerup',e=>{
    if(gesture?.id!==e.pointerId)return
    if(!gesture.drag&&lens){
      const r=canvas.getBoundingClientRect()
      const i=gpu.pick(lens,2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height)
      if(i>=0)select(i)
    }
    gesture=null;lens=null
  })
  canvas.addEventListener('lostpointercapture',()=>{gesture=null})
  for(const b of document.querySelectorAll('[data-step]')){
    const direction=b.dataset.step
    b.onpointerdown=e=>{
      if(!allowed())return
      b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,direction)
      step(direction,.105)
    }
    b.onlostpointercapture=e=>pointers.delete(e.pointerId)
    b.onclick=e=>{if(e.detail===0&&allowed()){step(direction,.18);lens=null}}
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||blocked||!visible||document.querySelector('dialog[open]')||
      e.composedPath().some(n=>n.matches?.('input,textarea,select,[contenteditable],gq-demo,#pieces,#list')))return
    const k=e.key.toLowerCase()
    if(k==='arrowleft'||k==='arrowright'){
      e.preventDefault()
      if(!e.repeat)select((current+(k==='arrowleft'?3:1))%4)
    }else if(allowed()&&['w','a','s','d','arrowup','arrowdown'].includes(k)){
      e.preventDefault();keys.add(k)
      if(!e.repeat&&k.length===1){step(k,.056);lens=null}
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',run)
  window.addEventListener('pagehide',e=>{
    away=true;run()
    if(!e.persisted){gpu?.dispose();gpu=null}
  })
  window.addEventListener('pageshow',()=>{away=false;run()})
  new ResizeObserver(()=>{
    const next=canvas.clientWidth/canvas.clientHeight
    if(!Number.isFinite(next)||!next)return
    if(Math.abs(ratio-next)>.001){
      ratio=next
      if(trip){cam=shot(current,trip.duration>2);animate(current,trip.duration>2)}
      else{
        const {shiftX,shiftY,tan}=shot(current)
        Object.assign(cam,{shiftX,shiftY,tan})
      }
    }
    lens=null;run()
  }).observe(canvas)
  updateControls()
  new IntersectionObserver(([e])=>{visible=e.isIntersecting&&e.intersectionRatio>0;run()},{threshold:[0,.001]}).observe(canvas)
  return {
    select(i,opening){animate(i,opening);if(paused||failed)staticPreview()},
    change(i,finish){gpu?.change(i,finish);if(paused||failed)staticPreview()},
    block(value){blocked=value;run()}
  }
}
