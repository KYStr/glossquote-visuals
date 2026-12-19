import { optics } from './optics.mjs'

export async function init(canvas, photo, failure) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw Error('WebGPU unavailable')
  const device = await adapter.requestDevice()
  const context = canvas.getContext('webgpu')
  let closed = false
  const dispose = () => {
    if (closed) return
    closed = true
    context?.unconfigure()
    device.destroy()
  }
  const lost = () => { if (!closed) failure() }
  device.lost.then(lost)
  device.addEventListener('uncapturederror', lost)
  try {
    if (!context) throw Error('No canvas context')
    const format = navigator.gpu.getPreferredCanvasFormat()
    const module = device.createShaderModule({code:optics})
    const pipeline = await device.createRenderPipelineAsync({
      layout:'auto', vertex:{module,entryPoint:'plane'},
      fragment:{module,entryPoint:'transmit',targets:[{format}]}
    })
    const texture = device.createTexture({
      size:[photo.naturalWidth,photo.naturalHeight],format:'rgba8unorm',
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT
    })
    device.queue.copyExternalImageToTexture({source:photo},{texture},[photo.naturalWidth,photo.naturalHeight])
    const params = device.createBuffer({size:96,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const batch = device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:params}},
      {binding:1,resource:texture.createView()},
      {binding:2,resource:device.createSampler({magFilter:'linear',minFilter:'linear'})}
    ]})
    context.configure({device,format,alphaMode:'opaque'})
    return {
      dispose,
      draw(values) {
        const [w,h] = values
        if (canvas.width!==w || canvas.height!==h) {
          canvas.width = w
          canvas.height = h
        }
        device.queue.writeBuffer(params,0,values)
        const encoder = device.createCommandEncoder()
        const pass = encoder.beginRenderPass({colorAttachments:[{
          view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store'
        }]})
        pass.setPipeline(pipeline)
        pass.setBindGroup(0,batch)
        pass.draw(3)
        pass.end()
        device.queue.submit([encoder.finish()])
      }
    }
  } catch(error) {
    dispose()
    throw error
  }
}
