import {stands} from './gallery.mjs'

const {sin,cos,atan2,hypot,min,max}=Math
export const clamp=(v,a,b)=>min(b,max(a,v))
const unit=v=>v.map(x=>x/hypot(...v))
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
export function pose(index,ratio,opening=false,height=900) {
  const phone=ratio*height<=640&&ratio<1.12
  const portrait=ratio<1.04||phone,compact=!portrait&&ratio<1.57
  const reserve=phone?min(106,max(0,(index===3?310:292)-.37*height)):0
  const [x,z]=stands[index]
  // Radius, azimuth, eye level and point of focus for each piece.
  const [r,az,y,target]=opening?[3.31,-.22,1.34,.49]:[
    [2.02,.135,1.05,.39],
    [1.68,-.44,1.06,.298],
    [3.05,-.54,1.19,.54],
    [2.97,.505,1.29,.986]
  ][index]
  const scale=portrait ? [1.02,1,1.27,1.075][index] : 1
  const dx=sin(az)*r*scale,dz=cos(az)*r*scale
  return {x:x+dx,y,z:z+dz,yaw:-az,pitch:atan2(target-y,r*scale),
    shiftX:portrait?0:compact?.285:.178,shiftY:portrait?.194+2*reserve/height:.006,
    tan:max(.475,(compact?.665:portrait?.365:.635)/ratio,phone?(index===3?.354:.277)*height/(height-269):0)*(index===3&&portrait?1.19:1)}
}
export function view(cam,t,w,h) {
  const {x,y,z,yaw,pitch,tan,shiftX,shiftY}=cam
  const forward=[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)]
  const right=[cos(yaw),0,sin(yaw)]
  const sun=unit([-1,.548+.042*sin(t*.34),.232+.078*sin(t*.287)])
  const east=unit(cross([0,1,0],sun))
  return new Float32Array([x,y,z,t,...forward,shiftX,...right,h/(tan*w),...cross(right,forward),1/tan,
    ...sun,shiftY,...east,1/w,...cross(sun,east),1/h])
}
export function grain() {
  const bytes=new Uint8Array(65536)
  let x=831
  for(let i=0;i<bytes.length;i++){
    x=(Math.imul(x,1664525)+1013904223)>>>0
    bytes[i]=x>>>24
  }
  return bytes
}
