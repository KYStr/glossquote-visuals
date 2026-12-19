import {films} from './programme.mjs'
import {emulsion} from './emulsion.mjs'

export async function makeProjector(canvas,onLoss) {
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  const context=canvas.getContext('webgpu')
  let disposed=false
  function dispose() {
    if(disposed)return
    disposed=true
    context?.unconfigure()
    device.destroy()
  }
  function fail(event){if(!disposed){dispose();onLoss(event?.error??event)}}
  device.lost.then(fail)
  device.addEventListener('uncapturederror',fail)
  try{
    if(!context)throw Error('No context')
    const format=navigator.gpu.getPreferredCanvasFormat()
    const module=device.createShaderModule({code:emulsion})
    const pipeline=await device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:'vertex'},
      fragment:{module,entryPoint:'fragment',targets:[{format}]}
    })
    const uniforms=device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'})
    const groups=await Promise.all(films.map(async f=>{
      const image=new Image()
      image.src=new URL('./'+f.image+'.webp',import.meta.url).href
      await image.decode()
      if(disposed)throw Error('Device lost')
      const size=[image.naturalWidth,image.naturalHeight]
      const texture=device.createTexture({size,format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
      device.queue.copyExternalImageToTexture({source:image},{texture},size)
      return device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:uniforms}},{binding:1,resource:texture.createView()},{binding:2,resource:sampler}
      ]})
    }))
    if(disposed)throw Error('Device lost')
    context.configure({device,format,alphaMode:'opaque'})
    const input=new Float32Array(8)
    return {dispose,draw(i,t,w,h,wide){
      if(disposed)return
      if(canvas.width!==w||canvas.height!==h){
        canvas.width=w
        canvas.height=h
      }
      const aspect=w/h/1.5
      const sx=wide?Math.max(1,aspect):Math.min(1,aspect)
      const sy=wide?Math.max(1,1/aspect):Math.min(1,1/aspect)
      input[0]=sx/w
      input[1]=sy/h
      input[2]=(1-sx)*(wide ? .5 : films[i].focus)
      input[3]=(1-sy)*(wide ? .5 : .45)
      input[4]=t
      input[5]=i
      device.queue.writeBuffer(uniforms,0,input)
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginRenderPass({colorAttachments:[{
        view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]
      }]})
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,groups[i])
      pass.draw(3)
      pass.end()
      device.queue.submit([encoder.finish()])
    }}
  }catch(error){dispose();throw error}
}

