// Coordinates in model space. Z recedes into the valley and Y is elevation.
// The same cubic trail is sampled for the surface decal, the pins and the profiles.
export const stops = [8, 20, 33]
const trail = [
  [-1.23,-3.43],[-1.14,-3.16],[-.82,-3.08],[-.95,-2.91],[-.81,-2.73],
  [-.39,-2.62],[-.24,-2.44],[-.48,-2.26],[-.44,-1.99],
  [-.12,-1.83],[.22,-1.84],[.42,-1.7],[.27,-1.57],[.02,-1.42],
  [.1,-1.28],[.44,-1.21],[.67,-1.02],[.55,-.9],[.84,-.71],[.8,-.42],[.96,-.16],
  [.74,.05],[.59,.04],[.39,.19],[.53,.39],[.26,.52],
  [-.08,.59],[-.34,.76],[-.19,.87],[.01,.89],[.17,1.04],
  [.02,1.25],[.18,1.43],[.14,1.63]
]
export const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(n,max))
export const mix=(a,b,t)=>a+(b-a)*t
export const smooth=x=>x*x*(3-2*x)
export function track(u){
  const n=Math.floor(u), t=u-n
  return [0,1].map(k=>{
    const a=trail[Math.max(0,n-1)][k],b=trail[n][k],c=trail[Math.min(n+1,33)][k],d=trail[Math.min(n+2,33)][k]
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
  })
}

