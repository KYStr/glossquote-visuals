// Radius and all lighting calculations are in platter space. The radial cut stays
// concentric with the bearing. Fine scuffs turn in the local frame of the disc.
const source = /* wgsl */ `
struct Frame { rotation:vec2f, size:f32, edition:f32 }
@group(0) @binding(0) var<uniform> frame:Frame;
@vertex fn vs(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i<<1u)&2u),f32(i&2u));
  return vec4f(p*2.0-1.0,0.0,1.0);
}
fn hash(u:f32) -> f32 {
  var x = fract(u*.1031);
  x *= x+33.33;
  return fract(x*(x+x));
}
fn sheen(dist:f32,scale:f32) -> f32 {
  let x = dist*scale;
  return 1./(1.+x*x);
}
@fragment fn fs(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  let p = pos.xy*(2./frame.size)-1.;
  let r = max(.0001,length(p));
  let dir = p/r;
  let spin = frame.rotation;
  let local = vec2f(dot(dir,spin),dot(dir,vec2f(-spin.y,spin.x)));
  let line = r * 227.;
  let wind = local.x*.28 + local.y*.24;
  let d = abs(dot(dir,vec2f(.599,-.800))) + wind*.025;
  let cross = abs(dot(dir,vec2f(.850,.527))) - wind*.022;
  let strip = .055 + .105*sheen(d,2.35) + .21*sheen(d,6.)
    + .134*sheen(cross,5.) + .035*sheen(cross-.127,45.) + .041*sheen(d-.084,53.)
    - .045*sheen(d-.021,34.) - .048*sheen(d-.31,18.);
  let broad = hash(floor(r*88.));
  let grain = hash(floor(line*1.75));
  let frequency = min(632.,frame.size*1.09);
  let groove = sin(r*frequency + sin(r*68.) + wind*.19);
  let edge = min(abs(r-.604),abs(r-.824));
  let track = smoothstep(.003,.008,edge)*smoothstep(.394,.409,r)*(1.-smoothstep(.961,.969,r));
  var v = strip*(.57+track*(.27+.145*groove+.17*grain+.115*broad));
  v += (.014+strip*.064)*sin(r*frequency*1.13+wind*.4)*track;
  v += .07*sheen(edge-.005,690.)-.035*sheen(edge,640.);
  let dust = hash(floor(line*1.6)+floor(local.y*270.)*41.);
  v += select(0., .12*dust, dust>.9985);
  v += .028*sheen(local.x-.342,43.)*sheen(r-.64,6.);
  v += .019*sheen(local.y+.16,112.)*sheen(r-.83,14.);
  v += .072*sheen(r-.363,460.)+.126*sheen(r-.982,500.);
  v *= 1.-.63*smoothstep(.983,1.,r);
  v += .19*sheen(r-.995,880.);
  return vec4f(v*vec3f(.978,.997,1.038)+vec3f(.001,.003,.009),1.);
}
`

export async function createPressing(canvas, onLoss) {
  if (!navigator.gpu) throw Error('WebGPU unavailable')
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) throw Error('Adapter unavailable')
  const device = await adapter.requestDevice()
  let closed = false, context
  function dispose() {
    if (closed) return
    closed = true
    context?.unconfigure()
    device.destroy()
  }
  function fail() {
    if (closed) return
    dispose()
    onLoss()
  }
  device.lost.then(fail)
  device.addEventListener('uncapturederror', fail)
  try {
    const format = navigator.gpu.getPreferredCanvasFormat()
    const module = device.createShaderModule({code:source})
    const pipeline = await device.createRenderPipelineAsync({
      layout:'auto',vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format}]}
    })
    if (closed) throw Error('Device lost')
    const data = new Float32Array(4)
    const uniforms = device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const group = device.createBindGroup({ layout:pipeline.getBindGroupLayout(0),
      entries:[{binding:0, resource:{buffer:uniforms}}] })
    context = canvas.getContext('webgpu')
    context.configure({device,format,alphaMode:'opaque'})
    return {
      dispose,
      draw(angle, size) {
        if (canvas.width !== size) canvas.width = canvas.height = size
        data[0] = Math.cos(angle)
        data[1] = Math.sin(angle)
        data[2] = size
        device.queue.writeBuffer(uniforms,0,data)
        const encoder = device.createCommandEncoder()
        const view = context.getCurrentTexture().createView()
        const pass = encoder.beginRenderPass({colorAttachments:[{
          view,clearValue:{r:0,g:0,b:0,a:1},loadOp:'clear',storeOp:'store'}]})
        pass.setPipeline(pipeline)
        pass.setBindGroup(0,group)
        pass.draw(3)
        pass.end()
        device.queue.submit([encoder.finish()])
      }
    }
  } catch (error) {
    dispose()
    throw error
  }
}
