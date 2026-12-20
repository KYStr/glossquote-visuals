import {model} from './rotor.mjs'
import {shot,angularSpeed,openingAngle} from './survey.mjs'

const uniforms=`
struct Camera {
  lens: vec4f,
  pose: vec4f,
  view: vec4f
}
@group(0) @binding(0) var<uniform> camera: Camera;
`

const sea=uniforms+`
@group(0) @binding(1) var water: texture_2d<f32>;
@group(0) @binding(2) var filtering: sampler;
struct Plate {
  @builtin(position) p: vec4f,
  @location(0) uv: vec2f,
}
@vertex fn sky(@builtin(vertex_index) i:u32)->Plate{
  let p=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.))[i];
  return Plate(vec4f(p,.999,1.),p*vec2f(.5,-.5)+vec2f(.5));
}
@fragment fn surface(vtx:Plate)->@location(0) vec4f {
  let time=camera.pose.x;
  let horizon=camera.lens.y;
  let uv=vtx.uv;
  var q=(uv-vec2f(camera.pose.y,horizon))/camera.lens.zw+vec2f(.615,.59);
  let ocean=smoothstep(.59,.66,q.y);
  let boat=1.-smoothstep(.072,.097,length((q-vec2f(.616,.76))*vec2f(1.,.84)));
  let a=q.x*41.+q.y*256.;
  let ripple=sin(a+time*1.9)*sin(q.x*65.-q.y*176.+time*1.24);
  q+=vec2f(.0016*ripple,.001*sin(a*2.3-time*1.7))*ocean*(1.-boat);
  q.x+=.005*sin(time*.2)*(1.-ocean);
  let edge=clamp((q.y-.89)/.28,0.,1.);
  q.y=min(q.y,.89)+edge*.11;
  let photo=textureSample(water,filtering,q).rgb;
  var rgb=mix(photo,vec3f(.55,.93,.95),vec3f(.065,.13,.03));
  rgb=mix(rgb,vec3f(.012,.145,.19),edge*.77);
  rgb+=vec3f(ocean*max(photo.r-.13,0.)*.13*ripple*(1.-boat));
  let pier=(uv-vec2f(camera.pose.z,camera.pose.w+camera.view.x))*vec2f(camera.lens.x,1.)/camera.view.x;
  let ring=length(pier*vec2f(.93,2.9));
  rgb=mix(rgb,vec3f(.8,.99,1.),.45*smoothstep(.027,.049,ring)*(1.-smoothstep(.049,.087+.019*ripple,ring)));
  rgb*=1.-.38*(1.-smoothstep(.04,.111,length((pier-vec2f(.09,.013))*vec2f(.74,2.))));
  return vec4f(rgb,1.);
}`