function randomGrid(){
  let seed=137
  const v=new Float32Array(65536)
  for(let i=0;i<v.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    v[i]=seed/2147483648-1
  }
  return v
}
const values=randomGrid()
function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=smooth(x-i),v=smooth(z-j)
  const p=(i+j*367)&65535
  return mix(mix(values[p],values[(p+1)&65535],u),mix(values[(p+367)&65535],values[(p+368)&65535],u),v)
}
const spurs=[
 // An ascending central arête, two cirques and overlapping ridges in the distance.
 [.12,1.68,2.42,.73,.72],[-.24,.85,1.69,.70,.55],[.48,.39,1.45,.52,.96],
 [.94,-.1,1.49,.71,.39],[.59,-.84,1.18,.62,.5],[.0,-1.5,.98,.52,.62],
 [-.48,-1.96,.86,.53,.46],[-.62,-2.73,.67,.49,.48],[-1.3,-3.26,.60,.47,.54],
 [-1.89,1.86,1.48,.62,.56],[-2.22,2.4,1.53,.64,.6],[-3.73,.38,1.63,.49,.75],
 [2.72,2.1,1.42,.66,.46],[3.65,.32,1.74,.54,.80],[2.53,-2.5,1.19,.48,.6],
 [-3.03,-2.45,1.27,.56,.63],[-2.6,-3.63,1.54,.59,.45],
 [-1.04,4.93,1.86,.70,.5],[1.28,6.01,1.67,.48,.68],[5.2,6.32,2.5,.63,.62],
 [-6.32,5.27,2.76,.68,.47]
]
const levels=[
  .32,.365,.369,.44,.54,.58,.64,.69,.793,.82,.868,.928,.973,.944,
  .975,1.06,1.12,1.24,1.322,1.4,1.508,1.524,1.484,1.55,1.609,1.675,
  1.718,1.796,1.86,1.97,2.037,2.102,2.23,2.358
]
function relief(x,z) {
  const far=clamp((z-2)*.25), edge=clamp((Math.abs(x)-2)*.35)
  const q=.53*noise(x*.69+73,z*.72)+.16*noise(x*2.4,z*2.5)
  const r=.56*noise(z*.76,x*.64+15)+.2*noise(z*2.4,x*2.35+1)
  const u=x+q*.41, v=z+r*.34
  let h=-.42+Math.max(far,edge)*(1.58+.68*noise(u*.4,v*.55))
  for(let i=0;i<spurs.length;i++){
    const m=spurs[i],a=(u-m[0])*m[3],b=(v-m[1])*m[4]
    const y=m[2]-Math.sqrt(a*a+b*b+.0008)
    h=Math.max(h,y)+.018*clamp(1-Math.abs(h-y)*7)**2
  }
  // Warped ridged multifractal. The warp and octave rotation break up cone-shaped slopes.
  let a=u*1.41,b=v*1.34,amp=.246+far*.017+edge*.027, detail=0
  for(let k=0;k<7;k++){
    const l=noise(a,b)
    detail+=(.345-Math.sqrt(l*l+.0008))*amp
    const next=a*1.76-b*1.04+l*.26+7.5
    b=b*1.76+a*1.04+4.72;a=next;amp*=.512
  }
  const raw=h+detail+q*.12+r*.1
  if(z>2.4||z< -4||Math.abs(x)>1.8)return raw
  // A rounded, walkable saddle with gentler crossfall along each switchback.
  let sum=0, weight=0, nearest=1
  for(let i=0;i<trail.length;i++){
    const dx=trail[i][0]-x,dz=trail[i][1]-z
    const d=dx*dx+dz*dz
    if(d>.42)continue
    const w=1/(.036+d)**2
    nearest=Math.min(nearest,d)
    weight+=w
    sum+=levels[i]*w
  }
  if(!weight)return raw
  return mix(raw,sum/weight+.13*detail,.915*Math.exp(-nearest*11.6))
}
const NX=449,NZ=353
function axis(n,tight,width,spread){
  return Float32Array.from({length:n},(_,i)=>{
    const x=i/(n-1)*2-1
    return width*x+Math.sign(x)*Math.pow(Math.max(0,(Math.abs(x)-tight)/(1-tight)),2)*spread
  })
}
const xx=axis(NX,.64,5.4,48),zz=axis(NZ,.59,4.85,42)
function locate(table,x) {
  let l=0,h=table.length-1
  while(l+1<h){
    const m=(l+h)>>1
    if(table[m]>x)h=m
    else l=m
  }
  return [l,(x-table[l])/(table[h]-table[l])]
}
export function terrain(){
  // A compact regular patch with increasingly long cells out to the far ridgelines.
  const heights=new Float32Array(NX*NZ)
  const vertices=new Float32Array(heights.length*8)
  const indices=new Uint32Array((NX-1)*(NZ-1)*6)
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++)heights[j*NX+i]=relief(xx[i],zz[j])
  let k=0
  for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
    const n=j*NX+i,p=n*8,x=xx[i],z=zz[j],y=heights[n]
    const a=Math.max(0,i-1),b=Math.min(i+1,NX-1),c=Math.max(0,j-1),d=Math.min(j+1,NZ-1)
    vertices[p]=x;vertices[p+1]=i===0||j===0||i===NX-1||j===NZ-1?60:y;vertices[p+2]=z
    vertices[p+3]=(heights[j*NX+a]-heights[j*NX+b])/(xx[b]-xx[a])
    vertices[p+4]=(heights[c*NX+i]-heights[d*NX+i])/(zz[d]-zz[c])
    // Solar horizons, measured from the actual height field on the two opposing slopes.
    let morning=-2,evening=-2,ao=0
    for(let t=1;t<176;t+=1+(t>>3)){
      const l=Math.max(i-t,0),r=Math.min(i+t,NX-1),f=Math.min(j+(t>>1),NZ-1)
      const dz=zz[f]-z
      const ml=(heights[f*NX+l]-y)/Math.sqrt((xx[l]-x)**2+dz*dz+.0001)
      const mr=(heights[f*NX+r]-y)/Math.sqrt((xx[r]-x)**2+dz*dz+.0001)
      morning=Math.max(morning,ml)
      evening=Math.max(evening,mr)
      if(t===8||t===19)ao+=clamp(.5*(ml+mr),-.5,.5)
    }
    vertices[p+5]=morning;vertices[p+6]=evening;vertices[p+7]=ao
    if(i<NX-1&&j<NZ-1){
      indices[k++]=n;indices[k++]=n+1;indices[k++]=n+NX
      indices[k++]=n+1;indices[k++]=n+NX+1;indices[k++]=n+NX
    }
  }
  function at(x,z){
    const [i,u]=locate(xx,x),[j,v]=locate(zz,z)
    const n=j*NX+i, h=heights
    // Match the exact split of each quad, including at the base of a marker.
    return u+v<=1?h[n]*(1-u-v)+h[n+1]*u+h[n+NX]*v:
      h[n+1+NX]*(u+v-1)+h[n+1]*(1-v)+h[n+NX]*(1-u)
  }
  return {vertices,indices,at}
}

