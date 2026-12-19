const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const field=[
  [.504,.195],[.943,.164],[.605,.122],[.364,.135],[.859,.088],[.193,.1],[.062,.161],
  [.414,.073],[.556,.055],[.802,.051],[.276,.07],[.116,.048],[.984,.062],[.651,.065],
  [.457,.043],[.323,.036],[.226,.052],[.897,.043],[.026,.067],[.157,.067],
  [.688,.036],[.771,.086],[.084,.029],[.575,.031],[.461,.093],[.397,.043],
  [.528,.084],[.299,.039],[.71,.055],[.844,.035],[.634,.033],[.956,.044],
  [.245,.032],[.822,.061],[.373,.029],[.043,.035],[.48,.025],[.747,.033],[.878,.028]
]
// Height units in screen space. Zoom retreats continuously from the rotating hub.
export function shot(aspect,time,angle,wind,number){
  const phone=1-ease((aspect-.71)/.52)
  const pull=1-ease((time-.12)/2.42)
  const sway=Math.sin(time*.27)
  const yaw=.49+(wind-8)*.054+.085*sway+.43*pull
  const h=.535-.128*phone+.108*pull
  const size=(.482-.195*phone)*Math.min(1,Math.sqrt(aspect/.48))
  const scale=size*(1+pull*(4.55-.88*phone))
  const cy=.344-.092*phone+.036*pull+.004*sway
  const cx=.752-.127*phone-.094*pull+.006*Math.sin(time*.31)
  const boat=.591-.31*phone-.015*Math.sin(time*.33)
  const skyW=Math.max(1.19,.96/aspect)*(1+.34*pull)
  const skyH=(1.07-.47*phone)*(1+.34*pull)
  const camera=[aspect,h,skyW,skyH,time,boat,cx,cy,scale,pull,wind,phone]
  const sites=[cx,cy,scale,Math.min(.84,scale*.69),yaw,angle,0,.08]
  for(const [i,[x,s]] of field.slice(0,number-1).entries()){
    const z=s*(1-.51*phone)*(1+.42*pull)
    const across=x+(x-.66)*.56*pull
    sites.push(across,h-z*.403,z,z*.64,yaw-.06*Math.sin(i),angle*(.965+.032*Math.sin(i*8))+i*2.48,.09+.41*(1-z/.29),.45+.44*(1-z/.29))
  }
  return {camera,sites}
}
export const angularSpeed=wind=>.092*wind
export const openingAngle=3.46