const machines=uniforms+`
struct Mesh {
  @location(0) local: vec3f, @location(1) normal: vec3f,
  @location(2) material: f32, @location(3) joint: f32,
  @location(4) site: vec4f, @location(5) rotor: vec4f,
}
struct Turbine {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f, @location(1) local: vec3f,
  @location(2) paint: vec3f, @location(3) data: vec4f,
}
fn turn(v:vec3f,j:f32,r:vec4f)->vec3f{
  var u=v;
  if(j>1.5){
    let c=cos(r.y); let s=sin(r.y);
    u=vec3f(v.x*c-v.y*s,v.y*c+v.x*s,v.z);
  }
  if(j>.5){
    let c=cos(r.x); let s=sin(r.x);
    u=vec3f(c*u.x+s*u.z,u.y,c*u.z-s*u.x);
  }
  return u;
}
fn project(vtx:Mesh,mirrored:bool)->Turbine{
  let p=turn(vtx.local,vtx.joint,vtx.rotor)/131.;
  let n=turn(vtx.normal,vtx.joint,vtx.rotor);
  let w=1.-p.z*vtx.site.w;
  let base=vtx.site.y+vtx.site.z;
  let shore=camera.lens.y;
  let dx=p.x*vtx.site.z/camera.lens.x;
  let dy=(vtx.site.y-shore)-p.y*vtx.site.z;
  var screen=vec2f(vtx.site.x+dx/w,shore+dy/w);
  var depth=vtx.rotor.w-p.z*.062;
  if(mirrored){
    screen.y=base+(base-screen.y)*.71;
    screen.x+=.0021*sin(screen.y*426.+camera.pose.x*1.8);
    depth+=.036;
  }
  let colors=array<vec3f,6>(vec3f(1.,1.,1.),vec3f(.066,.153,.204),vec3f(1.04,.795,.055),
    vec3f(.46,.56,.61),vec3f(.035,.36,.43),vec3f(1.,.195,.03));
  let pos=vec4f(screen*vec2f(2.,-2.)+vec2f(-1.,1.),depth,1.)*w;
  return Turbine(pos,n,vtx.local,colors[u32(vtx.material)],vec4f(vtx.rotor.z,vtx.joint,screen.y-base,vtx.material));
}
@vertex fn turbine(vtx:Mesh)->Turbine {return project(vtx,false);}
@vertex fn reflection(vtx:Mesh)->Turbine {return project(vtx,true);}
@fragment fn enamel(vtx:Turbine)->@location(0) vec4f{
  let n=normalize(vtx.normal);
  let light=normalize(vec3f(-.46,.71,.63));
  let skyTint=vec3f(.56,.71,.8)+vec3f(.1*n.y);
  let diffuse=smoothstep(-.25,.73,dot(n,light));
  let sheen=pow(max(dot(n,normalize(light+vec3f(0.,0.,1.))),0.),26.);
  let grazing=pow(max(0.,1.-abs(n.z)),3.);
  var shade=mix(skyTint,vec3f(1.025,1.025,1.015),diffuse);
  shade+=vec3f(.19)*sheen+vec3f(.04,.067,.078)*grazing;
  if(vtx.data.y<.5) {
    shade*=.65+.35*smoothstep(3.,15.,-vtx.local.y);
    shade*=1.-.32*smoothstep(114.,118.,-vtx.local.y)*(1.-smoothstep(118.,126.,-vtx.local.y));
  }
  if(vtx.data.y>1.5 && vtx.local.z<13.){
    shade*=.73+.27*smoothstep(4.8,8.,length(vtx.local.xy));
  }
  var rgb=shade*vtx.paint;
  if(vtx.data.w>4.5){rgb.r+=.7*pow(.5+.5*sin(camera.pose.x*4.),9.);}
  rgb=mix(rgb,vec3f(.59,.817,.88),vtx.data.x);
  return vec4f(rgb,1.);
}
@fragment fn reflected(vtx:Turbine)->@location(0) vec4f{
  let a=vtx.position.y*.67+camera.pose.x*3.;
  let ripples=sin(a)*cos(a*1.87+vtx.position.x*.14);
  let opacity=(.34+.31*ripples)*(1.-smoothstep(.004,.147,max(vtx.data.z,0.)));
  return vec4f(mix(vtx.paint,vec3f(.08,.49,.62),.46),opacity);
}`

function buffer(device,data){
  const b=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.INDEX|GPUBufferUsage.COPY_DST})
  device.queue.writeBuffer(b,0,data)
  return b
}
async function ocean(device,canvas){
  const context=canvas.getContext('webgpu')
  const format=navigator.gpu.getPreferredCanvasFormat()
  const file=new Image()
  file.src=new URL('./swell.webp',import.meta.url).href
  await file.decode()
  const bitmap=await createImageBitmap(file)
  const size=[bitmap.width,bitmap.height]
  const plate=device.createTexture({size,format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
  device.queue.copyExternalImageToTexture({source:bitmap},{texture:plate},size)
  bitmap.close()
  const camera=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const sites=device.createBuffer({size:40*32,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST})
  const mesh=[false,true].map(far=>{
    const {vertices,indices}=model(far)
    return [buffer(device,vertices),buffer(device,indices),indices.length]
  })
  const backdrop=device.createShaderModule({code:sea})
  const farm=device.createShaderModule({code:machines})
  const bindings=[{binding:0,resource:{buffer:camera}}]
  const vertex=[{arrayStride:32,attributes:['float32x3','float32x3','float32','float32'].map((format,i)=>({
    format,shaderLocation:i,offset:[0,12,24,28][i]}))},
    {arrayStride:32,stepMode:'instance',attributes:[4,5].map((shaderLocation,i)=>({format:'float32x4',shaderLocation,offset:i*16}))}]
  const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}}
  async function setup(module,vs,fs,entries){
    const pipeline=await device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:vs,buffers:module===farm?vertex:[]},
      fragment:{module,entryPoint:fs,targets:[vs==='reflection'?{format,blend}:{format}]},
      multisample:{count:4},
      depthStencil:{format:'depth24plus',depthWriteEnabled:vs==='turbine',depthCompare:'less'}
    })
    return [pipeline,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries})]
  }
  const pipelines=await Promise.all([
    setup(backdrop,'sky','surface',[...bindings,{binding:1,resource:plate.createView()},
      {binding:2,resource:device.createSampler({minFilter:'linear',magFilter:'linear',addressModeU:'mirror-repeat'})}]),
    setup(farm,'reflection','reflected',bindings),setup(farm,'turbine','enamel',bindings)
  ])
  context.configure({device,format,alphaMode:'opaque'})
  let color,depth
  return (state,count)=>{
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    const dpr=Math.min(1.5,devicePixelRatio,Math.sqrt(2150000/(w*h)),device.limits.maxTextureDimension2D/Math.max(w,h))
    const width=Math.round(w*dpr),height=Math.round(h*dpr)
    if(!color||canvas.width!==width||canvas.height!==height){
      color?.destroy();depth?.destroy()
      canvas.width=width;canvas.height=height
      const spec={size:[width,height],sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT}
      color=device.createTexture({...spec,format})
      depth=device.createTexture({...spec,format:'depth24plus'})
    }
    const frame=shot(w/h,...state,count)
    device.queue.writeBuffer(camera,0,new Float32Array(frame.camera))
    device.queue.writeBuffer(sites,0,new Float32Array(frame.sites))
    const encoder=device.createCommandEncoder()
    const pass=encoder.beginRenderPass({
      colorAttachments:[{view:color.createView(),resolveTarget:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'discard',clearValue:[0,0,0,1]}],
      depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:1}
    })
    for(const [i,[pipeline,group]] of pipelines.entries()){
      pass.setPipeline(pipeline);pass.setBindGroup(0,group)
      if(!i){pass.draw(3);continue}
      for(const [k,[v,b,n]] of mesh.entries()){
        if(k&&count===1)continue
        pass.setVertexBuffer(0,v);pass.setVertexBuffer(1,sites,k*32)
        pass.setIndexBuffer(b,'uint16');pass.drawIndexed(n,k?count-1:1)
      }
    }
    pass.end()
    device.queue.submit([encoder.finish()])
  }
}

