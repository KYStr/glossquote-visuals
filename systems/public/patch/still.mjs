// Software proof for the cover and user-initiated kit changes in static mode.
// Only one still is drawn on demand. No second canvas or animation loop.
import {model,screen,width,height} from './model.mjs'
const {min,max,abs,sin,cos,sqrt,floor,ceil}=Math
let mesh
export function proof(u,scale=5,samples=2){
  const {vertices,indices,opaque}=mesh??=model()
  const W=width*scale,H=height*scale,r=scale/samples
  const pixels=new Uint32Array(W*H).fill(0xffeff6f7)
  const zbuffer=new Float32Array(W*H).fill(1)
  const p=new Float32Array(vertices)
  const [c,s,b,a]=u.subarray(448)
  const hx=s*b-.418,hy=c*b-.516,hz=a+.747,hl=1/Math.hypot(hx,hy,hz)
  for(let i=0;i<p.length;i+=13){
    const id=p[i+10],j=id*4,level=u[j+3]
    let x=p[i]+u[j],y=p[i+1]+u[j+1],z=p[i+2]+u[j+2]
    if(id>=41&&id<45){
      const xx=92+32.6*(id-41),angle=level-2.56,d=p[i+1]-44.76
      x=xx+u[j]+(p[i]-xx)*cos(angle)-d*sin(angle)
      y=39+u[j+1]+(p[i]-xx)*sin(angle)+d*cos(angle)
    }
    if(id>=66&&id<78)y=40-(40-y)*level
    const q=screen(x,y,z,u)
    p[i]=q[0]*scale-.5;p[i+1]=q[1]*scale-.5;p[i+2]=q[2]
    const kind=p[i+9]
    if(kind===1)for(let k=0;k<3;k++)p[i+6+k]*=u[456+k]
    if(kind<6&&kind!==3&&kind!==4){
      const f=1.04-.083*x/310-.038*y/178
      for(let k=0;k<3;k++)p[i+6+k]*=f
    }
  }
  let seed=39
  for(let i=0;i<indices.length;i+=3){
    const A=indices[i]*13,B=indices[i+1]*13,C=indices[i+2]*13
    const id=p[A+10],level=u[id*4+3],kind=p[A+9]
    if(level<0)continue
    const x0=p[A],y0=p[A+1],x1=p[B],y1=p[B+1],x2=p[C],y2=p[C+1]
    const den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
    if(abs(den)<1e-6)continue
    const lx=max(0,ceil(min(x0,x1,x2))),rx=min(W-1,floor(max(x0,x1,x2)))
    const ly=max(0,ceil(min(y0,y1,y2))),ry=min(H-1,floor(max(y0,y1,y2)))
    const intensity=id>=41&&id<45?1:id>=66&&id<78?1.25:level
    for(let y=ly;y<=ry;y++)for(let x=lx;x<=rx;x++){
      const e=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/den
      const f=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/den
      const g=1-e-f
      if(e<0||f<0||g<0)continue
      const index=x+y*W,depth=p[A+2]*e+p[B+2]*f+p[C+2]*g
      if(depth>zbuffer[index]+1e-8)continue
      if(i<opaque)zbuffer[index]=depth
      let red=p[A+6]*e+p[B+6]*f+p[C+6]*g,green=p[A+7]*e+p[B+7]*f+p[C+7]*g,blue=p[A+8]*e+p[B+8]*f+p[C+8]*g
      if(kind===6){
        const rad=p[A+5]
        const dx=abs(p[A+11]*e+p[B+11]*f+p[C+11]*g)-p[A+3]+rad
        const dy=abs(p[A+12]*e+p[B+12]*f+p[C+12]*g)-p[A+4]+rad
        const d=min(max(dx,dy),0)+sqrt(max(0,dx)**2+max(0,dy)**2)-rad
        const t=max(0,min(1,(d/red+1.8)/3.7)),alpha=green*(1-t*t*(3-2*t))
        const bg=pixels[index],inv=1-alpha
        red=(bg&255)*inv+28*alpha;green=(bg>>8&255)*inv+19*alpha;blue=(bg>>16&255)*inv+6*alpha
      }else if(kind===3||kind===4){
        const m=kind===4?1:0
        red=red*intensity*255+m*8;green=green*intensity*255+m*5;blue=blue*intensity*255+m*4
      }else{
        let nx=p[A+3]*e+p[B+3]*f+p[C+3]*g,ny=p[A+4]*e+p[B+4]*f+p[C+4]*g,nz=p[A+5]*e+p[B+5]*f+p[C+5]*g
        if(kind===5&&nz<.8){
          const shift=sin(Math.atan2(ny,nx)*42)*.47
          const tmp=nx
          nx-=ny*shift;ny+=tmp*shift
        }
        const norm=1/sqrt(nx*nx+ny*ny+nz*nz)
        nx*=norm;ny*=norm;nz*=norm
        const diff=.56+.18*nz+.37*max(0,-.418*nx-.516*ny+.747*nz)+.047*(-.67*nx-.32*ny+.55*nz)
        const gloss=max((hx*nx+hy*ny+hz*nz)*hl,0)
        const rim=(1-min(1,max(0,s*b*nx+c*b*ny+a*nz)))**3
        seed=seed*16807%2147483647
        const spec=gloss**(kind===2?64:25)*(kind===2?.49:.198)+rim*.159+(seed/2147483647-.5)*.032
        const bounce=max(0,ny)
        red=(red*diff+spec+.042*bounce)*intensity*255;green=(green*diff+spec+.029*bounce)*intensity*255;blue=(blue*diff+spec+.012*bounce)*intensity*255
      }
      pixels[index]=0xff000000|min(255,max(0,red+.5))|(min(255,max(0,green+.5))<<8)|(min(255,max(0,blue+.5))<<16)
    }
  }
  const w=width*r,h=height*r
  const data=new Uint8ClampedArray(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    let red=0,green=0,blue=0
    for(let y=0;y<samples;y++)for(let x=0;x<samples;x++){
      const v=pixels[(j*samples+y)*W+i*samples+x]
      red+=v&255;green+=v>>8&255;blue+=v>>16&255
    }
    const k=(j*w+i)*4,n=samples*samples
    data[k]=red/n;data[k+1]=green/n;data[k+2]=blue/n;data[k+3]=255
  }
  return {data,w,h}
}

export function still(u){
  const {data,w,h}=proof(u,4,2)
  const bytes=new Uint8Array(54+data.length),view=new DataView(bytes.buffer)
  bytes.set([66,77])
  for(const [offset,value] of [[2,bytes.length],[10,54],[14,40],[18,w],[22,-h],[26,1+32*65536]])view.setInt32(offset,value,true)
  for(let k=0;k<data.length;k+=4)bytes.set([data[k+2],data[k+1],data[k],255],54+k)
  return URL.createObjectURL(new Blob([bytes],{type:'image/bmp'}))
}
