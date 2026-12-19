import {model, width,height} from './model.mjs'

const shader=/* wgsl */ `
@group(0) @binding(0) var<uniform> poses: array<vec4f,128>;
struct Shading {
  @builtin(position) clip:vec4f,
  @location(0) n:vec3f,
  @location(1) albedo:vec3f,
  @location(2) local:vec2f,
  @location(3) @interpolate(flat) surface:u32,
  @location(4) pos:vec3f,
  @location(5) @interpolate(flat) level:f32,
}
@vertex fn vs(@location(0) position:vec3f,@location(1) normal:vec3f,@location(2) pigment:vec3f,
  @location(3) material:f32,@location(4) object:f32,@location(5) local:vec2f)->Shading {
  let id=u32(object);
  let delta=poses[id];
  let rot=poses[112];
  let camera=poses[113];
  var v:Shading;
  var p=position+delta.xyz;
  if(id>=41u && id<45u){
    let q=vec2f(92.+32.6*f32(id-41u),39.);
    let r=delta.w-2.56;
    let rel=position.xy-q-vec2f(0.,5.76);
    p=vec3f(q+delta.xy+mat2x2f(cos(r),sin(r),-sin(r),cos(r))*rel,p.z);
  }
  if(id>=66u && id<78u){p.y=40.-(40.-p.y)*delta.w;}
  let xy=p.xy-vec2f(155.,89.);
  let x=dot(xy,vec2f(rot.x,-rot.y));
  let y=dot(xy,rot.yx);
  let depth=(512.-rot.z*y-rot.w*p.z)/1024.;
  v.clip=vec4f(x*camera.x/188.,((rot.z*(p.z-14.)-rot.w*y)*camera.x-camera.y)/121.,depth,1.);
  if(delta.w<0.){v.clip=vec4f(2.,2.,2.,1.);}
  v.pos=p;
  v.local=local;
  v.n=normal;
  v.surface=u32(material);
  v.level=select(delta.w,1.,id>=41u && id<45u);
  v.albedo=select(pigment,pigment*poses[114].xyz,v.surface==1u);
  return v;
}
fn grain(p:vec2f)->f32{
  let v=fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
  let d=v+dot(v,v.yzx+33.33);
  return fract((d.x+d.y)*d.z)-.5;
}
@fragment fn fs(v:Shading)->@location(0) vec4f {
  if(v.surface==6u){
    let q=abs(v.local)-v.n.xy+v.n.z;
    let d=min(max(q.x,q.y),0.)+length(max(q,vec2f(0.)))-v.n.z;
    let opacity=v.albedo.y*(1.-smoothstep(-1.8,1.9,d/v.albedo.x));
    return vec4f(.109,.075,.024,opacity);
  }
  if(v.surface==3u){return vec4f(v.albedo*v.level,1.);}
  if(v.surface==4u){
    let brightness=select(v.level,1.25,v.level>0. && v.level<=1. && v.pos.x<66. && v.pos.y<41. && v.pos.x>41.);
    return vec4f(v.albedo*brightness+vec3f(.031,.022,.015),1.);
  }
  let rot=poses[112];
  let eye=vec3f(rot.y*rot.z,rot.x*rot.z,rot.w);
  let key=normalize(vec3f(-.56,-.69,1.));
  let halfV=normalize(eye+key);
  var n=normalize(v.n);
  if(v.surface==5u && n.z<.8){
    let t=atan2(v.local.y,v.local.x)*42.;
    n=normalize(n+vec3f(-n.y,n.x,0.)*sin(t)*.47);
  }
  let diffuse=.56+.18*n.z+.37*max(0.,dot(n,key))+.047*dot(n,vec3f(-.67,-.32,.55));
  let gloss=max(dot(n,halfV),0.);
  let rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
  let metal=v.surface==2u;
  let spec=pow(gloss,select(25.,64.,metal))*select(.198,.49,metal)+rim*.159;
  let variation=1.04-.083*v.pos.x/310.-.038*v.pos.y/178.;
  let noise=grain(floor(v.clip.xy))*.032;
  let bounce=max(n.y,0.)*vec3f(.042,.029,.012);
  let lit=v.albedo*diffuse*variation+vec3f(spec+noise)+bounce;
  return vec4f(lit*v.level,1.);
}`

export async function init(canvas,onLoss,isCurrent){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter||!isCurrent())throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  let alive=true,context,color,depth
  function dispose(){
    if(!alive)return
    alive=false
    color?.destroy()
    depth?.destroy()
    context?.unconfigure()
    device.destroy()
  }
  device.lost.then(()=>{if(alive)onLoss()})
  device.addEventListener('uncapturederror',()=>{if(alive)onLoss()})
  try{
    if(!isCurrent())throw Error('Cancelled')
    const format=navigator.gpu.getPreferredCanvasFormat()
    const code=device.createShaderModule({code:shader})
    const {vertices,indices,opaque}=model()
    const buffer=(size,usage)=>device.createBuffer({size,usage:usage|GPUBufferUsage.COPY_DST})
    const verts=buffer(vertices.byteLength,GPUBufferUsage.VERTEX)
    const order=buffer(indices.byteLength,GPUBufferUsage.INDEX)
    const scene=buffer(2048,GPUBufferUsage.UNIFORM)
    device.queue.writeBuffer(verts,0,vertices)
    device.queue.writeBuffer(order,0,indices)
    const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:'uniform'}}]})
    const group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:scene}}]})
    const pipe=device.createPipelineLayout({bindGroupLayouts:[layout]})
    const attributes=['float32x3','float32x3','float32x3','float32','float32','float32x2'].map((format,shaderLocation)=>({format,shaderLocation,offset:[0,12,24,36,40,44][shaderLocation]}))
    const pipeline=(shadow)=>device.createRenderPipelineAsync({
      layout:pipe,vertex:{entryPoint:'vs',module:code,buffers:[{arrayStride:52,attributes}]},
      fragment:{entryPoint:'fs',module:code,targets:[{format,blend:shadow?{
        color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'zero',dstFactor:'one'}
      }:undefined}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:!shadow,depthCompare:'less-equal'},multisample:{count:4}
    })
    const [solid,shade]=await Promise.all([pipeline(false),pipeline(true)])
    if(!isCurrent())throw Error('Cancelled')
    context=canvas.getContext('webgpu')
    context.configure({device,format,alphaMode:'opaque'})
    return {dispose,draw(u){
      const ratio=Math.min(1.65,Math.max(canvas.clientWidth<620?1.5:1,devicePixelRatio||1))
      const w=Math.min(1860,Math.max(2,Math.round(canvas.clientWidth*ratio))),h=Math.round(w*height/width)
      if(!color||canvas.width!==w||canvas.height!==h){
        canvas.width=w;canvas.height=h
        color?.destroy();depth?.destroy()
        const texture=format=>device.createTexture({size:[w,h],format,sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT})
        color=texture(format);depth=texture('depth24plus')
      }
      device.queue.writeBuffer(scene,0,u)
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginRenderPass({
        colorAttachments:[{view:color.createView(),resolveTarget:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'discard',clearValue:[247/255,246/255,239/255,1]}],
        depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}
      })
      pass.setBindGroup(0,group);pass.setVertexBuffer(0,verts);pass.setIndexBuffer(order,'uint32')
      pass.setPipeline(solid);pass.drawIndexed(opaque)
      pass.setPipeline(shade);pass.drawIndexed(indices.length-opaque,1,opaque)
      pass.end()
      device.queue.submit([encoder.finish()])
    }}
  }catch(error){dispose();throw error}
}