export function animate(t,read){
  const canvas=document.querySelector('[data-art]'),toggle=document.querySelector('[data-motion]')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let paused=reduced.matches,visible=false,away=false,lost=false,loading=false
  let frame=0,last=0,elapsed=0,position=openingAngle,speed=read().wind,device,draw
  function status(){
    const label=lost?t('重試動畫','Retry animation'):paused?t('播放動畫','Play animation'):t('暫停動畫','Pause animation')
    toggle.setAttribute('aria-label',label)
    toggle.title=label
    toggle.querySelector('[data-pause]').toggleAttribute('hidden',paused||lost)
    toggle.querySelector('[data-play]').toggleAttribute('hidden',!paused&&!lost)
    canvas.dataset.status=lost?'fallback':paused?'paused':frame?'active':'idle'
    document.querySelector('#static').hidden=!lost
  }
  function stop(){
    cancelAnimationFrame(frame)
    frame=0;last=0
  }
  function release(){
    const old=device
    draw=device=null
    canvas.classList.remove('painted')
    old?.destroy()
  }
  function fail(){
    stop();release()
    lost=true;status()
  }
  const active=()=>visible&&!document.hidden&&!paused&&!lost&&!away
  function tick(now){
    frame=0
    if(!active()){last=0;status();return}
    const dt=last?Math.min(.065,(now-last)/1000):0
    last=now
    const {wind,count}=read()
    speed+=(wind-speed)*(1-Math.exp(-dt*2.7))
    elapsed+=dt
    position-=angularSpeed(speed)*dt
    try{
      draw([elapsed,position,speed],count)
      if(!canvas.classList.contains('painted'))canvas.classList.add('painted')
      frame=requestAnimationFrame(tick)
    }catch{fail()}
  }
  async function start(){
    loading=true
    try{
      const adapter=await navigator.gpu?.requestAdapter()
      if(!adapter)throw Error()
      if(away||paused||!visible||document.hidden)return
      const current=device=await adapter.requestDevice()
      if(away){release();return}
      const fallback=()=>{if(device===current)fail()}
      current.lost.then(fallback,fallback)
      current.addEventListener('uncapturederror',fallback)
      const paint=await ocean(current,canvas)
      if(current===device)draw=paint
    }catch{if(!away)fail()}
    finally{loading=false;sync()}
  }
  function sync(){
    if(!active())stop()
    else if(draw&&!frame)frame=requestAnimationFrame(tick)
    else if(!draw&&!loading)start()
    status()
  }
  toggle.onclick=()=>{paused=lost?false:!paused;lost=false;sync()}
  reduced.addEventListener('change',()=>{paused=reduced.matches;sync()})
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pagehide',event=>{away=true;sync();if(!event.persisted)release()})
  window.addEventListener('pageshow',()=>{away=false;sync()})
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting&&entry.intersectionRatio>0;sync()})
  observer.observe(canvas)
  status()
}
