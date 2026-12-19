import {program, anatomy} from './medusa.mjs';
import {water} from './water.mjs';

const canvas=document.querySelector('[data-art="pelagic"]');
const toggle=document.querySelector('[data-motion]');
const stage=canvas.parentElement;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const en=document.documentElement.lang==='en';
const abort=new AbortController();
const {signal}=abort;
let device,context,renderer,requested=false;
let paused=reduce.matches,visible=false,away=false;
let raf=0,previous=0,time=0;
const target=[0,0],follow=new Float32Array(6);
const drawAllowed=()=>visible&&!document.hidden&&!away&&!signal.aborted;
function stop(){
  cancelAnimationFrame(raf);
  raf=previous=0;
}
function fallback(){
  if(signal.aborted)return;
  stop();
  abort.abort();
  canvas.dataset.status='fallback';
  canvas.hidden=toggle.hidden=true;
  stage.querySelector('[data-hint]').hidden=true;
  context?.unconfigure();
  device?.destroy();
}
function update(){
  if(signal.aborted)return;
  stop();
  toggle.querySelector('[data-pause]').hidden=paused;
  toggle.querySelector('[data-play]').hidden=!paused;
  toggle.setAttribute('aria-label',paused?(en?'Play animation':'播放動畫'):(en?'Pause animation':'暫停動畫'));
  toggle.hidden=false;
  stage.querySelector('[data-hint]').hidden=paused;
  const allowed=drawAllowed();
  canvas.dataset.status=paused?'paused':allowed?(renderer?'active':'loading'):'idle';
  if(!paused&&allowed){
    if(!requested){requested=true;init().catch(fallback);}
    if(renderer)raf=requestAnimationFrame(frame);
  }
}
function frame(now){
  raf=0;
  if(paused||!drawAllowed())return;
  try {
    const dt=previous?Math.min(.064,(now-previous)*.001):0;
    previous=now;
    time+=dt;
    for(let i=0;i<6;i++){
      follow[i]+=((i<2?target[i]:follow[i-2])-follow[i])*(1-Math.exp(-dt*(i<2?3.9:2.6)));
    }
    renderer(time,follow);
    canvas.dataset.ready='true';
    raf=requestAnimationFrame(frame);
  } catch {fallback();}
}
function guide(e){
  if(paused||e.target.closest('a,button'))return;
  const rect=canvas.getBoundingClientRect();
  const portrait=rect.width<=700;
  const x=(e.clientX-rect.left)/rect.width;
  const y=(e.clientY-rect.top)/rect.height;
  target[0]=Math.max(-.73,Math.min(.56,(x-(portrait?.58:.7))*2.11));
  target[1]=Math.max(-.24,Math.min(.48,(y-(portrait?.31:.44))*1.38));
}
function release(){target.fill(0);}
stage.addEventListener('pointermove',guide,{signal});
stage.addEventListener('pointerdown',guide,{signal});
stage.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')release();},{signal});
canvas.addEventListener('keydown',e=>{
  if(paused)return;
  const dirs={ArrowRight:[.5,0],ArrowLeft:[-.69,0],ArrowUp:[0,-.24],ArrowDown:[0,.43],Home:[0,0]};
  if(!Object.hasOwn(dirs,e.key))return;
  e.preventDefault();
  [target[0],target[1]]=dirs[e.key];
},{signal});
canvas.addEventListener('blur',release,{signal});
toggle.addEventListener('click',()=>{paused=!paused;update();},{signal});
reduce.addEventListener('change',()=>{paused=reduce.matches;update();},{signal});
document.addEventListener('visibilitychange',update,{signal});
window.addEventListener('pagehide',e=>{away=true;e.persisted?update():fallback();},{signal});
window.addEventListener('pageshow',()=>{away=false;update();},{signal});
const observer=new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting&&entry.intersectionRatio>0;
  update();
},{threshold:[0,.001]});
signal.addEventListener('abort',()=>observer.disconnect());
observer.observe(canvas);
update();

