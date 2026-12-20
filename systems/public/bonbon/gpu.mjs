import {moulds} from './moulds.mjs'
import {shader} from './glaze.mjs'

export async function start(canvas,fail){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const device=await adapter.requestDevice()
  const ctx=canvas.getContext('webgpu')
  let disposed=false,color,depth,colorView,depthView
  function dispose(){
    if(disposed)return
    disposed=true
    ctx?.unconfigure()
    device.destroy()
  }
  const lost=()=>{if(!disposed)fail()}
  device.lost.then(lost)
  device.addEventListener('uncapturederror',lost)
  try{
    const format=navigator.gpu.getPreferredCanvasFormat()
    const module=device.createShaderModule({code:shader})
    const config={layout:'auto',
      vertex:{module,entryPoint:'mould',buffers:[{arrayStride:40,attributes:[
        {shaderLocation:0,format:'float32x3',offset:0},
        {shaderLocation:1,format:'float32x3',offset:12},
        {shaderLocation:2,format:'float32x4',offset:24}
      ]}]},
      fragment:{module,entryPoint:'coat',targets:[{format}]},
      multisample:{count:4},depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}}
    const pipeline=await device.createRenderPipelineAsync(config)
    const {vertices,indices,parts}=moulds()
    function upload(data,usage){
      const buf=device.createBuffer({size:data.byteLength,usage,mappedAtCreation:true})
      new data.constructor(buf.getMappedRange()).set(data)
      buf.unmap()
      return buf
    }
    const v=upload(vertices,GPUBufferUsage.VERTEX)
    const f=upload(indices,GPUBufferUsage.INDEX)
    const values=new Float32Array(4+8*16)
    const buffer=device.createBuffer({size:values.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]})
    ctx.configure({device,format,alphaMode:'premultiplied'})
    return {dispose,draw({models,draws,params},w,h){
      if(!color||canvas.width!==w||canvas.height!==h){
        color?.destroy();depth?.destroy()
        canvas.width=w;canvas.height=h
        const attachment=fmt=>device.createTexture({size:[w,h],sampleCount:4,format:fmt,usage:GPUTextureUsage.RENDER_ATTACHMENT})
        color=attachment(format);depth=attachment('depth24plus')
        colorView=color.createView();depthView=depth.createView()
      }
      values.set(params)
      models.forEach((m,i)=>values.set(m,4+i*16))
      device.queue.writeBuffer(buffer,0,values)
      const encoder=device.createCommandEncoder()
      const pass=encoder.beginRenderPass({
        colorAttachments:[{view:colorView,resolveTarget:ctx.getCurrentTexture().createView(),
          clearValue:[0,0,0,0],loadOp:'clear',storeOp:'discard'}],
        depthStencilAttachment:{view:depthView,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}
      })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0,group)
      pass.setVertexBuffer(0,v)
      pass.setIndexBuffer(f,'uint32')
      for(const [key,slot] of draws){
        const {first,count}=parts[key]
        pass.drawIndexed(count,1,first,0,slot)
      }
      pass.end()
      device.queue.submit([encoder.finish()])
    }}
  }catch(error){
    dispose()
    throw error
  }
}