// A narrow distance field around the trail. Bilinear sampling avoids faceting
// and keeps the route in the depth-tested terrain pass at every camera angle.
export function imprint(){
  const size=1024, scale=size/6, pixels=new Uint8Array(size*size*2)
  for(let i=0;i<pixels.length;i+=2)pixels[i]=255
  let [x,z]=track(0)
  for(let i=1;i<=33*18;i++){
    const [a,b]=track(i/18)
    const X=(x+3)*scale-.5,Y=(z+3.75)*scale-.5,dx=(a-x)*scale,dy=(b-z)*scale
    const norm=1/(dx*dx+dy*dy)
    for(let j=Math.floor(Y)-16;j<=Y+16;j++)for(let k=Math.floor(X)-16;k<=X+16;k++){
      const t=clamp(((k-X)*dx+(j-Y)*dy)*norm)
      const dist=Math.sqrt((k-X-t*dx)**2+(j-Y-t*dy)**2)*20
      const p=(j*size+k)*2
      if(dist<pixels[p]){
        pixels[p]=Math.round(dist)
        pixels[p+1]=Math.round((i-1+t)/(33*18)*255)
      }
    }
    x=a;z=b
  }
  return pixels
}
export function weather(){
  const size=512
  const pixels=new Uint8Array(size*size*4)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    let a=0,amp=.82
    for(let k=5;k<=320;k*=2){
      const x=i*k/size,z=j*k/size,ix=Math.floor(x),iz=Math.floor(z)
      const val=(u,v)=>values[((u%k)+367*(v%k)+421*k)&65535]
      const u=smooth(x-ix)
      a+=amp*mix(mix(val(ix,iz),val(ix+1,iz),u),mix(val(ix,iz+1),val(ix+1,iz+1),u),smooth(z-iz))
      amp*=.51
    }
    const p=(j*size+i)*4
    pixels[p]=255*clamp(.5+a*.47)
    pixels[p+1]=128+127*values[(j*size+i+(j>>7)*341)&65535]
    pixels[p+2]=128+127*values[(j+size*i+(i>>7)*457)&65535]
    pixels[p+3]=255
  }
  return pixels
}

export function camera(aspect,time,angle=0,zoom=1,fly=1,dusk=0,cssHeight=900){
  const tall=aspect<1.08
  const yaw=angle-.23*(1-fly)+.035*Math.sin(time*.25)
  const pitch=(tall?.355:.345)+.26*(1-fly)+.009*Math.sin(time*.41)
  const range=(7.16+3.75*(1-fly))/zoom
  const f=tall?Math.min(1.08,.84*Math.pow(aspect/.46,.63)):Math.min(1.26,aspect*.85)
  const cx=tall?.465:.623, cy=tall?.366:.523
  return [Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch),
    cx,cy,f,aspect,range,time,dusk,cssHeight]
}
export function project([x,y,z],view){
  const [c,s,k,l,cx,cy,f,aspect,range]=view
  const depth=x*s+z*c
  const scale=f/(range+depth*k-(y-1)*l)
  return [cx+(x*c-z*s)*scale/aspect,cy-((y-1)*k+depth*l)*scale]
}