const $=s=>document.querySelector(s)
const digits=n=>String(n).padStart(2,'0')
export const timecode=frame=>'00:'+digits(Math.floor(frame/24))+':'+digits(frame%24)
export function projection(t,onChapter) {
  const canvas=$('canvas'),stage=$('#player'),still=$('#still'),panel=$('#panel')
  const scrub=$('#scrub'), button=$('[data-motion]'),wideButton=$('#wide')
  const state=$('#state'),elapsed=$('#time'),head=$('.head')
  const reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const tabs=[...document.querySelectorAll('[data-jump]')]
  let gpu,loading=false,failed=false,dead=false,away=false,visible=false,playing=!reduce.matches
  let slot=-1,seconds=0,displayed=-1,wide=false,raf=0,last=null,dirty=true,w=0,h=0
  const live=()=>!away&&!dead&&!document.hidden&&visible&&!panel.open
  const name=(node,text)=>{node.title=text;node.setAttribute('aria-label',text)}
  name(stage,t('影展預告','Festival trailer'))
  name(scrub,t('逐格拖曳，方向鍵移動一格','Scrub film, arrow keys step one frame'))
  name($('#prev'),t('上一章','Previous chapter'))
  name($('#nextFilm'),t('下一章','Next chapter'))
  name(wideButton,t('放大放映','Expand film'))
  $('.cells').innerHTML=films.map(f=>[.27,.48,.69,.87,.57,.35].map((x,i)=>
    `<img alt="" src="./${f.image}.webp" style="object-position:${x*100}% ${40+i*4}%;filter:brightness(${[.8,1,1.17,.94,1.13,.84][i]})">`).join('')).join('')

  function timing(){
    const frame=Math.min(719,Math.floor(seconds*24))
    if(displayed===frame)return
    displayed=frame
    const current=Math.floor(frame/240)
    if(current!==slot){
      slot=current
      const film=films[slot]
      still.src='./'+film.image+'.webp'
      still.style.setProperty('--focus',film.focus*100+'%')
      still.alt=t(...film.alt)
      $('h1').textContent=film.title[1].toUpperCase()
      $('#zh').textContent=film.title[0]
      $('#format').textContent=film.format
      $('#length').textContent=film.length+' MIN'
      $('#number').textContent=digits(slot+1)
      for(const [i,tab] of tabs.entries()){
        if(i===slot)tab.setAttribute('aria-current','true')
        else tab.removeAttribute('aria-current')
      }
      onChapter(slot)
    }
    elapsed.textContent=timecode(frame)
    head.style.left='calc('+frame/719*100+'% - '+frame/719*3+'px)'
    scrub.value=String(frame)
    scrub.setAttribute('aria-valuetext',t(...films[slot].title)+' '+timecode(frame))
  }
  function controls(){
    canvas.dataset.status=failed?'fallback':!live()?'idle':!playing?'paused':gpu?'active':'idle'
    $('[data-pause]').hidden=!playing
    $('[data-play]').hidden=playing
    button.disabled=failed
    name(button,failed?t('靜態劇照','Stills only'):playing?t('暫停','Pause'):t('播放','Play'))
    state.textContent=failed?t('靜態劇照','Stills only'):playing?t('現正放映','Now showing'):t('已暫停','Paused')
  }
  function stop(){
    cancelAnimationFrame(raf)
    raf=0
    last=null
  }
  function fallback(issue){
    if(issue)canvas.dataset.issue=String(issue.reason??issue.name??'WebGPU')
    stop()
    gpu?.dispose()
    gpu=null
    failed=true
    playing=false
    delete canvas.dataset.painted
    controls()
  }
  function step(now){
    raf=0
    if(!live()||!gpu){last=null;controls();return}
    if(playing&&last!==null)seconds=(seconds+Math.min(.09,Math.max(0,now-last)/1000))%30
    last=playing?now:null
    timing()
    try{
      gpu.draw(slot,seconds-slot*10,w,h,wide)
      if(!canvas.hasAttribute('data-painted'))canvas.dataset.painted=''
      dirty=false
    }catch(error){fallback(error);return}
    if(playing)raf=requestAnimationFrame(step)
  }
  function update(){
    controls()
    if(!live()||failed){stop();return}
    if(!playing&&!dirty){stop();return}
    if(!gpu&&playing&&!loading){
      loading=true
      makeProjector(canvas,fallback).then(result=>{
        if(dead||failed){result.dispose();return}
        gpu=result
        update()
      }).catch(fallback)
    }else if(gpu&&!raf)raf=requestAnimationFrame(step)
  }
  function resize(){
    const rect=canvas.getBoundingClientRect()
    const ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1650000/Math.max(1,rect.width*rect.height)))
    const width=Math.max(1,Math.round(rect.width*ratio)),height=Math.max(1,Math.round(rect.height*ratio))
    if(width!==w||height!==h){w=width;h=height;dirty=true}
    update()
  }
  function seek(frame,pause=false){
    stop()
    if(pause)playing=false
    seconds=frame/24
    dirty=true
    timing()
    update()
  }
  function jump(i){seek(((i+3)%3)*240)}
  function toggle(){if(failed)return;playing=!playing;stop();update()}
  function expand(){
    wide=!wide
    document.body.classList.toggle('cinema',wide)
    wideButton.setAttribute('aria-pressed',String(wide))
    name(wideButton,wide?t('縮小放映','Exit expanded view'):t('放大放映','Expand film'))
    wideButton.querySelector('use').setAttribute('href',wide?'#shrink':'#expand')
    for(const el of document.querySelectorAll('header,.programme,footer,gq-demo'))el.inert=wide
    dirty=true
    resize()
  }
  $('#prev').onclick=()=>jump(slot-1)
  $('#nextFilm').onclick=()=>jump(slot+1)
  button.onclick=toggle
  wideButton.onclick=expand
  for(const [i,tab] of tabs.entries())tab.onclick=()=>jump(i)
  scrub.onpointerdown=()=>{if(playing)toggle()}
  scrub.oninput=()=>seek(+scrub.value,true)
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||panel.open||!visible)return
    if(e.key==='Escape'&&wide){expand();return}
    if(e.target===scrub||(!stage.contains(e.target)&&e.target!==document.body))return
    if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();jump(slot+(e.key==='ArrowRight'?1:-1))}
    else if(e.key===' '&&e.target===document.body){e.preventDefault();toggle()}
  })
  panel.addEventListener('close',update)
  reduce.addEventListener('change',()=>{if(reduce.matches&&playing)toggle()})
  const watcher=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;update()})
  const sizes=new ResizeObserver(resize)
  watcher.observe(canvas)
  sizes.observe(canvas)
  document.addEventListener('visibilitychange',update)
  window.addEventListener('pageshow',()=>{away=false;update()})
  window.addEventListener('pagehide',e=>{
    away=true
    stop()
    if(!e.persisted){dead=true;watcher.disconnect();sizes.disconnect();gpu?.dispose()}
  })
  timing()
  resize()
  if(!navigator.gpu)fallback()
  return {jump,update,film:()=>slot}
}
