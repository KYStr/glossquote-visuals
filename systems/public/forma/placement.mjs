// FORMA still / camera view. Camera axis level, vertical shift sets the
// horizon. One scale factor for the whole floor keeps pieces proportional.
import {build} from './furniture.mjs'
const vertex=`#version 300 es
layout(location=0)in vec3 point;
layout(location=1)in vec3 normal;
layout(location=2)in vec3 pigment;
uniform vec2 viewport,turn,origin;
uniform vec4 lens;
uniform bool shadow;
out vec3 hue,norm,eye,local;
vec3 rotateY(vec3 p){return vec3(dot(p.xz,turn),p.y,p.z*turn.x-p.x*turn.y);}
void main(){
  vec3 p=rotateY(point);
  if(shadow){p.xz+=vec2(1.15,.34)*p.y;p.y=0.;}
  // anchor is in device pixels, lens.z is focal length, lens.w is pixels/metre.
  float d=max(lens.z/lens.w-p.z,.18);
  vec2 q=vec2(p.x,-p.y)*lens.z+(origin-lens.xy)*(lens.z/lens.w);
  gl_Position=vec4((2.*(q+lens.xy*d)/viewport-d)*vec2(1.,-1.),d-.15,d);
  norm=rotateY(normal);
  hue=pigment;
  eye=vec3(-q.x,q.y,d*lens.z);
  local=point;
}`
const fragment=`#version 300 es
precision highp float;
in vec3 hue,norm,eye,local;
uniform bool shadow;
out vec4 color;
void main(){
  if(shadow){color=vec4(.115,.068,.039,1.);return;}
  vec3 n=normalize(norm),v=normalize(eye);
  if(dot(v,n)<0.)n=-n;
  vec3 light=normalize(vec3(-.97,.85,.43));
  float sun=max(0.,dot(n,light));
  float rim=pow(1.-abs(dot(n,v)),3.);
  float spec=pow(max(0.,dot(n,normalize(light+v))),30.);
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;
  float cavity=smoothstep(-.04,.20,local.y);
  vec3 lit=hue*(.62+.18*n.y+.42*sun)*(.63+.37*cavity);
  lit+=vec3(1.,.91,.78)*(.13*rim+.075*spec+.02*sun);
  color=vec4(lit+.019*grain,1.);
}`
function gpu(surface) {
  const gl=surface.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:false})
  if(!gl)return null
  const program=gl.createProgram()
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,source);gl.compileShader(shader)
    gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST)
  const pos=key=>gl.getUniformLocation(program,key)
  const turn=pos('turn'),lens=pos('lens'),origin=pos('origin'),shadow=pos('shadow'),viewport=pos('viewport')
  const buffers=new Map()
  function draw(items,view,cast){
    const {w,h,cx,cy,f}=view
    gl.viewport(0,0,w,h)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(viewport,w,h);gl.uniform1i(shadow,cast?1:0)
    for(const {model,cos,sin,x,y,ppm} of items){
      if(!buffers.has(model)){
        const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer()
        gl.bindVertexArray(vao)
        gl.bindBuffer(gl.ARRAY_BUFFER,vbo)
        gl.bufferData(gl.ARRAY_BUFFER,model.vertices,gl.STATIC_DRAW)
        for(let i=0;i<3;i++){
          gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i)
          gl.enableVertexAttribArray(i)
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,model.indices,gl.STATIC_DRAW)
        buffers.set(model,{vao,vbo,ibo})
      }
      gl.bindVertexArray(buffers.get(model).vao)
      gl.uniform2f(turn,cos,sin);gl.uniform2f(origin,x,y);gl.uniform4f(lens,cx,cy,f,ppm)
      gl.drawElements(gl.TRIANGLES,model.indices.length,gl.UNSIGNED_INT,0)
    }
  }
  return {draw, dispose(){
    for(const {vao,vbo,ibo} of buffers.values()){
      gl.deleteVertexArray(vao);gl.deleteBuffer(vbo);gl.deleteBuffer(ibo)
    }
    gl.deleteProgram(program);buffers.clear()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }}
}

