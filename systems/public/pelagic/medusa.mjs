// Mesh coordinates are relative to the relaxed bell radius. Positive Z faces the visitor.
export const program = /* wgsl */`
struct Frame {
  size: vec2f, t: f32, portrait: f32,
  offset: vec2f, trail: vec2f,
  late: vec2f, turn: f32, density: f32
}
@group(0) @binding(0) var<uniform> f: Frame;
@group(0) @binding(1) var grain: texture_2d<f32>;
@group(0) @binding(2) var tex: sampler;
const tau = 6.283185307;
fn sat(a: f32) -> f32 {return clamp(a,0.,1.);}
fn spin(p: vec2f, a: f32) -> vec2f {
  let s=sin(a); let c=cos(a);
  return vec2f(p.x*c-p.y*s,p.x*s+p.y*c);
}
fn hash(x:f32)->f32 {return fract(sin(x*76.924+2.1)*14371.91);}
fn noise(p:vec2f) -> vec4f {return textureSampleLevel(grain,tex,p,0.);}
struct Vary {
  @builtin(position) p: vec4f,
  @location(0) uv: vec2f,
  @location(1) xyz: vec3f,
  @location(2) @interpolate(flat) kind: f32,
  @location(3) @interpolate(flat) seed: f32,
  @location(4) @interpolate(flat) depth: f32,
  @location(5) val: f32,
  @location(6) scale: f32
}
// A quick squeeze followed by the slower refill of the subumbrellar cavity.
fn pump(t:f32)->f32 {
  let x=fract(t/3.36)*3.36;
  return smoothstep(0.,.92,x)*(1.-smoothstep(.92,2.65,x));
}
fn bell(a:f32,v:f32,t:f32,s:f32)->vec3f {
  let lat = v*(1.61+.22*s);
  let folds = .57*sin(a*8.+.22*sin(3.*a)+.4*t)+.3*cos(a*16.+.2)+.13*sin(32.*a);
  let edge = pow(v,5.);
  let lip = edge * (.018*cos(24.*a)+.008*sin(48.*a+.4*t)+.004*sin(a*96.+t));
  let radius = sin(lat)*(1.-s*(.166+.164*edge)+(.009+.038*v*v)*folds+.015*cos(3.*a+v+t*.5)) + lip*.4;
  let y=.19-(.83+s*.20)*cos(lat) + .047*edge*folds + lip + v*v*(.032*sin(5.*a+t)+.036*cos(2.*a-t*1.4));
  return vec3f(radius*cos(a), y, radius*sin(a));
}
@vertex fn swim(@location(0) x:vec4f, @builtin(instance_index) instance:u32)->Vary {
  let u=x.x; let v=x.y; let kind=x.z; let i=x.w;
  let m=f.portrait;
  let h=f.size.y;
  let w=f.size.x;
  let id=f32(instance);
  let t=f.t*(1.+id*.095)+id*4.91;
  let pulse=pump(t);
  let close=pump(t-.13);
  let phase=t*tau/3.36;
  let advance=.5-.5*cos(phase-.53-.26*sin(phase));
  var center=mix(vec2f(.714,.435),vec2f(.582,.289),m);
  var tilt=.48+.105*sin(.84*t)+.06*sin(.28*t+1.);
  var radius=mix(min(w*.227,h*.374),min(w*.414,h*.215),m);
  var depth=1.;
  if(instance==1u){
    radius *= .295;
    center=mix(vec2f(.424,.215),vec2f(.117,.389),m);
    tilt=-.31+.22*sin(.72*t);
    depth=.455;
  }
  if(instance==2u){
    radius*=.405;
    center=mix(vec2f(.961,.799),vec2f(.965,.534),m);
    tilt=-.38+.22*sin(.65*t);
    depth=.52;
  }
  if(instance==3u){
    radius*=.155;
    center=mix(vec2f(.351,.348),vec2f(.225,.146),m);
    tilt=.65+.19*sin(.67*t);
    depth=.283;
  }
  if(instance==4u){
    radius*=.182;
    center=mix(vec2f(.833,.893),vec2f(.86,.642),m);
    tilt=.4+.3*sin(.81*t);
    depth=.245;
  }
  let heading=tilt+f.turn*depth;
  let pitch=.315+.096*sin(.72*t+.42);
  let r=hash(i+3.13); let q=hash(i+6.77);
  var xyz=vec3f(0.);
  var val=1.;
  var drag=0.;
  var width=0.;
  // Subumbrella, folded margin and outer exumbrella.
  if(kind<2.5){
    let a=u*tau;
    let b=bell(a,v,t,close);
    xyz=b;
    if(kind==1.) {
      xyz=b*vec3f(.919,.78,.919)+vec3f(0.,.058,0.);
    } else if(kind==2.) {
      let foot=bell(a,1.,t,close);
      let flutes=sin(144.*a+t+sin(12.*a));
      xyz=foot+vec3f(cos(a)*(.007-.028*v+.012*flutes*v),(.028+.014*cos(24.*a)+.011*flutes)*v,sin(a)*(.007-.028*v+.012*flutes*v));
    }
  } else if(kind==3.) {
    // Four horseshoe-shaped gonads seated in the gastric cavity.
    let arc=(u-.5)*5.43;
    let a=i*tau*.25+.2+.11*sin(.41*t);
    let b=v*tau;
    let rr=.164+(.044+.012*sin(arc*22.+t))*cos(b);
    let ring=spin(vec2f(.30+rr*cos(arc),rr*sin(arc)),a);
    xyz=vec3f(ring.x,-.235+.084*sin(b)+.10*cos(arc)+.015*cos(40.*arc)-.19*close,ring.y);
  } else if(kind==4.) {
    // Each oral arm is a twisting pleated membrane. The free margins ruffle
    // more rapidly than the load-bearing central rib.
    let d=v*(1.45+.92*q);
    let a=i*1.5707963+.61 + .66*sin(d*3.1+i+.7*t)-.47*d;
    let side=u*2.-1.;
    let edge=abs(side);
    let phase1=d*15.-t*2.+i*4.71+side*.9;
    let phase2=d*42.+sin(phase1)*2.3+i*6.2+side*1.55-t*2.2;
    let phase3=d*115.+sin(phase2)*1.8+side*3.-t*2.;
    let frill=(.068*sin(phase1)+.045*sin(phase2)*edge+.015*sin(phase3)*edge*edge);
    let spread=.138+.099*sin(3.*d+.9*i-.6*t)+d*.091+.05*sin(6.*d+i-t);
    let ribbon=spin(vec2f(side*(.164+.031*cos(phase1))+.06*sin(phase1)+.034*edge*sin(phase2),frill*(.28+1.64*edge)),a+2.3*d+1.32*sin(3.*d-t));
    let p=spread*vec2f(cos(a),sin(a))+ribbon*(1.-pow(v,3.))*(1.-.17*close);
    xyz=vec3f(p.x,d-.235+.024*edge*sin(phase2)+.019*sin(phase1)*edge-.21*pump(t-.47*d)+.135*d*close,p.y);
    val=frill;
    drag=d;
  } else {
    // Slightly different lengths and drag coefficients keep each filament independent.
    let a=i*2.399963+.28*sin(i*4.322);
    let anchor=bell(a,1.,t,close);
    let len=select(1.07+3.04*q,.084+.263*q,kind==6.);
    let d=v*len;
    let delay=t-.54*d;
    let sway=(1.-exp(-2.2*d));
    let curl=.093*sin(d*5.8+t*-.96+i*4.2)+.023*sin(d*11.1-1.85*t+q*19.);
    let advect=pump(delay);
    let dist=(1.-.22*advect)*(1.-.32*sway)+sway*(.18*sin(d*2.9+i-.94*t)+.26*r+curl);
    let base=mix(anchor.xz,dist*vec2f(cos(a),sin(a)),sway);
    xyz=vec3f(base.x+sway*(.125*sin(d*3.-t+q*12.)+.031*cos(9.2*d-.9*t+i)),anchor.y+d+.21*(advect-close)*sway,base.y+.19*sin(i+2.6*d-.6*t)*sway);
    width=(.0021+.0058*r*r)*(1.-.79*v)*(1.+.21*sin(d*27.+i));
    if(kind==6.){width*=.6;}
    val=width;
    drag=d;
  }
  let lag=smoothstep(0.,2.6,drag);
  xyz.x+=drag*(-.095+.216*sin(1.9*drag-t*1.24)+.065*sin(4.1*drag-t*.82))+.19*lag*sin(t*.84-2.2*drag);
  let yz=spin(xyz.yz,pitch);
  let rot=spin(vec2f(xyz.x,yz.x),heading);
  var xy=rot*(1.+.049*yz.y);
  // Orient the filament strip perpendicular to the direction of motion.
  let px=max(1.,radius);
  xy+=spin(vec2f(select(0.,(2.*u-1.)*max(1.41/px,width),kind>=5.),0.),heading);
  let propel=spin(vec2f(.077*sin(.74*t-.51),.108-.337*advance+.047*sin(.89*t)),tilt);
  let follow=mix(mix(f.offset,f.trail,smoothstep(0.,1.4,drag)),f.late,smoothstep(1.4,3.,drag));
  let pixel=center*f.size+radius*(xy+propel+follow*depth);
  var out:Vary;
  out.p=vec4f((pixel/f.size*2.-1.)*vec2f(1.,-1.),0.,1.);
  out.uv=x.xy;
  out.xyz=vec3f(rot,yz.y);
  out.kind=kind;
  out.seed=i;
  out.depth=depth;
  out.val=val;
  out.scale=radius;
  return out;
}

fn line(a:f32,size:f32)->f32 {
  let w=max(fwidth(a),.0001);
  return (1.-smoothstep(size,size+w,abs(fract(a+.5)-.5)))*sat(size*2.6/w);
}
@fragment fn tissue(in:Vary)->@location(0) vec4f {
  let k=in.kind; let u=in.uv.x; let v=in.uv.y;
  let p=in.xyz; let z=p.z;
  let n=normalize(cross(dpdx(p),dpdy(p))+vec3f(1e-10));
  let face=abs(n.z);
  let edge=pow(1.-face,2.15);
  let light=abs(dot(n,vec3f(.45,-.75,.48)));
  let shadow=sat(.52+.62*z);
  let a=u*tau;
  let section=u*16.+.072*sin(v*6.+sin(3.*a));
  let fan=abs(fract(section+.5)-.5);
  let freckles=noise(vec2f(u*5.,v*1.42));
  let veins=noise(vec2f(u*3.,v*.47));
  let rib=line(section,.014);
  let capillary=line(section*5.+veins.y*.17,.025);
  let split=line(section*2.+.154*sin(v*16.+a*4.),.013);
  let shimmer=line(v*255.,.07);
  var rgb=vec3f(0.);
  var alpha=0.;
  if(k<1.5){
    let stripe=smoothstep(.34,.495,fan+.088*sin(v*7.+a*8.)-.035*veins.y);
    let wave=.5+.5*cos(section*tau);
    let streak=capillary*.29+rib+split*.32;
    let lip=exp(-65.*abs(1.-v))+.38*exp(-68.*abs(v-.953));
    let grainy=freckles.x*.084+veins.y*.16;
    let thread=smoothstep(.31,.78,v)*(.36*stripe+streak);
    let back=sat(.36+light*.3+edge*.8-.42*z);
    let spec=pow(light,21.)*.37+pow(light,85.)*.82;
    let stars=smoothstep(.82,.98,freckles.z)*(.65+veins.z*.48);
    let spot=(.18+stars)*smoothstep(.48,.81,v);
    let ivory=vec3f(1.29,1.18,.92);
    let coral=vec3f(1.14,.18,.032);
    let grape=vec3f(.24,.032,.26);
    let sky=vec3f(.155,.61,1.14);
    let sep=sat(.02+.84*back+.63*stripe+.23*wave-.43*v-.59*z);
    rgb=mix(grape,coral,sep)*(.6+.32*wave+grainy);
    rgb+=ivory*(.05*wave+thread*.62+.84*edge+.59*spec+1.29*lip+.52*spot+.13*grainy);
    rgb+=sky*(.073+edge*1.05+spec*.65)*(.7+.35*cos(a*3.+v*4.));
    alpha=.115+.225*back+.23*stripe+.24*thread+.51*edge+.49*lip+.14*wave+.31*spec+stars*.26;
    if(k==1.){
      rgb=mix(rgb,vec3f(1.3,.33,.095),.45)+ivory*(.39*streak+.48*lip);
      alpha*=.58;
    }
  } else if(k==2.){
    rgb=mix(vec3f(1.12,.27,.12),vec3f(1.65,1.36,.92),(.5+.5*cos(a*144.))*(1.-.55*v));
    alpha=(1.-.61*v)*.93;
  } else if(k==3.){
    rgb=mix(vec3f(1.,.28,.02),vec3f(1.48,1.22,.43),edge+light*.65)+.25*freckles.y;
    alpha=.56;
  } else if(k==4.){
    let lace=pow(abs(u*2.-1.),2.);
    let g=noise(vec2f(u*.31,v*1.31));
    let rim=smoothstep(.80,.973,lace);
    let bright=.37*edge+.19*g.x+.105*g.z+.27*light*light+.6*rim+.15*shimmer*lace;
    let core=exp(-20.*abs(u-.5));
    let tissue=mix(vec3f(.36,.038,.18),vec3f(1.36,.46,.133),sat(.29+.5*light+.82*in.val+.28*g.y));
    rgb=tissue*(.52+.48*shadow)+vec3f(.82,1.,1.07)*bright*(.56+.59*shadow)+vec3f(.87,.52,.34)*core;
    rgb=mix(rgb,rgb.bgr*vec3f(.95,.94,1.24),.48*smoothstep(.42,1.,v));
    alpha=(.355+.49*lace+.26*core+.2*edge)*(.92-.22*v)*(1.-smoothstep(.92,1.,v));
  } else {
    let lum=.5+.5*sin(in.seed*14.31);
    rgb=mix(vec3f(.41,.66,1.28),vec3f(1.48,.56,.29),lum)+vec3f(.37)*(.59+.41*cos(v*74.+in.seed));
    alpha=(1.-smoothstep(.08,1.,abs(2.*u-1.)))*sat(in.val*in.scale*1.25)*(.46+.51*shadow)*(1.-v*v);
  }
  // Water absorbs the longer wavelengths first.
  let depth=in.depth;
  let col=mix(vec3f(.13,.54,1.)*dot(rgb,vec3f(.47,.39,.26)),rgb,smoothstep(.39,1.,depth));
  let opacity=sat(alpha)*(.48+.52*depth);
  return vec4f(col*opacity*depth*vec3f(.90,.79,.87),opacity*depth*.975);
}
`;

