import {barrel,engravings} from './barrel.mjs'
import {shader} from './light.mjs'

export async function camera(canvas,lost){
  const adapter=await navigator.gpu?.requestAdapter()
  if(!adapter)throw Error('WebGPU unavailable')
  const gpu=await adapter.requestDevice()
  let disposed=false, depth, target
  gpu.lost.then(()=>{if(!disposed)lost()})
  gpu.addEventListener('uncapturederror', lost)
  const ctx=canvas.getContext('webgpu')
  const format=navigator.gpu.getPreferredCanvasFormat()
  function dispose(){
    if(disposed)return
    disposed=true
    gpu.removeEventListener('uncapturederror',lost)
    ctx?.unconfigure()
    gpu.destroy()
  }
  try {
    const module=gpu.createShaderModule({code:shader})
    const error=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
    if(error.length)throw Error(error.map(m=>m.lineNum+' '+m.message).join('\n'))
    const pipeline=glass=>gpu.createRenderPipelineAsync({
      layout:'auto',
      vertex:{module,entryPoint:'vertex',buffers:[{arrayStride:48,attributes:[
        {format:'float32x3',offset:0,shaderLocation:0},{format:'float32x3',offset:12,shaderLocation:1},
        {format:'float32x2',offset:24,shaderLocation:2},{format:'float32x4',offset:32,shaderLocation:3}
      ]}]},
      fragment:{module,entryPoint:'fragment',targets:[{format,blend:glass?{
        color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},
        alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}
      }:undefined}]},
      depthStencil:{format:'depth24plus',depthWriteEnabled:!glass,depthCompare:'less'},
      multisample:{count:4}
    })
    const pipelines=Promise.all([pipeline(false),pipeline(true)])
    const atlas=engravings()
    const decals=gpu.createTexture({size:[4096,2048],format:'rgba8unorm',mipLevelCount:5,
      usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    let paper=atlas
    for(let m=0;m<5;m++){
      if(m>0){
        const next=new OffscreenCanvas(paper.width/2,paper.height/2)
        next.getContext('2d').drawImage(paper,0,0,next.width,next.height)
        paper=next
      }
      gpu.queue.copyExternalImageToTexture({source:paper},{texture:decals,mipLevel:m},[paper.width,paper.height])
    }
    const sampler=gpu.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',maxAnisotropy:4,addressModeU:'repeat'})
    const geometry=barrel()
    function buffer(data,usage){
      const b=gpu.createBuffer({size:data.byteLength,usage:usage|GPUBufferUsage.COPY_DST})
      gpu.queue.writeBuffer(b,0,data)
      return b
    }
    const positions=buffer(geometry.vertices,GPUBufferUsage.VERTEX)
    const indices=buffer(geometry.indices,GPUBufferUsage.INDEX)
    const settings=buffer(new Float32Array(16),GPUBufferUsage.UNIFORM)
    const programs=await pipelines
    const groups=programs.map(p=>gpu.createBindGroup({layout:p.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer:settings}},{binding:1,resource:decals.createView()},{binding:2,resource:sampler}
    ]}))
    ctx.configure({device:gpu,format,alphaMode:'premultiplied'})
    const uniforms=new Float32Array(16)
    return {
      dispose,
      draw({width,height,x,y=height/2,radius,split,yaw,tilt,roll,focus,iris,finish,macro}){
        const scale=Math.min(devicePixelRatio*1.2,1.5,1850/width,1640/height)
        const w=Math.round(width*scale), h=Math.round(height*scale)
        if(w<1||h<1||disposed)return
        if(!depth||canvas.width!==w||canvas.height!==h){
          canvas.width=w;canvas.height=h
          depth?.destroy();target?.destroy()
          const surface=fmt=>gpu.createTexture({size:[w,h],format:fmt,sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT})
          depth=surface('depth24plus');target=surface(format)
        }
        uniforms.set([radius*2/width,radius*2/height,2*x/width-1,split,yaw,tilt,roll,focus,iris,finish,macro,(iris-.4)*1.7,1-2*y/height])
        gpu.queue.writeBuffer(settings,0,uniforms)
        const command=gpu.createCommandEncoder()
        const pass=command.beginRenderPass({
          colorAttachments:[{view:target.createView(),resolveTarget:ctx.getCurrentTexture().createView(),
            loadOp:'clear',clearValue:{r:0,g:0,b:0,a:0},storeOp:'discard'}],
          depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}
        })
        pass.setVertexBuffer(0,positions);pass.setIndexBuffer(indices,'uint32')
        for(let i=0;i<2;i++){
          pass.setPipeline(programs[i]);pass.setBindGroup(0,groups[i])
          pass.drawIndexed(i?geometry.glass:geometry.solid,1,i?geometry.solid:0)
        }
        pass.end()
        gpu.queue.submit([command.finish()])
      }
    }
  }catch(e){dispose();throw e}
}
