import {classic} from './collection.mjs'
const {sin,cos,PI,exp}=Math
const clamp=v=>Math.max(0,Math.min(1,v))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const blend=(x,y,t)=>x+(y-x)*t
export const width=8.08,height=6.74
export const tilt=.835,slant=Math.sqrt(1-tilt*tilt)
function transform(x,y,z,angle,roll,scale,shadow=1){
  const c=scale*cos(angle),s=scale*sin(angle),u=cos(roll),v=sin(roll)
  return [c,s,0,0,-s*u,c*u,scale*v,0,s*v,-c*v,scale*u,0,x,y,z,shadow]
}
export function project(m,x,y,z){
  const a=m[0]*x+m[4]*y+m[8]*z+m[12]
  const b=m[1]*x+m[5]*y+m[9]*z+m[13]
  const c=m[2]*x+m[6]*y+m[10]*z+m[14]
  return [a,b*tilt-c*slant,c*tilt+b*slant]
}
// The artwork, button centres, and offline pack shots use the same transforms.
// A matrix's last scalar is the amount of contact shadow in its paper cup.
export function stage({time=4,box=classic,lifts=[],flips=[],still=false}={}){
  const clock=still?0:time
  const focus=Math.max(0,...lifts),scale=1-.318*focus
  const angle=blend(-.286+.029*sin(clock*.83),-.116,focus)
  const c=cos(angle),s=sin(angle)
  const y=focus*1.304,z=-.68*scale
  const base=transform(0,y,z,angle,0,scale)
  const slide=ease((time-.075)/.975)
  const back=-1.67-10.1*slide
  const lid=transform(-s*back,c*back,z+1.85+.23*sin(slide*PI),angle-.08*slide,0,scale)
  const models=[base,lid],centres=[]
  const draws=[['ground',0],['case',0]]
  if(slide<1)draws.push(['lid',1])
  for(let i=0;i<6;i++){
    const lift=lifts[i]||0,flip=flips[i]||0
    const n=[2,1,3,-1,-1,0][i]
    const falling=n<0?2:(time-[1.24,1.05,1.47,0,0,.31][i])/.69
    const drop=12.7*(1-clamp(falling)**2)
    const bounce=falling>1&&falling<1.46?.132*absSin((falling-1)*PI/.46):0
    const cx=(i%3-1)*2,cy=i<3?-1:1
    const bx=scale*(cx*c-cy*s),by=y+scale*(cx*s+cy*c)
    const r=blend(scale,1.38,lift)
    const yaw=blend(angle+[.16,.008,-.14,-.025,.115,-.13][i]-.37*(1-clamp(falling)),.23*sin(clock*1.55),lift)
    const roll=lift*(flip*(PI-Math.acos(tilt))-(1-flip)*.37)+.36*(1-clamp(falling))
    const centreY=blend(by,-1.93*tilt+slant*3.4,lift)
    const centreZ=blend(z+scale*(.827+drop+bounce),1.93*slant+tilt*3.4,lift)
    const m=transform(0,0,centreZ-r*cos(roll)*.58+sin(PI*lift)*1.41,
      yaw,roll,r,(1-lift)*exp(-1.8*(drop+bounce)))
    // Rotate about the piece's centre of mass, preserving contact at rest.
    m[13]=centreY-m[9]*.58
    m[12]=bx*(1-lift)-m[8]*.58
    models.push(m)
    centres.push(project(m,0,0,.76))
    if(falling>=0)draws.push([classic.indexOf(box[i]),i+2])
  }
  return {models,draws,centres,params:[width,height,clock,slide]}
}
const absSin=x=>Math.abs(sin(x))
export function portrait(i,cut=false){
  const m=transform(0,0,0,-.16,cut?(PI-Math.acos(tilt)):.01,1)
  for(let j=0;j<3;j++)m[12+j]=-m[8+j]*.58
  return {models:[m],draws:[[i,0]],params:[2.4,2.4,0,1]}
}