// CPU rasterizer for browsers without WebGL. The same indexed mesh and lens
// are used, including a depth buffer so moving the pieces changes occlusion.
function software(surface){
  const ctx=surface.getContext('2d')
  let pixels,depth
  return {draw(items,{w,h,cx,cy,f},cast){
    if(!pixels||pixels.width!==w||pixels.height!==h){
      pixels=ctx.createImageData(w,h);depth=new Float32Array(w*h)
    }
    const buf=pixels.data
    buf.fill(0);depth.fill(1e9)
    for(const {model,cos:c,sin:s,x,y,ppm} of items){
      const {vertices:v,indices:t,screen:a}=model
      const base=f/ppm
      for(let i=0,j=0;i<v.length;i+=9,j+=6){
        const px=v[i]*c+v[i+2]*s,py=v[i+1],pz=v[i+2]*c-v[i]*s
        const d=Math.max(.18,base-pz-(cast?.34*py:0))
        a[j]=cx+((x-cx)*base+f*(px+(cast?1.15*py:0)))/d
        a[j+1]=cy+((y-cy)*base-f*(cast?0:py))/d
        a[j+2]=d
        const nx=v[i+3]*c+v[i+5]*s,ny=v[i+4],nz=v[i+5]*c-v[i+3]*s
        const sun=Math.max(0,-.72*nx+.63*ny+.32*nz)
        const light=(.62+.18*ny+.42*sun)*(.63+.37*Math.min(1,py*5+.2))
        const rim=30*Math.pow(1-Math.abs(nz),3)
        for(let k=0;k<3;k++)a[j+3+k]=v[i+6+k]*light*255+rim
      }
      for(let i=0;i<t.length;i+=3){
        const A=t[i]*6,B=t[i+1]*6,C=t[i+2]*6
        const ax=a[A],ay=a[A+1],bx=a[B],by=a[B+1],ex=a[C],ey=a[C+1]
        const dx=bx-ax,dy=by-ay,gx=ex-ax,gy=ey-ay,det=dx*gy-dy*gx
        if(Math.abs(det)<.00001)continue
        const left=Math.max(0,Math.ceil(Math.min(ax,bx,ex))),right=Math.min(w-1,Math.max(ax,bx,ex))
        const top=Math.max(0,Math.ceil(Math.min(ay,by,ey))),bottom=Math.min(h-1,Math.max(ay,by,ey))
        for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
          const u=((col-ax)*gy-(row-ay)*gx)/det,vv=((row-ay)*dx-(col-ax)*dy)/det,z=1-u-vv
          if(u<0||vv<0||z<0)continue
          const idx=row*w+col,d=a[A+2]*z+a[B+2]*u+a[C+2]*vv
          if(d>=depth[idx])continue
          depth[idx]=d
          const off=idx*4
          if(cast){buf[off]=30;buf[off+1]=17;buf[off+2]=10}
          else for(let k=0;k<3;k++)buf[off+k]=a[A+3+k]*z+a[B+3+k]*u+a[C+3+k]*vv
          buf[off+3]=255
        }
      }
    }
    ctx.putImageData(pixels,0,0)
  },dispose(){}}
}

export function placement(canvas) {
  const ctx=canvas.getContext('2d'),cache=new Map()
  let surface=document.createElement('canvas'),renderer
  try{renderer=gpu(surface)}catch{renderer=null}
  if(!renderer){surface=document.createElement('canvas');renderer=software(surface);canvas.dataset.render='cpu'}
  else canvas.dataset.render='gl'
  let closed=false
  surface.addEventListener('webglcontextlost',()=>{
    if(closed)return
    surface=document.createElement('canvas')
    renderer=software(surface);canvas.dataset.render='cpu'
    canvas.dispatchEvent(new Event('repaint'))
  })
  function draw(pieces,horizon,scale,hidden){
    const width=canvas.clientWidth,height=canvas.clientHeight
    if(!width||!height||closed)return
    const rate=Math.min(devicePixelRatio||1,2,(canvas.dataset.render==='cpu'?940:1920)/Math.max(width,height))
    const w=Math.round(width*rate),h=Math.round(height*rate)
    if(canvas.width!==w||canvas.height!==h){surface.width=canvas.width=w;surface.height=canvas.height=h}
    ctx.clearRect(0,0,w,h)
    if(hidden)return
    const view={w,h,cx:w*.5,cy:h*horizon,f:Math.max(h*1.42,w*1.05)}
    const items=pieces.map(p=>{
      const key=p.sku+'/'+p.finish
      if(!cache.has(key)){
        const {vertices,indices}=build(p.sku,p.finish)
        cache.set(key,{vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices),screen:new Float32Array(vertices.length/9*6)})
      }
      const angle=Math.PI*p.angle/180
      const ppm=Math.max(.03,p.y-horizon)*h*scale
      return {...p,cos:Math.cos(angle),sin:Math.sin(angle),x:p.x*w,y:p.y*h,ppm,model:cache.get(key)}
    })
    renderer.draw(items,view,true)
    ctx.save()
    ctx.globalAlpha=.26;ctx.filter='blur('+Math.max(2,h*.006)+'px)'
    ctx.drawImage(surface,0,0);ctx.restore()
    for(const p of items){
      ctx.save();ctx.translate(p.x,p.y)
      const dx=p.sku==='arc'?.21:p.width/190, dz=p.sku==='arc'?.2:p.depth/195
      ctx.scale(p.ppm,p.ppm*(p.y-view.cy)/view.f)
      ctx.rotate(-Math.atan2(p.sin,p.cos))
      if(p.sku==='arc')ctx.translate(-.5,0)
      ctx.scale(dx,dz)
      const contact=ctx.createRadialGradient(0,0,.12,0,0,1.4)
      contact.addColorStop(0,'#241107bd');contact.addColorStop(.5,'#28191088');contact.addColorStop(1,'#28191000')
      ctx.fillStyle=contact;ctx.fillRect(-1.4,-1.4,2.8,2.8);ctx.restore()
    }
    renderer.draw(items,view,false);ctx.drawImage(surface,0,0)
  }
  return {draw,dispose(){closed=true;renderer.dispose();cache.clear()}}
}
