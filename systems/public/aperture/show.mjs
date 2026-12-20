import {camera} from './optics.mjs'

const $=selector=>document.querySelector(selector)
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
const ease=x=>x*x*(3-2*x)
const stops=[1.4,2,2.8,4,5.6,8,11,16]
const distances=['0.25','0.3','0.4','0.5','0.7','1','1.5','2','3','5','∞']
export function show(t){
  const stage=$('#stage'),story=$('#story'),surface=$('[data-art]'),motion=$('[data-motion]'),still=$('#still')
  const chapters=[...stage.querySelectorAll('.chapter')],shadow=$('.shadow')
  const narrow=matchMedia('(max-width:830px),(max-aspect-ratio:9/10)')
  const horizontal=matchMedia('(orientation:landscape) and (min-width:480px) and (max-height:520px)')
  const reduced=matchMedia('(prefers-reduced-motion:reduce)')
  let player,failed=false,loading=false,paused=reduced.matches,visible=false,away=false,frame=0,time=0,last=0
  let scene=-1,pos=0,progress=0,silver=false,turn=0,drag,manualStop=false,manualFocus=false
  let w,h,compact,stepSize
  function configure(){
    w=stage.clientWidth;h=stage.clientHeight;compact=narrow.matches&&!horizontal.matches
    stepSize=(story.offsetHeight-h)/4
  }
  function caption(){
    const idx=Math.round(pos)
    if(scene!==idx){
      scene=idx
      stage.dataset.scene=String(idx)
      surface.dataset.chapter=String(idx+1)
      chapters.forEach((el,i)=>{el.hidden=i!==idx})
      $('#step').textContent='0'+(scene+1)
      $('#nextText').textContent=scene===4?t('選配試訂','Configure'):scene===0?t('向下探索','Explore'):t('下一段','Next')
      turn=0
    }
    const delta=Math.abs(pos-idx)
    const fade=ease(clamp(((compact?.278:.211)-delta)*9.8))
    chapters[idx].style.opacity=String(fade)
    chapters[idx].style.visibility=fade===0?'hidden':'visible'
    chapters[idx].inert=fade<.45
    stage.classList.toggle('between',fade<.96)
    $('.measure b').style.width=(20+20*pos)+'%'
    $('.letters').style.opacity=String(clamp(1-Math.abs(pos-1)*3.3)*.81)
    const night=ease(clamp(1.75-Math.abs(pos-2)*2.5))
    stage.style.backgroundColor='rgb('+(238-224*night)+' '+(235-221*night)+' '+(229-211*night)+')'
    $('#ground').style.opacity=String(1-night)
  }
  function update(){
    progress=clamp(-story.getBoundingClientRect().top/Math.max(1,stepSize),0,4)
    pos=(paused||failed)?Math.round(progress):progress
    caption()
    if(!player||failed||paused)poster()
  }
  function pose(){
    const x=compact?.474:.665
    const base=compact?Math.min(w*.355,h*.16):Math.min(w*.22,h*.316)
    const u=compact?(h<660?.49:.488):.48
    const small=h<660
    const optical=compact?Math.min(w*.409,h*(small?.19:.217)):Math.min(w*.414,h*.734)
    const side=compact?Math.min(w*.31,h*(small?.149:.166)):Math.min(w*.22,h*.30)
    const radius=compact?Math.min(w*.142,h*.068):Math.min(w*.118,h*.18)
    // Screen anchor, scale, yaw, optical axis, roll, split, pupil, flare suppression.
    const poses=[
      [x,u,base,.735,-.548,.22,0,.24,0],
      [compact?.5:.321,compact?(small?.338:.385):.50,side,1.458,-.27,-.65,0,.36,0],
      [compact?.50:.825,compact?(small?.32:.361):.53,optical,.013,0,.07,0,.17,.70],
      [compact?.478:.46,compact?.37:.538,radius,1.235,compact?-1.05:-.246,.16,1,.28,0],
      [x,compact?.345:.48,base,.80,-.399,.09,0,.31,0]
    ]
    if(horizontal.matches){
      for(const index of [0,4])poses[index].splice(0,3,.718,.487,Math.min(w*.163,h*.261))
      poses[1].splice(0,3,.265,.485,Math.min(w*.168,h*.253))
      poses[2].splice(0,3,.821,.50,Math.min(w*.335,h*.637))
      poses[3].splice(0,3,.248,.487,Math.min(w*.066,h*.135))
      poses[3][4]=-.45
    }
    const i=Math.min(3,Math.floor(pos)),q=ease(clamp((pos-i-.07)/.86))
    let [cx,cy,r,yaw,tilt,roll,split,iris,macro]=poses[i].map((v,k)=>v+(poses[i+1][k]-v)*q)
    // Keep the product between the controls while the captions are off screen.
    const bridge=Math.sin(Math.PI*q)**2
    if(compact){
      cy+=(.48-cy)*bridge
      if(i===2||i===3)r*=1-.15*bridge
    }else if(i===1||i===2){
      r*=1-.15*bridge
    }
    const wobble=Math.sin(time*.82)
    const opening=Math.sin(Math.PI*clamp(time/3.1))**2
    const hero=clamp(1-pos*2)
    const close=clamp(1-Math.abs(pos-2)*2)
    const profile=clamp(1-Math.abs(pos-1)*2)
    const focus=manualFocus?Number($('#focus').value)/100:.5+.475*Math.sin(time*.80)
    if(profile>0){
      if(!manualFocus)$('#focus').value=String(Math.round(100*focus))
      $('output[for=focus]').value=distances[Math.round(focus*10)]+' m'
    }
    if(close>0){
      const stop=manualStop?Number($('#iris').value):Math.round(3.5+3.5*Math.sin(time*.93))
      if(!manualStop)$('#iris').value=String(stop)
      $('#stop').textContent=String(stops[stop])
      $('output[for=iris]').value='F'+stops[stop]
      iris+=(.455*(1.4/stops[stop])-iris)*close
    }
    const drift=clamp(1-Math.min(pos,4-pos)*2)
    if(drift>0){
      yaw+=.122*wobble*drift-.62*opening*hero
      tilt+=.079*wobble*drift+.5*opening*hero
      roll+=.044*wobble*drift-.15*opening*hero
      iris+=.095*Math.sin(time*1.84)*drift+.076*opening*hero
    }
    return {width:w,height:h,x:w*cx,y:h*cy,radius:r*(1+.075*opening*hero),yaw:clamp(yaw+turn,scene===3?.87:-1.38,1.56),
      tilt,roll,focus:(focus-.5)*2.3*profile+.28*Math.sin(time*.7)+pos*.58,split,iris:Math.max(.038,iris),macro,finish:silver?1:0}
  }
  function shade(p){
    shadow.style.left=(p.x/w*100)+'%'
    shadow.style.top=Math.min(h*.878,p.y+p.radius*1.08)+'px'
    shadow.style.width=p.radius*2.2+'px'
    shadow.style.opacity=String(clamp(Math.abs(pos-2))*(1-p.split))
  }
  function poster(){
    const p=pose()
    const img=[silver?'silver':'onyx','profile','iris','seven',silver?'silver':'onyx'][scene]
    const src='./'+img+'.webp'
    if(still.getAttribute('src')!==src)still.src=src
    still.alt=t('稜光 35mm 鏡頭・','APERTURE 35mm · ')+[t('定焦鏡','Prime'),t('對焦環','Focus ring'),t('光圈','Iris'),t('七枚鏡片','Seven elements'),$('#finishName').textContent][scene]
    still.style.left=p.x+'px';still.style.top=p.y+'px'
    still.style.width=p.radius*[2.72,2.55,2.2,8.05,2.72][scene]+'px'
    still.style.transform='translate(-50%,-50%)'+(compact&&scene===3?' rotate(45deg)':'')
    shade(p)
  }
  function buttons(){
    $('[data-pause]').hidden=paused
    $('[data-play]').hidden=!paused
    motion.setAttribute('aria-label',paused?t('播放鏡頭動態','Play motion'):t('暫停鏡頭動態','Pause motion'))
    motion.hidden=failed
    $('#hint').textContent=failed?t('靜態展示','Still views'):paused?t('已暫停','Paused'):t('拖曳旋轉','Drag to rotate')
    for(const el of stage.querySelectorAll('.dial'))el.hidden=paused||failed
  }
  const active=()=>visible&&!document.hidden&&!away&&!$('#panel').open
  function halt(){
    cancelAnimationFrame(frame);frame=last=0
  }
  function fallback(){
    failed=true
    halt()
    player?.dispose();player=null
    surface.dataset.status='fallback';surface.style.visibility='hidden';still.hidden=false
    buttons();update()
  }
  function draw(now){
    frame=0
    if(!player||!active()||paused||failed)return
    time+=last?clamp((now-last)/1000,0,.075):0
    last=now
    const p=pose()
    try{player.draw(p)}catch{return fallback()}
    shadow.style.visibility='visible';shade(p)
    still.hidden=true;surface.style.visibility='visible'
    surface.dataset.status='active'
    frame=requestAnimationFrame(draw)
  }
  async function sync(){
    halt()
    if(failed)return
    if(paused||!active()){
      surface.dataset.status=paused?'paused':'idle'
      return
    }
    if(loading)return
    if(!player){
      loading=true
      try{
        const result=await camera(surface,fallback)
        if(failed||away){result.dispose();return}
        player=result
      }catch{fallback();return}
      finally{loading=false}
    }
    if(active()&&!paused)frame=requestAnimationFrame(draw)
  }
  function setPause(value){
    paused=value
    buttons()
    if(!paused)update()
    sync()
  }
  motion.onclick=()=>setPause(!paused)
  reduced.onchange=()=>setPause(reduced.matches)
  function jump(i){
    const options={behavior:paused||failed?'instant':'smooth'}
    if(i>4)$('#build').scrollIntoView(options)
    else scrollTo({...options,top:stepSize*clamp(i,0,4)})
  }
  $('#next').onclick=()=>jump(scene+1)
  document.addEventListener('keydown',event=>{
    if(!active()||event.altKey||event.metaKey||event.ctrlKey||event.target.matches('input,select,textarea'))return
    const dir={ArrowRight:1,ArrowLeft:-1}[event.key]
    if(dir&&scrollY<=4*stepSize+1){event.preventDefault();jump(scene+dir)}
  })
  $('#focus').oninput=()=>{manualFocus=true}
  $('#iris').oninput=()=>{manualStop=true}
  surface.addEventListener('pointerdown',e=>{
    if(!player||paused)return
    surface.setPointerCapture(e.pointerId);drag={x:e.clientX,turn}
  })
  surface.addEventListener('pointermove',e=>{
    if(drag)turn=clamp(drag.turn+(e.clientX-drag.x)*3/w,-1.7,1.7)
  })
  surface.addEventListener('lostpointercapture',()=>{drag=null})
  const viewChange=()=>{
    const old=scene
    update()
    if(paused&&old!==scene){surface.style.visibility='hidden';still.hidden=false}
  }
  addEventListener('scroll',viewChange,{passive:true})
  new ResizeObserver(()=>{configure();viewChange()}).observe(stage)
  new IntersectionObserver(entries=>{visible=entries.at(-1).intersectionRatio>=.001;sync()},{threshold:.001}).observe(stage)
  document.addEventListener('visibilitychange',sync)
  new MutationObserver(sync).observe($('#panel'),{attributes:true,attributeFilter:['open']})
  addEventListener('pagehide',e=>{
    away=true;halt()
    if(!e.persisted){player?.dispose();player=null}
  })
  addEventListener('pageshow',()=>{away=false;sync()})
  configure();buttons();update()
  if(!navigator.gpu)fallback()
  return tone=>{
    silver=tone==='silver'
    if(paused||failed){surface.style.visibility='hidden';still.hidden=false;poster()}
  }
}
