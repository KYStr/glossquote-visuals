import {gallery} from './gallery.mjs'
import {build,products} from './furniture.mjs'
import {grain,view} from './lens.mjs'
import {shader} from './sun.mjs'

export async function renderer(canvas,finishes,onLoss){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  const ctx=canvas.getContext('webgpu')
  let ended=false,depth,color
  function dispose(){
    if(ended)return
    ended=true
    ctx?.unconfigure()
    device.destroy()
  }
  function lost(){
    if(!ended){dispose();onLoss()}
  }
  device.lost.then(lost)
  device.addEventListener('uncapturederror',lost)
  try{
    const format=navigator.gpu.getPreferredCanvasFormat()
    ctx.configure({device,format,alphaMode:'opaque'})
    const module=device.createShaderModule({code:shader,label:'FORMA • Light from the courtyard'})
    const buffers=[{arrayStride:40,attributes:[0,12,24,36].map((offset,shaderLocation)=>({
      offset,shaderLocation,format:shaderLocation===3?'float32':'float32x3'
    }))}]
    const pipeline=solar=>device.createRenderPipelineAsync({
      layout:'auto',
      vertex:{module,entryPoint:solar?'shadow':'original',buffers},
      primitive:{topology:'triangle-list'},
      multisample:{count:solar?1:4},
      depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'},
      ...(!solar&&{fragment:{module,entryPoint:'finish',targets:[{format}]}})
    })
    const [sun,room,map]=await Promise.all([pipeline(true),pipeline(false),
      fetch(new URL('./occlusion.png',import.meta.url)).then(r=>r.blob()).then(b=>createImageBitmap(b,{colorSpaceConversion:'none'}))])
    if(ended){map.close();throw Error('Device lost')}
    const texture=(size,format,usage,sampleCount=1)=>device.createTexture({size,format,usage,sampleCount})
    const sampled=GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST
    const target=GPUTextureUsage.RENDER_ATTACHMENT
    const ambient=texture([512,704],'rgba8unorm',sampled|target)
    try{device.queue.copyExternalImageToTexture({source:map},{texture:ambient},[512,704])}finally{map.close()}
    const noise=texture([256,256],'r8unorm',sampled)
    device.queue.writeTexture({texture:noise},grain(),{bytesPerRow:256},[256,256])
    const shadow=texture([2048,2048],'depth24plus',target|GPUTextureUsage.TEXTURE_BINDING).createView()
    const uniform=device.createBuffer({size:112,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const group=(pipe,...resources)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),
      entries:[{buffer:uniform},...resources].map((resource,binding)=>({binding,resource}))})
    const sunGroup=group(sun)
    const filter={magFilter:'linear',minFilter:'linear'}
    const roomGroup=group(room,shadow,device.createSampler({...filter,compare:'less-equal'}),
      noise.createView(),device.createSampler({...filter,addressModeU:'repeat',addressModeV:'repeat'}),ambient.createView())
    const {data,tri,objects,exterior}=gallery(finishes)
    function buffer(a,usage){
      const b=device.createBuffer({size:a.byteLength,usage,mappedAtCreation:true})
      new a.constructor(b.getMappedRange()).set(a)
      b.unmap()
      return b
    }
    const vertex=buffer(data,GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST)
    const index=buffer(tri,GPUBufferUsage.INDEX)
    const displayed={...finishes}
    function change(i,finish){
      const id=products[i].id
      if(ended||displayed[id]===finish)return
      const model=build(id,finish),{size,offset}=objects[i]
      for(let k=0;k<size;k++){
        for(let j=6;j<9;j++)data[(k+offset)*10+j]=model.vertices[k*9+j]
      }
      device.queue.writeBuffer(vertex,offset*40,data,offset*10,size*10)
      displayed[id]=finish
    }
    function draw(cam,time){
      if(ended)return
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const scale=Math.min(devicePixelRatio,1.8,Math.sqrt(1440000/(w*h)),device.limits.maxTextureDimension2D/Math.max(w,h))
      const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
      if(!depth||canvas.width!==width||canvas.height!==height){
        depth?.destroy();color?.destroy()
        canvas.width=width;canvas.height=height
        depth=texture([width,height],'depth24plus',target,4)
        color=texture([width,height],format,target,4)
      }
      const values=view(cam,time,width,height)
      device.queue.writeBuffer(uniform,0,values)
      const enc=device.createCommandEncoder()
      for(const solar of [true,false]){
        const pass=enc.beginRenderPass({
          colorAttachments:solar?[]:[{view:color.createView(),resolveTarget:ctx.getCurrentTexture().createView(),
            clearValue:[.97,.92,.82,1],loadOp:'clear',storeOp:'discard'}],
          depthStencilAttachment:{view:solar?shadow:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:solar?'store':'discard'}
        })
        pass.setPipeline(solar?sun:room)
        pass.setBindGroup(0,solar?sunGroup:roomGroup)
        pass.setVertexBuffer(0,vertex);pass.setIndexBuffer(index,'uint32')
        pass.drawIndexed(solar?exterior:tri.length)
        pass.end()
      }
      device.queue.submit([enc.finish()])
      return values
    }
    // Exact ray / triangle hit testing on release. Includes occluding architecture.
    function pick(lens,u,v){
      const ray=[0,1,2].map(i=>lens[4+i]+lens[8+i]*(u-lens[7])/lens[11]+lens[12+i]*(v-lens[19])/lens[15])
      const [x,y,z]=ray
      let nearest=100,hit=-1
      for(let j=0;j<tri.length;j+=3){
        const a=10*tri[j],b=10*tri[j+1],c=10*tri[j+2]
        const bx=data[b]-data[a],by=data[b+1]-data[a+1],bz=data[b+2]-data[a+2]
        const cx=data[c]-data[a],cy=data[c+1]-data[a+1],cz=data[c+2]-data[a+2]
        const hx=y*cz-z*cy,hy=z*cx-x*cz,hz=x*cy-y*cx
        const det=bx*hx+by*hy+bz*hz
        if(Math.abs(det)<1e-10)continue
        const sx=lens[0]-data[a],sy=lens[1]-data[a+1],sz=lens[2]-data[a+2]
        const s=(sx*hx+sy*hy+sz*hz)/det
        if(s<0||s>1)continue
        const qx=sy*bz-sz*by,qy=sz*bx-sx*bz,qz=sx*by-sy*bx
        const t=(x*qx+y*qy+z*qz)/det
        if(t<0||s+t>1)continue
        const d=(cx*qx+cy*qy+cz*qz)/det
        if(d>.028&&d<nearest){nearest=d;hit=j}
      }
      return objects.findIndex(o=>hit>=o.start&&hit<o.start+o.count)
    }
    return {draw,change,pick,dispose}
  }catch(e){dispose();throw e}
}
