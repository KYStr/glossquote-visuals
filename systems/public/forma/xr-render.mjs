import { mesh } from './furniture.mjs'

// The mesh and the XR reference space are both in metres. Never scale the model.
const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 albedo;
uniform mat4 projection, view;
uniform vec3 origin;
uniform vec2 halfSize, turn;
uniform int pass;
out vec3 local, world, axis, color;
vec3 yaw(vec3 p) {
  return vec3(turn.x*p.x + turn.y*p.z, p.y, turn.x*p.z - turn.y*p.x);
}
void main(){
  // One oversized quad carries both the footprint and the transparent contact shadow.
  vec2 uv = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2. - 1.;
  vec2 floorPoint = uv * (halfSize + .32);
  local = pass == 2 ? point : vec3(floorPoint.x,0.,floorPoint.y);
  world = origin + yaw(local);
  axis = yaw(normal);
  color = albedo;
  gl_Position = projection * view * vec4(world,1.);
}`

const fragment = `#version 300 es
precision highp float;
precision highp int;
in vec3 local, world, axis, color;
uniform vec3 eye;
uniform vec2 halfSize;
uniform int pass, item;
out vec4 result;
float halo(float d, float r) {
  return 1. - smoothstep(-.02, r, d);
}
float box(vec2 p, vec2 size, float radius){
  vec2 d = abs(p) - size + radius;
  return length(max(d,0.)) + min(max(d.x,d.y),0.) - radius;
}
void main(){
  vec2 p = local.xz;
  if(pass == 0){
    // Same-size floor outline with highlighted corners and a centre target.
    float d = box(p,halfSize,.035);
    float r = length(p);
    float aa = clamp(fwidth(d),.001,.015);
    float edge = 1. - smoothstep(.004,.004+aa,abs(d));
    float tip = step(max(halfSize.x-abs(p.x),halfSize.y-abs(p.y)),.127);
    float ring = 1. - smoothstep(.005,.005+aa,abs(r-.065));
    float dotMark = 1. - smoothstep(.016,.021,r);
    float ink = max(max(ring,dotMark),tip*edge);
    float a = max(max(.13*step(d,0.),.9*edge),ink);
    float outline = .48*(1.-smoothstep(.011,.011+aa,abs(d)));
    vec3 paint = mix(vec3(1.,.96,.88),vec3(.96,.29,.09),ink);
    result = vec4(a*paint, a+(1.-a)*outline);
    return;
  }
  if(pass == 1){
    float a;
    if(item == 2){
      vec2 leg = abs(abs(p) - vec2(.56,.35)) - vec2(.42,0.);
      a = .30*halo(box(p,halfSize,.14),.19) + .38*halo(length(leg)-.048,.065);
    } else {
      vec2 base = item == 3 ? vec2(-.591,0.) : vec2(0.);
      float radius = item == 0 ? .312 : item == 1 ? .21 : .159;
      float d = length(p-base)-radius;
      a = .31*halo(d,.055) + .25*halo(d,item == 3 ? .15 : .36);
    }
    result = vec4(a*vec3(.065,.037,.02),a);
    return;
  }
  vec3 V = normalize(eye-world);
  vec3 N = normalize(axis);
  if(dot(V,N)<0.) N = -N;
  vec3 L = normalize(vec3(-.73,1.1,.46));
  float light = max(dot(N,L),0.);
  float spec = max(dot(normalize(V+L),N),0.);
  float rim = pow(1.-clamp(dot(V,N),0.,1.),3.);
  vec3 base = pow(max(color,vec3(0.)),vec3(2.2));
  vec3 radiance = base * (vec3(.37,.36,.35) + .18*N.y + vec3(.68,.63,.58)*light);
  if(item == 1){
    float grain = 430.*local.x + 8.*sin(7.*local.z + 3.*local.x);
    radiance *= 1.+.053*sin(grain)*(1.-smoothstep(.7,3.,fwidth(grain)));
    radiance += .07 * pow(spec,28.);
  } else if(item == 3){
    radiance += .6*pow(spec,46.) + .085*rim;
    if(color.r>.98 && color.g>.94 && local.y>.93) radiance = color;
  } else {
    float weave = dot(local,vec3(630.,607.,483.));
    radiance *= 1.+.036*sin(weave)*(1.-smoothstep(.7,3.,fwidth(weave)));
    radiance += (.13*rim+.045*pow(spec,9.)) * (.50+.50*color);
  }
  radiance *= .58 + .42*smoothstep(0.,.16,local.y);
  result = vec4(pow(max(radiance,vec3(0.)),vec3(1./2.2)),1.);
}`

export function createRenderer(gl, product, finish) {
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  function dispose() {
    gl.useProgram(null)
    gl.deleteBuffer(buffer)
    gl.deleteProgram(program)
  }
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)

    const data = mesh(product.id, finish)
    const count = data.length / 9
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    const uniforms = {}
    for (const name of ['projection','view','origin','turn','eye','pass','halfSize','item']) {
      uniforms[name] = gl.getUniformLocation(program, name)
    }
    gl.uniform2f(uniforms.halfSize, product.width / 200, product.depth / 200)
    gl.uniform1i(uniforms.item, ['cove','tide','fold','arc'].indexOf(product.id))
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    if (gl.getError() !== gl.NO_ERROR) throw Error('AR buffer allocation failed')

    function draw(layer, pose, target, placed) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      if (!pose || !target) return
      const { x,y,z,yaw } = target
      gl.uniform3f(uniforms.origin, x,y,z)
      gl.uniform2f(uniforms.turn, Math.cos(yaw), Math.sin(yaw))
      for (const view of pose.views) {
        const vp = layer.getViewport(view)
        if (!vp) continue
        gl.viewport(vp.x, vp.y, vp.width, vp.height)
        gl.uniformMatrix4fv(uniforms.projection, false, view.projectionMatrix)
        gl.uniformMatrix4fv(uniforms.view, false, view.transform.inverse.matrix)
        const eye = view.transform.position
        gl.uniform3f(uniforms.eye, eye.x, eye.y, eye.z)
        // The quad outputs premultiplied RGBA directly into the clear XR buffer.
        gl.depthMask(false)
        gl.uniform1i(uniforms.pass, placed ? 1 : 0)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.depthMask(true)
        if (placed) {
          gl.uniform1i(uniforms.pass, 2)
          gl.drawArrays(gl.TRIANGLES, 0, count)
        }
      }
    }
    return { draw, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
