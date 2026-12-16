import {crystal,atomizer,mist} from './crystal.mjs'
import {blends,sizes} from './formulas.mjs'

async function upload(device,path){
  const photo=new Image()
  photo.src=new URL(path,import.meta.url).href
  await photo.decode()
  const size=[photo.naturalWidth,photo.naturalHeight]
  const texture=device.createTexture({size,format:'rgba8unorm',
    usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
  device.queue.copyExternalImageToTexture({source:photo},{texture},size)
  return texture.createView()
}

async function init(canvas,lost){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw new Error('WebGPU adapter unavailable')
  const gpu=await adapter.requestDevice()
  let disposed=false,ctx
  function error(event){if(!disposed)lost(event.error||event)}
  gpu.lost.then(error)
  gpu.addEventListener('uncapturederror',error)
  function dispose(){
    if(disposed)return
    disposed=true
    gpu.removeEventListener('uncapturederror',error)
    ctx?.unconfigure()
    gpu.destroy()
  }
  try{
    const format=navigator.gpu.getPreferredCanvasFormat()
    const module=gpu.createShaderModule({code:crystal+atomizer+mist,label:'SILLAGE / flacon'})
    const program=(vertex,fragment,blend)=>gpu.createRenderPipelineAsync({layout:'auto',
      vertex:{module,entryPoint:vertex},fragment:{module,entryPoint:fragment,targets:[{format,blend}]}})
    const over={srcFactor:'one',dstFactor:'one-minus-src-alpha'}
    const [sky,label,glass,fog]=await Promise.all([
      upload(gpu,'./dusk.webp'),upload(gpu,'./punch.png'),program('screen','display'),program('scatter','fog',{color:over,alpha:over})
    ])
    const frame=gpu.createBuffer({size:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const silk=gpu.createSampler({magFilter:'linear',minFilter:'linear'})
    function bind(p,resources){
      return gpu.createBindGroup({layout:p.getBindGroupLayout(0),entries:resources.map((resource,binding)=>({binding,resource}))})
    }
    const scene=bind(glass,[{buffer:frame},sky,label,silk])
    const plume=bind(fog,[{buffer:frame}])
    ctx=canvas.getContext('webgpu')
    ctx.configure({device:gpu,format,alphaMode:'opaque'})
    return {dispose,render(values,spray){
      if(canvas.width!==values[0]||canvas.height!==values[1]){
        canvas.width=values[0];canvas.height=values[1]
      }
      gpu.queue.writeBuffer(frame,0,values)
      const cmd=gpu.createCommandEncoder()
      const pass=cmd.beginRenderPass({colorAttachments:[{view:ctx.getCurrentTexture().createView(),
        loadOp:'clear',clearValue:[.11,.02,.01,1],storeOp:'store'}]})
      pass.setPipeline(glass);pass.setBindGroup(0,scene);pass.draw(3)
      if(spray){pass.setPipeline(fog);pass.setBindGroup(0,plume);pass.draw(6,4200)}
      pass.end()
      gpu.queue.submit([cmd.finish()])
    }}
  }catch(e){dispose();throw e}
}

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function appear(t,turn=0){
  const roll=-.18+.264*ease(t/1.38)-.055*ease((t-1.37)/1.02)+.021*Math.sin(t*1.16)+turn*.18
  const yaw=-.5+.83*ease(t/1.95)-.13*ease((t-1.9)/1.5)+.11*Math.sin(t*.76)+turn
  const wave=Math.sin(t*7.2)*Math.exp(-Math.max(0,t-.6)*1.14)
  return {roll,yaw,level:-.214+.738*ease(t/1.74)+.047*wave+.007*Math.sin(t*2.2),
    slosh:.12*wave+.012*Math.sin(3.6*t)}
}

export function light({choose,t}){
  const canvas=document.querySelector('[data-art]')
  const stage=document.querySelector('#stage')
  const button=document.querySelector('[data-motion]')
  const spray=document.querySelector('#spray')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const small=matchMedia('(max-aspect-ratio: 1/1), (max-width: 650px) and (min-height: 520px)')
  const panel=document.querySelector('dialog')
  let player,loading=false,failed=false,paused=reduced.matches,visible=false,away=false
  let frame=0,stamp=0,time=0,started=0,serial=0
  let idx=0,size=50,drag,held=false,pressed=0,burst=-20,release=.72,direction=0,angle=0,lean=0,surge=0
  let dye=[...blends[0].dye]
  const values=new Float32Array(24)
  const active=()=>visible&&!document.hidden&&!away&&!panel.open
  function state(status){
    canvas.dataset.status=status
    const play=paused||failed
    button.hidden=failed&&!navigator.gpu
    button.querySelector('[data-pause]').hidden=play
    button.querySelector('[data-play]').hidden=!play
    const text=play?t('播放瓶身動畫','Play bottle animation'):t('暫停瓶身動畫','Pause bottle animation')
    button.setAttribute('aria-label',text)
    button.title=text
    document.querySelector('#stillNote').hidden=!failed
  }
  function stop(){
    cancelAnimationFrame(frame)
    frame=0;stamp=0
  }
  function fallback(error){
    stop();serial++;failed=true;loading=false
    canvas.style.visibility='hidden'
    player?.dispose()
    player=null
    state('fallback')
    if(error&&navigator.gpu)console.warn('SILLAGE',error.message||error)
  }
  function animate(now){
    frame=0
    if(!player||paused||!active())return
    const dt=stamp?clamp((now-stamp)/1000,0,.068):0
    stamp=now;time+=dt
    const w=canvas.clientWidth,h=canvas.clientHeight
    const factor=Math.min(devicePixelRatio>=1.4?1.85:1.18,1840/Math.max(1,w),1360/Math.max(1,h))
    const W=Math.max(1,Math.round(w*factor)),H=Math.max(1,Math.round(h*factor))
    const compact=small.matches, centre=compact?.5:.695
    const radius=Math.min(H*(compact?.25:.266),W*(compact?.478:.197))
    const age=time-burst
    if(held)release=Math.max(release,age+.1)
    const down=age<release&&age>=0
    const prev=angle
    angle+=(lean-angle)*(1-Math.exp(-dt*8.6))
    surge=(surge+(angle-prev)*.37)*Math.exp(-dt*4.1)
    pressed+=((down?1:0)-pressed)*(1-Math.exp(-dt*16))
    const {roll,yaw,level,slosh}=appear(time-started,angle)
    const cy=H*.789-radius*(.887*Math.cos(roll)+.78*Math.abs(Math.sin(roll))+.018)
    dye=dye.map((c,j)=>c+(blends[idx].dye[j]-c)*(1-Math.exp(-dt*7)))
    values.set([W,H,W*centre,radius,Math.cos(roll),Math.sin(roll),Math.cos(yaw),Math.sin(yaw),
      time,level,slosh+surge,pressed,...dye,idx,cy,sizes.indexOf(size),age,direction,
      Math.min(.705/centre,W/H/1.5),centre,Math.abs(slosh)+pressed*.21,release])
    try{player.render(values,age>=0&&age<release+2.6)}catch(err){fallback(err);return}
    if(canvas.dataset.status!=='active'){
      canvas.style.visibility='visible'
      state('active')
    }
    frame=requestAnimationFrame(animate)
  }
  async function sync(){
    stop()
    if(failed)return
    state(paused?'paused':'idle')
    if(paused||!active()||loading)return
    if(!player){
      const ticket=++serial
      loading=true
      try{
        const next=await init(canvas,err=>{if(ticket===serial)fallback(err)})
        if(ticket!==serial){next.dispose();return}
        player=next
      }catch(err){if(ticket===serial)fallback(err);return}
      finally{if(ticket===serial)loading=false}
    }
    if(active()&&!paused&&!frame)frame=requestAnimationFrame(animate)
  }
  function pause(value){
    paused=value
    if(paused)finish()
    sync()
  }
  button.onclick=()=>{if(failed){failed=false;pause(false)}else pause(!paused)}
  reduced.onchange=()=>pause(reduced.matches)
  new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;sync()}).observe(canvas)
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['open']})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();sync()})
  addEventListener('pagehide',event=>{
    away=true;finish();stop()
    if(!event.persisted){serial++;player?.dispose();player=null;loading=false}
  })
  addEventListener('pageshow',()=>{away=false;sync()})
  function reveal(){
    stage.dataset.tried='true'
    const row=document.querySelector('#trail')
    row.hidden=false
    document.querySelector('#family').hidden=true
  }
  function pulse(){
    if(time-burst>.13){burst=time;release=.79}
    reveal()
  }
  function finish(){
    held=false;lean=0;drag=null
    spray.removeAttribute('data-pressed')
  }
  function begin(event){
    if(drag||event.button!==0)return
    const el=event.currentTarget
    el.setPointerCapture(event.pointerId)
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,el}
    held=true;direction=0;spray.setAttribute('data-pressed','')
    pulse()
  }
  for(const el of [spray,document.querySelector('#bottle')]){
    el.onpointerdown=begin
    el.onpointermove=event=>{
      if(event.pointerId!==drag?.id)return
      lean=clamp((event.clientX-drag.x)/canvas.clientWidth*1.36,-.53,.53)
      direction=clamp((drag.y-event.clientY)/canvas.clientHeight,-.32,.3)
    }
    el.onpointerup=event=>{
      if(event.pointerId!==drag?.id)return
      const dx=event.clientX-drag.x
      const change=drag.el.id==='bottle'&&Math.abs(dx)>Math.min(108,canvas.clientWidth*.22)
      finish()
      if(change)choose(dx<0?1:-1)
    }
    el.onlostpointercapture=event=>{if(event.pointerId===drag?.id)finish()}
    el.onclick=event=>{if(event.detail===0)pulse()}
    el.onkeydown=event=>{
      if(event.key===' '||event.key==='Enter'){
        event.preventDefault()
        if(!event.repeat){held=true;direction=0;pulse();spray.setAttribute('data-pressed','')}
      }
    }
    el.onkeyup=event=>{if(event.key===' '||event.key==='Enter')finish()}
    el.onblur=()=>{if(!drag)finish()}
  }
  addEventListener('blur',finish)
  stage.addEventListener('keydown',event=>{
    if(!event.altKey&&!event.ctrlKey&&['ArrowRight','ArrowLeft'].includes(event.key)){
      event.preventDefault();choose(event.key==='ArrowRight'?1:-1)
    }
  })
  state(paused?'paused':'idle')
  if(!navigator.gpu&&!paused)fallback()
  return (index,volume)=>{
    const changed=idx!==index
    if(changed){
      idx=index
      started=time
      document.querySelector('#trail').hidden=true
      document.querySelector('#family').hidden=false
      stage.removeAttribute('data-tried')
    }
    if((paused||failed)&&(changed||volume!==size))canvas.style.visibility='hidden'
    size=volume
  }
}
