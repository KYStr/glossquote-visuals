import {shader} from './light.mjs'
import {terrain,weather,imprint,track,stops} from './survey.mjs'

export async function landscape(canvas,onFault){
  const adapter=await navigator.gpu.requestAdapter()
  if(!adapter)throw Error('No adapter')
  const gpu=await adapter.requestDevice()
  const context=canvas.getContext('webgpu')
  const format=navigator.gpu.getPreferredCanvasFormat()
  let dead=false,depth
  function dispose(){
    if(dead)return
    dead=true
    gpu.removeEventListener('uncapturederror',onFault)
    context?.unconfigure()
    gpu.destroy()
  }
  gpu.lost.then(()=>{if(!dead)onFault()})
  gpu.addEventListener('uncapturederror',onFault)
  function buffer(data,usage){
    const item=gpu.createBuffer({size:data.byteLength,usage:usage|GPUBufferUsage.COPY_DST})
    gpu.queue.writeBuffer(item,0,data)
    return item
  }
  function texture(bytes,n,channels,levels){
    const map=gpu.createTexture({size:[n,n],format:channels===4?'rgba8unorm':'rg8unorm',mipLevelCount:levels,
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING})
    for(let level=0;level<levels;level++){
      gpu.queue.writeTexture({texture:map,mipLevel:level},bytes,{bytesPerRow:n*channels},[n,n])
      if(level+1<levels){
        const small=new Uint8Array(n*n)
        for(let y=0;y<n;y+=2)for(let x=0;x<n;x+=2){
          const k=(y*n+x)*4
          for(let i=k;i<k+4;i++)small[y*n+2*x+i-k]=(bytes[i]+bytes[i+4]+bytes[i+4*n]+bytes[i+4*n+4]+2)>>2
        }
        bytes=small;n/=2
      }
    }
    return map.createView()
  }
  try{
    const module=gpu.createShaderModule({code:shader,label:'RIDGE • relief'})
    const pipeline=await gpu.createRenderPipelineAsync({
      layout:'auto',
      vertex:{module,entryPoint:'vertex',buffers:[{arrayStride:32,attributes:[
        {shaderLocation:0,format:'float32x3',offset:0},
        {shaderLocation:1,format:'float32x2',offset:12},
        {shaderLocation:2,format:'float32x3',offset:20}
      ]}]},
      fragment:{module,entryPoint:'fragment',targets:[{format}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}
    })
    const {vertices,indices,at}=terrain()
    const pins=stops.map(u=>{const [x,z]=track(u);return [x,at(x,z),z]})
    const count=indices.length
    const points=buffer(vertices,GPUBufferUsage.VERTEX)
    const faces=buffer(indices,GPUBufferUsage.INDEX)
    const uniform=new Float32Array(12)
    const view=buffer(uniform,GPUBufferUsage.UNIFORM)
    const sampler=gpu.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'})
    const bindings=gpu.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:view}},{binding:1,resource:texture(imprint(),1024,2,1)},
      {binding:2,resource:texture(weather(),512,4,6)},{binding:3,resource:sampler}
    ]})
    context.configure({device:gpu,format,alphaMode:'opaque'})
    return {
      dispose,pins,
      draw(params,width,height){
        const ratio=Math.min(devicePixelRatio*1.16,1.5,1850/width,1600/height,Math.sqrt(2100000/(width*height)))
        const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio))
        if(!depth||canvas.width!==w||canvas.height!==h){
          canvas.width=w;canvas.height=h
          depth?.destroy()
          depth=gpu.createTexture({format:'depth24plus',size:[w,h],usage:GPUTextureUsage.RENDER_ATTACHMENT})
        }
        uniform.set(params)
        gpu.queue.writeBuffer(view,0,uniform)
        const encoder=gpu.createCommandEncoder()
        const pass=encoder.beginRenderPass({
          colorAttachments:[{view:context.getCurrentTexture().createView(),loadOp:'clear',
            clearValue:{r:1,g:.891,b:.688,a:1},storeOp:'store'}],
          depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0,bindings)
        pass.setVertexBuffer(0,points)
        pass.setIndexBuffer(faces,'uint32')
        pass.drawIndexed(count)
        pass.end()
        gpu.queue.submit([encoder.finish()])
      }
    }
  }catch(error){dispose();throw error}
}
