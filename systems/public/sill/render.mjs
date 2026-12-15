const rooms={
  light:{build:()=>import('./courtyard.mjs').then(m=>m.courtyard),map:'bounce.webp',id:0},
  kiln:{build:()=>import('./kiln.mjs').then(m=>m.kiln),map:'kiln-bounce.webp',id:1},
  tide:{build:()=>import('./tide.mjs').then(m=>m.tide),map:'tide-bounce.webp',id:2}
};
import {unit,cross} from './model.mjs';
import {shader} from './sun.mjs';

export async function renderRoom(canvas,onLoss) {
  const adapter=await navigator.gpu.requestAdapter();
  if(!adapter) throw Error('No WebGPU adapter');
  const device=await adapter.requestDevice();
  let ended=false;
  const ctx=canvas.getContext('webgpu');
  let color,depth;
  const dispose=()=>{
    if(ended)return;
    ended=true;
    ctx?.unconfigure();
    device.destroy();
  };
  device.lost.then(()=>{if(!ended)onLoss();});
  device.addEventListener('uncapturederror',e=>{console.error(e.error.message);onLoss();});
  try {
    const format=navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({device,format,alphaMode:'opaque'});
    const module=device.createShaderModule({label:'SILL · Interiors',code:shader});
    const layout={arrayStride:32,attributes:[
      {format:'float32x3',offset:0,shaderLocation:0},{format:'float32x3',offset:12,shaderLocation:1},
      {format:'uint32',offset:24,shaderLocation:2},{format:'float32',offset:28,shaderLocation:3},
    ]};
    const samples=4;
    const mapSize=2048;
    const charts={arrayStride:8,attributes:[{format:'float32x2',offset:0,shaderLocation:4}]};
    const pass=(sun,glass=false)=>device.createRenderPipelineAsync({
      label:sun?'Solar depth':glass?'Glazing':'Interior',
      layout:'auto',vertex:{module,entryPoint:sun?'shadow':'room',buffers:[layout,charts]},
      primitive:{topology:'triangle-list',cullMode:'none'},
      depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'},
      multisample:{count:sun?1:samples},
      ...(!sun && {fragment:{module,entryPoint:glass?'glass':'surface',targets:[{format,
        ...(glass && {blend:{color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'zero'}}})}]}})
    });
    const pipelines=Promise.all([pass(true),pass(false),pass(false,true)]);
    function upload(array,usage) {
      const buf=device.createBuffer({size:array.byteLength,usage,mappedAtCreation:true});
      new Uint8Array(buf.getMappedRange()).set(new Uint8Array(array.buffer));
      buf.unmap();
      return buf;
    }
    const values=new Float32Array(28);
    const uniform=device.createBuffer({size:values.byteLength,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.UNIFORM});
    const atlas=device.createTexture({size:[256,256],format:'r8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
    const noise=new Uint8Array(65536);
    let seed=349;
    for(let i=0;i<noise.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      noise[i]=seed>>>24;
    }
    device.queue.writeTexture({texture:atlas},noise,{bytesPerRow:256},[256,256]);
    const shadowMap=device.createTexture({size:[mapSize,mapSize],format:'depth24plus',
      usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView();
    const [sun,room,glass]=await pipelines;
    const group=(pipeline,extras=[])=>device.createBindGroup({
      layout:pipeline.getBindGroupLayout(0),
      entries:[{binding:0,resource:{buffer:uniform}},...extras]
    });
    const solar=group(sun),pane=group(glass);
    const loaded=new Map(),pending=new Map();
    async function prepare(key) {
      const spec=rooms[key];
      const [build,blob]=await Promise.all([spec.build(),fetch(new URL(spec.map,import.meta.url)).then(r=>r.blob())]);
      if(ended)return;
      const bake=await createImageBitmap(blob,{colorSpaceConversion:'none'});
      if(ended){bake.close();return;}
      const irradiance=device.createTexture({size:[bake.width,bake.height],format:'rgba8unorm',
        usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
      try{device.queue.copyExternalImageToTexture({source:bake},{texture:irradiance},[bake.width,bake.height]);}
      finally{bake.close();}
      const model=build();
      const uniforms=group(room,[
        {binding:1,resource:shadowMap},
        {binding:2,resource:device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})},
        {binding:3,resource:atlas.createView()},
        {binding:5,resource:irradiance.createView()},
        {binding:4,resource:device.createSampler({addressModeU:'repeat',addressModeV:'repeat',minFilter:'linear',magFilter:'linear'})}
      ]);
      loaded.set(key,{uniforms,vertex:upload(model.vertices,GPUBufferUsage.VERTEX),
        index:upload(model.indices,GPUBufferUsage.INDEX),unwrap:upload(model.uv,GPUBufferUsage.VERTEX),
        count:model.indices.length,solid:model.opaque});
    }
    function load(key){
      if(!pending.has(key))pending.set(key,prepare(key).finally(()=>pending.delete(key)));
      return pending.get(key);
    }
    function resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const scale=Math.min(devicePixelRatio,1.7,Math.sqrt(1220000/(w*h)),device.limits.maxTextureDimension2D/Math.max(w,h));
      const width=Math.round(w*scale),height=Math.round(h*scale);
      if(depth && canvas.width===width && canvas.height===height)return;
      canvas.width=width;canvas.height=height;
      depth?.destroy();color?.destroy();
      const texture=fmt=>device.createTexture({size:[width,height],format:fmt,sampleCount:samples,usage:GPUTextureUsage.RENDER_ATTACHMENT});
      color=texture(format);depth=texture('depth24plus');
    }
    function draw(key,camera,t) {
      if(ended)return;
      const {uniforms,vertex,index,unwrap,count,solid}=loaded.get(key);
      resize();
      if(!depth)return;
      const {x,y,z,yaw,pitch}=camera;
      const d=Math.cos(pitch);
      const ahead=[Math.sin(yaw)*d,Math.sin(pitch),-Math.cos(yaw)*d];
      const right=[Math.cos(yaw),0,Math.sin(yaw)];
      const ratio=canvas.width/canvas.height;
      const tanX=key==='light'?Math.min(1.19,.775+.22*(ratio-1.)):Math.min(1.11,.777+.187*(ratio-1.));
      const a=Math.sin(t*.261),b=Math.sin(t*.193);
      const dir=unit(key==='kiln'?[-1,.47+.038*a,.56+.088*b]:
        key==='tide'?[.54+.089*b,.68+.054*a,-1]:[1,.544+.067*a,.574+.152*b]);
      const east=unit(cross([0,1,0],dir));
      values.set([x,y,z,t,...ahead,rooms[key].id,...right,1/tanX,...cross(right,ahead),ratio/tanX,
        ...dir,1/mapSize,...east,1/canvas.width,...cross(dir,east),1/canvas.height]);
      device.queue.writeBuffer(uniform,0,values);
      const enc=device.createCommandEncoder();
      function start(solar){
        const p=enc.beginRenderPass({
          colorAttachments:solar?[]:[{view:color.createView(),resolveTarget:ctx.getCurrentTexture().createView(),
            loadOp:'clear',storeOp:'discard',clearValue:[.965,.921,.779,1]}],
          depthStencilAttachment:{view:solar?shadowMap:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:solar?'store':'discard'}
        });
        p.setVertexBuffer(0,vertex);p.setVertexBuffer(1,unwrap);p.setIndexBuffer(index,'uint32');
        return p;
      }
      const shadow=start(true);
      shadow.setPipeline(sun);shadow.setBindGroup(0,solar);
      shadow.drawIndexed(solid);shadow.end();
      const view=start(false);
      view.setPipeline(room);view.setBindGroup(0,uniforms);view.drawIndexed(solid);
      view.setPipeline(glass);view.setBindGroup(0,pane);view.drawIndexed(count-solid,1,solid);
      view.end();
      device.queue.submit([enc.finish()]);
    }
    return {load,has:key=>loaded.has(key),draw,dispose};
  } catch(error) {
    dispose();throw error;
  }
}