// Periodic multi-scale texture used for the jelly's granular mesoglea and sea haze.
function textureData(){
  let seed=18931;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const samples=Float32Array.from({length:65536},random);
  function value(x,y,n){
    const i=Math.floor(x),j=Math.floor(y),m=n-1;
    const dx=x-i,dy=y-j;
    const row=k=>samples[(k&m)*256+(i&m)]*(1-dx)+samples[(k&m)*256+((i+1)&m)]*dx;
    return row(j)*(1-dy)+row(j+1)*dy;
  }
  const data=new Uint8Array(256*256*4);
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){
    const o=(j*256+i)*4;
    data[o]=255*random();
    data[o+1]=255*(.42*value(i/32,j/32,8)+.26*value(i/16,j/16,16)+.15*value(i/8,j/8,32)+.11*value(i/4,j/4,64)+.06*random());
    data[o+2]=255*random();
    data[o+3]=255*random();
  }
  return data;
}
async function init(){
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter||signal.aborted)return fallback();
  const gpu=await adapter.requestDevice();
  if(signal.aborted){gpu.destroy();return;}
  device=gpu;
  gpu.lost.then(fallback);
  gpu.addEventListener('uncapturederror',fallback,{signal});
  const format=navigator.gpu.getPreferredCanvasFormat();
  const hdr='rgba16float';
  const blend={operation:'add',srcFactor:'one',dstFactor:'one-minus-src-alpha'};
  const mesh=gpu.createShaderModule({code:program});
  const sea=gpu.createShaderModule({code:water});
  const [swim,across,down,ocean]=await Promise.all([
    gpu.createRenderPipelineAsync({
      layout:'auto',multisample:{count:4},vertex:{module:mesh,entryPoint:'swim',buffers:[{arrayStride:16,attributes:[{format:'float32x4',offset:0,shaderLocation:0}]}]},
      fragment:{module:mesh,entryPoint:'tissue',targets:[{format:hdr,blend:{color:blend,alpha:blend}}]}
    }),
    ...['across','down','ocean'].map(entryPoint=>gpu.createRenderPipelineAsync({
      layout:'auto',vertex:{module:sea,entryPoint:'field'},
      fragment:{module:sea,entryPoint,targets:[{format:entryPoint==='ocean'?format:hdr}]}
    }))
  ]);
  if(signal.aborted)return;
  context=canvas.getContext('webgpu');
  if(!context)return fallback();
  context.configure({device:gpu,format,alphaMode:'opaque'});
  function upload(view,usage){
    const out=gpu.createBuffer({size:view.byteLength,usage:usage|GPUBufferUsage.COPY_DST});
    gpu.queue.writeBuffer(out,0,view);
    return out;
  }
  const params=new Float32Array(12);
  const uniform=upload(params,GPUBufferUsage.UNIFORM);
  const [animal,school]=[true,false].map(detail=>{
    const {vertices,indices}=anatomy(detail);
    return {v:upload(vertices,GPUBufferUsage.VERTEX),i:upload(indices,GPUBufferUsage.INDEX),n:indices.length};
  });
  const noise=gpu.createTexture({size:[256,256],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST});
  gpu.queue.writeTexture({texture:noise},textureData(),{bytesPerRow:1024},[256,256]);
  const repeat=gpu.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear'});
  const smooth=gpu.createSampler({minFilter:'linear',magFilter:'linear'});
  const shared=[{buffer:uniform},noise.createView(),repeat];
  function bindings(pipeline,values){
    const entries=values.flatMap((resource,binding)=>resource?[{binding,resource}]:[]);
    return gpu.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
  }
  const creature=bindings(swim,shared);
  let textures=[],surface,haze,scatter,post,samples;
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const scale=Math.min(devicePixelRatio,1.5,Math.sqrt(1730000/(w*h)),gpu.limits.maxTextureDimension2D/Math.max(w,h));
    const x=Math.max(1,Math.round(w*scale)),y=Math.max(1,Math.round(h*scale));
    if(surface&&x===canvas.width&&y===canvas.height)return;
    canvas.width=x;canvas.height=y;
    for(const tex of textures)tex.destroy();
    textures=[1,4,4,1].map((s,i)=>gpu.createTexture({sampleCount:i===3?4:1,size:[Math.ceil(x/s),Math.ceil(y/s)],format:hdr,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}));
    [surface,haze,scatter,samples]=textures.map(t=>t.createView());
    post=[
      [across,bindings(across,[,,,surface,,smooth]),haze],
      [down,bindings(down,[,,,haze,,smooth]),scatter],
      [ocean,bindings(ocean,[...shared,surface,scatter,smooth])]
    ];
  }
  renderer=(t,p)=>{
    resize();
    params.set([canvas.width,canvas.height,t,Number(canvas.clientWidth<=700),...p,p[0]*.41,devicePixelRatio]);
    gpu.queue.writeBuffer(uniform,0,params);
    const encoder=gpu.createCommandEncoder();
    const start=view=>encoder.beginRenderPass({colorAttachments:[{view,loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]});
    const pass=encoder.beginRenderPass({colorAttachments:[{view:samples,resolveTarget:surface,loadOp:'clear',clearValue:[0,0,0,0],storeOp:'discard'}]});
    pass.setPipeline(swim);
    pass.setBindGroup(0,creature);
    for(const model of [school,animal]){
      pass.setVertexBuffer(0,model.v);
      pass.setIndexBuffer(model.i,'uint32');
      pass.drawIndexed(model.n,model===school?4:1,0,0,model===school?1:0);
    }
    pass.end();
    for(const [pipeline,inputs,view] of post){
      const output=start(view||context.getCurrentTexture().createView());
      output.setPipeline(pipeline);
      output.setBindGroup(0,inputs);
      output.draw(3);
      output.end();
    }
    gpu.queue.submit([encoder.finish()]);
  };
  update();
}
