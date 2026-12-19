import {keys,buildMesh,legends} from './parts.mjs';
import {shader} from './light.mjs';

const colors={
  porcelain:[[.914,.899,.863,0],[.335,.343,.345,1],[1,.217,.035,1]],
  carbon:[[.225,.229,.245,1],[.116,.12,.13,1],[1,.217,.035,1]],
  mist:[[.72,.793,.83,0],[.233,.303,.39,1],[.951,.925,.838,0]]
};
const shells={graphite:[.255,.267,.277,1],silver:[.675,.677,.657,0],flare:[.865,.171,.037,1]};
const stems={linear:[1,.181,.024,1],tactile:[.985,.59,.12,1],silent:[.38,.69,.91,1]};

export function palette({caps='porcelain',shell='graphite',stem='linear'}={}) {
  return [...colors[caps],shells[shell],[.485,.48,.462,0],stems[stem],[.092,.09,.089,1],
    [.91,.63,.28,0],[.625,.622,.594,0],[1,.28,.01,1],[.837,.932,.972,0]].flat();
}

export function frame(camera) {
  const {width,height,yaw,pitch,lift,pad=1,detail=false}=camera;
  const ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const perspective=.018;
  function project(x,y,z) {
    const along=sa*x+ca*y;
    const w=1-(along*sp+(z-.82)*cp)*perspective;
    return [(ca*x-sa*y)/w,(along*cp-sp*(z-.82))/w];
  }
  const bounds=[];
  for(const a of [-1,1])for(const b of [-1,1]){
    bounds.push(project(a*8.27,b*2.79,.03),project(a*8,b*2.5,1.52+lift*2.65));
  }
  const X=bounds.map(v=>v[0]),Y=bounds.map(v=>v[1]);
  const l=Math.min(...X),r=Math.max(...X),t=Math.min(...Y),b=Math.max(...Y);
  const inset=(camera.inset??0)*width;
  const zoom=pad*(detail?Math.min(width/1.76,height/3.15):Math.min((width-inset)/(r-l),height/(b-t)));
  const ox=detail?0:inset*.5-(l+r)/2*zoom,oy=detail?1.155*zoom:-(t+b)/2*zoom;
  function hit(x,y,heights) {
    let index=-1,nearest=Infinity;
    keys.forEach((key,i)=>{
      const [px,py]=project(key.x,key.y,1.48+heights[4*i]);
      const dx=(x-ox-width/2)/zoom-px,dy=(y-oy-height/2)/zoom-py;
      const du=ca*dx+sa*dy/cp,dv=ca*dy/cp-sa*dx;
      const d=(Math.max(0,Math.abs(du)-(key.w-1)/2))**2+dv**2;
      if(d<nearest&&Math.abs(du)<key.w*.53&&Math.abs(dv)<.57){index=i;nearest=d;}
    });
    return index;
  }
  return {hit,values:[ca,sa,cp,sp,2*zoom/width,-2*zoom/height,2*ox/width,-2*oy/height,lift,0,0,perspective]};
}

export async function createGPU(canvas,onLost,detail=false) {
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter)throw new Error('WebGPU adapter unavailable');
  const device=await adapter.requestDevice();
  let disposed=false,msaa,depth,context;
  const destroy=()=>{
    if(disposed)return;
    disposed=true;
    context?.unconfigure();
    device.destroy();
  };
  const lost=()=>{if(!disposed){destroy();onLost();}};
  device.lost.then(lost);
  device.addEventListener('uncapturederror',lost);
  try {
    const module=device.createShaderModule({code:shader});
    const format=navigator.gpu.getPreferredCanvasFormat();
    const mesh=buildMesh(detail);
    const makeBuffer=(data,usage)=>{
      const buffer=device.createBuffer({size:data.byteLength,usage:usage|GPUBufferUsage.COPY_DST});
      device.queue.writeBuffer(buffer,0,data);
      return buffer;
    };
    const vertex=makeBuffer(mesh.vertices,GPUBufferUsage.VERTEX);
    const index=makeBuffer(mesh.indices,GPUBufferUsage.INDEX);
    const values=new Float32Array(56+keys.length*4);
    const uniform=makeBuffer(values,GPUBufferUsage.UNIFORM);
    const img=legends();
    const texture=device.createTexture({size:[img.width,img.height],format:'rgba8unorm',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
    device.queue.copyExternalImageToTexture({source:img},{texture},[img.width,img.height]);
    const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});
    const layout=device.createBindGroupLayout({entries:[
      {binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{}},
      {binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{}},
      {binding:2,visibility:GPUShaderStage.FRAGMENT,sampler:{}}
    ]});
    const bindings=device.createBindGroup({layout,entries:[
      {binding:0,resource:{buffer:uniform}},{binding:1,resource:texture.createView()},{binding:2,resource:sampler}
    ]});
    const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
    const sampleCount=4;
    const buildPass=(ground,solid)=>device.createRenderPipelineAsync({
      layout:pipelineLayout,
      vertex:{module,entryPoint:ground?'ground':'vertex',buffers:ground?[]:[{
        arrayStride:48,attributes:[
          {shaderLocation:0,offset:0,format:'float32x3'}, {shaderLocation:1,offset:12,format:'float32x3'},
          {shaderLocation:2,offset:24,format:'float32x4'}, {shaderLocation:3,offset:40,format:'float32x2'}
        ]}]},
      fragment:{module,entryPoint:ground?'shadow':'surface',targets:[{format,blend:solid?undefined:{
        color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
      }}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:!ground,depthCompare:ground?'always':'less'},
      multisample:{count:sampleCount}
    });
    const [floor,metal,glass]=await Promise.all([buildPass(true,false),buildPass(false,true),buildPass(false,false)]);
    if(disposed)throw new Error('Device lost');
    context=canvas.getContext('webgpu');
    context.configure({device,format,alphaMode:'premultiplied'});
    function draw(camera,heights,finish,dpr=1) {
      if(disposed)return;
      const w=Math.max(1,Math.round(camera.width*dpr)),h=Math.max(1,Math.round(camera.height*dpr));
      if(!depth||canvas.width!==w||canvas.height!==h){
        depth?.destroy();msaa?.destroy();
        canvas.width=w;canvas.height=h;
        const target=f=>device.createTexture({size:[w,h],format:f,sampleCount,usage:GPUTextureUsage.RENDER_ATTACHMENT});
        depth=target('depth24plus');msaa=target(format);
      }
      const {hit,values:projection}=frame(camera);
      values.set(projection);values.set(finish,12);values.set(heights,56);
      device.queue.writeBuffer(uniform,0,values);
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginRenderPass({colorAttachments:[{view:msaa.createView(),resolveTarget:context.getCurrentTexture().createView(),
        clearValue:[0,0,0,0],loadOp:'clear',storeOp:'discard'}],
        depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
      pass.setBindGroup(0,bindings);
      if(!detail){pass.setPipeline(floor);pass.draw(3);}
      pass.setVertexBuffer(0,vertex);pass.setIndexBuffer(index,'uint32');
      pass.setPipeline(metal);pass.drawIndexed(mesh.solid);
      pass.setPipeline(glass);pass.drawIndexed(mesh.indices.length-mesh.solid,1,mesh.solid);
      pass.end();
      device.queue.submit([encoder.finish()]);
      return hit;
    }
    return {draw,destroy};
  } catch(error){destroy();throw error;}
}
