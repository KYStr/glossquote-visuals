import { printShop } from './prints.mjs';
import { unfold } from './book.mjs';

const shader = /* wgsl */ `
struct Camera { focus:vec4f, axis:vec4f, projection:vec4f }
@group(0) @binding(0) var<uniform> cam:Camera;
@group(0) @binding(1) var ink:texture_2d<f32>;
@group(0) @binding(2) var smp:sampler;
struct Out {
 @builtin(position) p:vec4f, @location(0) uv:vec2f, @location(1) tint:vec4f,
 @location(2) paper:vec2f
}
@vertex fn lens(@location(0) xyz:vec3f,@location(1) uv:vec2f,@location(2) tint:vec4f)->Out{
 let v=xyz-cam.focus.xyz;
 let x=dot(v.xz,cam.axis.xy);
 let z=dot(v.xz,vec2f(-cam.axis.y,cam.axis.x));
 let y=dot(vec2f(v.y,z),cam.axis.zw);
 let d=cam.focus.w-dot(vec2f(v.y,z),vec2f(-cam.axis.w,cam.axis.z));
 var o:Out;
 o.p=vec4f(x*cam.projection.x,y*cam.projection.y, d*1.01-1.,d);
 o.uv=uv; o.tint=tint; o.paper=uv*vec2f(4096,2048);
 return o;
}
@fragment fn print(@location(0) uv:vec2f,@location(1) tint:vec4f,@location(2) paper:vec2f)->@location(0) vec4f{
 let texel=textureSample(ink,smp,uv);
 let a=texel.a*tint.a;
 if(a<0.022) {discard;}
 let cell=floor(paper*.72);
 let grain=fract(52.982*fract(dot(cell,vec2f(.06711,.005837))))-.5;
 let day=mix(vec3f(1.),vec3f(.67,.72,.85),cam.projection.z);
 let k=select(day,vec3f(1.),tint.b>1.01);
 return vec4f((texel.rgb*tint.rgb+grain*.045*texel.a)*k*tint.a,a);
}`;

export async function makePress(canvas,device) {
  const {atlas,rect}=await printShop();
  const context=canvas.getContext('webgpu'), format=navigator.gpu.getPreferredCanvasFormat();
  context.configure({device,format,alphaMode:'premultiplied'});
  const tex=device.createTexture({size:[atlas.width,atlas.height],format:'rgba8unorm',mipLevelCount:4,
    usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
  let src=atlas;
  for(let level=0;level<4;level++){
    if(level>0){
      const small=new OffscreenCanvas(src.width/2,src.height/2);
      small.getContext('2d').drawImage(src,0,0,small.width,small.height);
      src=small;
    }
    device.queue.copyExternalImageToTexture({source:src},{texture:tex,mipLevel:level,premultipliedAlpha:true},[src.width,src.height]);
  }
  const mesh=new Float32Array(9*6*1280);
  const geometry=device.createBuffer({size:mesh.byteLength,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});
  const camera=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const module=device.createShaderModule({code:shader});
  const blend={srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'};
  const pipeline=await device.createRenderPipelineAsync({layout:'auto',
    vertex:{module,entryPoint:'lens',buffers:[{arrayStride:36,attributes:[
      {shaderLocation:0,offset:0,format:'float32x3'}, {shaderLocation:1,offset:12,format:'float32x2'},
      {shaderLocation:2,offset:20,format:'float32x4'}]}]},
    fragment:{module,entryPoint:'print',targets:[{format,blend:{color:blend,alpha:blend}}]},
    depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less-equal'}});
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:camera}},{binding:1,resource:tex.createView()},
    {binding:2,resource:device.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear'})}]});
  let depth, dirty=true;
  const resize=new ResizeObserver(()=>dirty=true);resize.observe(canvas);
  return {
    close(){resize.disconnect();depth?.destroy();tex.destroy();geometry.destroy();camera.destroy();context.unconfigure()},
    draw(t,act,pan,tilt) {
      if(dirty){
        dirty=false;
        const dpr=Math.min(1.5,devicePixelRatio,1440/Math.max(1,canvas.clientWidth));
        canvas.width=Math.max(1,Math.round(canvas.clientWidth*dpr));
        canvas.height=Math.max(1,Math.round(canvas.clientHeight*dpr));
        depth?.destroy();
        depth=device.createTexture({size:[canvas.width,canvas.height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT});
      }
      const {count,view}=unfold(mesh,rect,t,act,pan,tilt,canvas.width/canvas.height);
      device.queue.writeBuffer(camera,0,view);
      device.queue.writeBuffer(geometry,0,mesh,0,count);
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginRenderPass({
        colorAttachments:[{view:context.getCurrentTexture().createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}],
        depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.setVertexBuffer(0,geometry);
      pass.draw(count/9);pass.end();
      device.queue.submit([encoder.finish()]);
    }
  };
}