export function anatomy(detail) {
  const vertices=[], indices=[];
  const add=(kind,seed,w,h,start=0,end=1) => {
    const base=vertices.length/4;
    for(let y=0;y<=h;y++) for(let x=0;x<=w;x++) {
      vertices.push(start+(end-start)*x/w,y/h,kind,seed);
      if(x&&y) {
        const n=base+y*(w+1)+x;
        indices.push(n-w-2,n-w-1,n,n-w-2,n,n-1);
      }
    }
  };
  const count=detail?69:26;
  function hairs(front) {
    for(let i=0;i<count;i++) {
      if((Math.sin(i*2.399963+.28*Math.sin(i*4.322))>0)===front) add(5,i,2,detail?137:58);
    }
    if(detail) for(let i=count;i<241;i++) {
      if((Math.sin(i*2.399963+.28*Math.sin(i*4.322))>0)===front) add(6,i,2,12);
    }
  }
  function shell(start,end){
    add(1,0,detail?144:48,detail?32:15,start,end);
    add(0,0,detail?288:72,detail?58:23,start,end);
    add(2,0,detail?384:92,3,start,end);
  }
  shell(.5,1); hairs(false);
  for(let i=0;i<4;i++) add(3,i,detail?80:24,detail?12:5);
  for(const i of [3,2,0,1]) add(4,i,detail?27:9,detail?354:89);
  hairs(true); shell(0,.5);
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)};
}
