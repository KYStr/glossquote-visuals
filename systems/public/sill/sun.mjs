import {studio} from './studio.mjs';
// World-space lighting. The light and camera passes transform the same vertices.
export const shader = /* wgsl */ `
struct View {
  eye: vec4f, look: vec4f, right: vec4f, up: vec4f,
  sun: vec4f, east: vec4f, sky: vec4f
}
@group(0) @binding(0) var<uniform> v: View;
@group(0) @binding(1) var shade: texture_depth_2d;
@group(0) @binding(2) var compare: sampler_comparison;
@group(0) @binding(3) var grain: texture_2d<f32>;
@group(0) @binding(4) var tile: sampler;
@group(0) @binding(5) var indirectMap: texture_2d<f32>;
struct Point {
  @location(4) uv: vec2f,
  @location(0) position: vec3f, @location(1) normal: vec3f,
  @location(2) color: u32, @location(3) finish: f32
}
struct Fragment {
  @location(4) uv: vec2f, @builtin(position) clip: vec4f, @location(0) p: vec3f,
  @location(1) n: vec3f, @location(2) color: vec3f, @location(3) @interpolate(flat) prop: f32
}
fn position(i:Point) -> vec3f {
  var p = i.position;
  if(v.look.w==1. && p.x< -2.41 && (u32(i.finish)==7u || u32(i.finish)==12u)){
    p.x=min(p.x,-3.581);
  }
  if (floor(i.finish)==7. && abs(p.x)>3.56) {
    let w = sin(v.eye.w*1.72+p.x*2.+p.z*.66)+.36*sin(v.eye.w*3.68+p.y*2.);
    p += vec3f(.018,.009,.013)*w*min(2.,p.y);
  }
  return p;
}
fn sunSpace(p:vec3f)->vec3f {
  let a=p-vec3f(0.,1.4,.6);
  return vec3f(dot(a,v.east.xyz)/10.25,dot(a,v.sky.xyz)/6.9,.5-dot(a,v.sun.xyz)/32.);
}
@vertex fn shadow(i:Point)-> @builtin(position) vec4f {
  if(u32(i.finish)==19u || u32(i.finish)==20u){return vec4f(3.,3.,2.,1.);}
  return vec4f(sunSpace(position(i)),1.);
}
@vertex fn room(i:Point)->Fragment{
  var f:Fragment;
  f.uv=i.uv*vec2f(1.,1.33333333);
  f.p=position(i);
  let a=f.p-v.eye.xyz;
  let d=dot(a,v.look.xyz);
  f.clip=vec4f(dot(a,v.right.xyz)*v.right.w,dot(a,v.up.xyz)*v.up.w,1.0009*d-.035,d);
  // A shifted architectural lens keeps the bar in frame while the path remains in the aisle.
  if(v.look.w==1.){f.clip.x-=.302*d;}
  f.n=i.normal;
  f.color=vec3f(f32(i.color>>16u),f32((i.color>>8u)&255u),f32(i.color&255u))/255.;
  f.prop=i.finish;
  return f;
}
fn lit(p:vec3f,n:vec3f)->f32 {
  let q=sunSpace(p+n*.012);
  let uv=q.xy*vec2f(.5,-.5)+.5;
  let d=q.z-.00029;
  if (any(uv<vec2f(.001)) || any(uv>vec2f(.999)) || d<=0.) {return 1.;}
  let radius=v.sun.w*vec2f(1.,1.46)*(1.35+.18*clamp(4.-p.x,0.,8.));
  var light=0.;
  let samples=array<vec2f,9>(vec2f(0.),vec2f(.613,.048),vec2f(-.305,.381),vec2f(.108,-.514),
    vec2f(.654,-.656),vec2f(-.752,-.421),vec2f(.376,.882),vec2f(-.535,.842),vec2f(-.919,.127));
  for (var k=0;k<9;k++){
    light+=textureSampleCompareLevel(shade,compare,uv+samples[k]*radius,d);
  }
  return light/9.;
}
fn noise(q:vec2f)->f32 {
  return textureSampleLevel(grain,tile,(q+.5)/256.,0.).r;
}
fn cloud(q:vec2f)->f32 {
  return .52*noise(q)+.26*noise(q*2.12)+.15*noise(q*4.35)+.07*noise(q*9.12);
}
fn project(p:vec3f,n:vec3f)->vec2f {
  if (abs(n.y)>.67) {return p.xz;}
  return vec2f(select(p.x,p.z,abs(n.x)>.68),p.y);
}
fn boundary(q:vec2f)->vec2f {
  return abs(fract(q+.5)-.5);
}
fn boxDistance(p:vec2f,center:vec2f,half:vec2f)->f32{
  let d=abs(p-center)-half;
  return max(0.,max(d.x,d.y));
}
fn floorAO(p:vec2f)->f32 {
  let a=boxDistance(p,vec2f(-2.735,.94),vec2f(.567,1.76));
  let b=boxDistance(p,vec2f(-1.09,.61),vec2f(.635,.636));
  let c=length(p-vec2f(2.11,.288));
  let d=boxDistance(p,vec2f(.15,-4.872),vec2f(1.27,.86));
  let e=boxDistance(p,vec2f(-2.88,-2.27),vec2f(1.06,.28));
  return (1.-.68*exp(-a*5.6))*(1.-.79*exp(-b*6.6))*(1.-.64*exp(-c*c*4.3))*
    (1.-.43*exp(-d*3.))*(1.-.64*exp(-e*3.));
}
fn ambient(p:vec3f,n:vec3f)->f32{
  let aperture=1.-smoothstep(3.,4.15,abs(p.z-1.25));
  let window=clamp((p.x+4.)*.124,.0,1.);
  var light=.295+.52*window*window*aperture+.07*n.y+.10*n.x;
  let floor=1.-smoothstep(.035,.14,p.y);
  let wall=select(abs(p.z+2.35),4.,p.x > -1.39 && p.x < 1.34);
  let edge=min(min(3.55-p.y,p.x+3.92),min(wall,3.89-p.x));
  light*=1.-.38*exp(-abs(edge)*5.)*select(1.,0.,abs(n.y)<.52 && abs(edge)<.018);
  light*=1.-.53*exp(-abs(p.y)*6.)*(1.-floor);
  if(floor>0.){light*=mix(1.,floorAO(p.xz),floor);}
  if(p.z< -2.53){
    light=.125+.17*smoothstep(-5.7,-2.46,p.z)+.16*exp(-distance(p,vec3f(-1.12,1.65,-6.69)));
    light*=mix(1.,floorAO(p.xz),floor);
  }
  if (p.z>5.1){light=.18+.20*exp(-abs(p.z-5.));}
  if (p.x>3.955) {light=.71+.22*n.y;}
  return max(.045,light);
}
fn grade(rgb:vec3f)->vec3f {
  let x=max(rgb,vec3f(0.));
  let film=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),vec3f(0.),vec3f(1.));
  return sqrt(film)*vec3f(.99,.981,.965)+vec3f(.015,.011,.009);
}
${studio}
@fragment fn surface(i:Fragment)->@location(0) vec4f {
  let p=i.p;
  var n=normalize(i.n);
  let eye=normalize(v.eye.xyz-p);
  let kind=u32(i.prop);
  let seed=fract(i.prop);
  let q=project(p,n);
  let illumination=textureSampleLevel(indirectMap,tile,i.uv,0.).rgb;
  let texel=max(length(dpdx(q)),length(dpdy(q)));
  let fine=1.-smoothstep(.001,.012,texel);
  let grainy=noise(q*524.);
  var base=i.color;
  var gloss=.026;
  var power=27.;
  var ao=1.;
  let lamp=p-vec3f(0.,1.93,-4.84);
  let pitchWidth=fwidth(p.y);
  if(kind==6u && v.look.w<.5){
    let ribs=abs(fract(p.y*36.)-.5);
    let paper=smoothstep(.015,.093+min(.22,pitchWidth*7.),ribs);
    var color=base*(.96+.17*max(0.,1.-abs(lamp.y)*2.)+.043*(grainy-.5));
    if(p.z< -4. && p.z> -5.7){
      color*=.81+.154*paper+.032*noise(p.xy*76.);
      color+=.07*max(0.,dot(n,eye));
    }else if(p.z< -6.){
      color=vec3f(.63,.675,.377)*(.59+.75*cloud(q*6.)+.3*noise(q*18.))+.12;
    }
    return vec4f(color,1.);
  }
  if (kind==1u || kind==2u) {
    var w=q+vec2f(73.57*seed);
    if(kind==2u){w=w.yx;}
    let bend=cloud(w*vec2f(3.7,.63))+.044*sin(w.y*3.6);
    let u=w.x+.133*bend+.0046*noise(w*vec2f(42.,2.3));
    let ring=sin(398.*u+3.9*noise(vec2f(22.*u,w.y*.53)));
    let pore=noise(vec2f(172.*u,w.y*3.8));
    base*=.861+.147*pore+.17*noise(vec2f(34.*u,w.y*.36))+.045*ring*fine+.047*(grainy-.5);
    gloss=.052;
    power=62.;
  }else if (kind==3u || kind==4u || kind==10u){
    let field=cloud(q*2.8)+.34*noise(q*27.)+.16*grainy;
    base*=.85+.205*field;
    if(kind==3u){
      let f=boundary(q/vec2f(1.76,.89));
      let seam=min(f.x*1.76,f.y*.89);
      let tie=length(boundary((q-vec2f(.333,.445))/vec2f(.88,.89))*vec2f(.88,.89));
      let hole=smoothstep(.018,.022+texel,tie);
      let joint=smoothstep(.0002,.0032+texel,seam);
      base*=.975+.06*noise(floor(q/vec2f(1.76,.89)))+.08*(noise(q*vec2f(85.,3.8))-.5);
      ao*=(.38+.62*hole)*(.68+.32*joint)*(1.-.49*smoothstep(.817,.964,noise(q*168.)));
      ao+=.125*(1.-smoothstep(.0,.012,abs(tie-.023)));
    }else if(kind==4u){
      let f=boundary(q/1.51);
      base*=.98+.035*noise(floor(q/1.51));
      ao*=.77+.23*smoothstep(0.,.0016+texel,min(f.x,f.y));
      gloss=.115;power=83.;
    }
  }else if (kind==5u || kind==11u || kind==14u){
    let weave=sin(q.x*1457.)*sin(q.y*1507.);
    base*=.929+.108*grainy+.053*noise(q*55.)+.072*weave*fine;
    if(kind==5u){
      ao*=.68+.32*smoothstep(.23,.6,p.y);
      base+=.062*pow(1.-abs(dot(n,eye)),3.);
    }
    if(kind==14u){gloss=.15;power=51.;}
  }else if(kind==7u){
    if(n.y<0.){n=-n;}
    let light=lit(p,n);
    let leaf=base*base*(.49+light*vec3f(1.7,1.45,.44))*(.74+.32*n.y);
    return vec4f(grade(leaf),1.);
  }else if(kind==8u){
    gloss=.132;power=55.;
    base*=.934+.12*grainy;
  }else if(kind==9u){
    gloss=.256;power=68.;
  }else if(kind==12u || kind==13u){
    base*=.652+.52*cloud(q*18.)+.151*grainy;
  }
  if(v.look.w>.5){return interior(i,base,illumination,q,grainy,fine,texel);}
  let incidence=max(0.,dot(n,v.sun.xyz));
  var visibility=0.;
  if(incidence>.0){visibility=lit(p,n);}
  let halfDir=normalize(eye+v.sun.xyz);
  let shine=pow(max(0.,dot(halfDir,n)),power);
  let key=vec3f(3.48,2.55,1.64)*visibility;
  let sky=mix(vec3f(.992,.734,.553),vec3f(.922,.94,1.008),smoothstep(-.6,4.5,p.x));
  var indirect=sky*ambient(p,n);
  var contact=1.;
  if(i.uv.x>.0001){
    contact=clamp((illumination.r-.015)*1.27,.095,1.);
    let reflected=illumination.b*illumination.b*vec3f(1.54,.984,.596);
    let outdoors=illumination.g*illumination.g*vec3f(.82,.94,1.0);
    let floorBounce=vec3f(.143,.112,.093)*(.9-.27*n.y);
    indirect=(floorBounce+outdoors+reflected)*mix(.54,1.,contact);
    if(p.z>5.1){indirect+=vec3f(.09,.041,.019);}
  }
  let pool=vec3f(1.,.57,.263)*.571/(.53+dot(lamp,lamp))*(.33+max(0.,dot(n,-normalize(lamp))));
  let linear=base*base;
  var radiance=linear*((indirect+pool)*contact+key*incidence*mix(.78,1.,contact))*ao;
  let rim=pow(1.-abs(dot(eye,n)),3.);
  if(kind==8u || kind==14u){
    let r=reflect(-eye,n);
    let glint=smoothstep(.36,.97,r.x)*(1.-smoothstep(.39,.89,abs(r.y)));
    radiance+=vec3f(.98,.821,.686)*(.061*glint+.017*rim);
  }
  radiance+=gloss*(key*incidence*shine+.13*sky*pow(1.-abs(dot(eye,n)),4.));
  if (kind==4u){
    let r=reflect(-eye,n);
    let hit=p+r*(3.89-p.x)/max(.001,r.x);
    let glass=smoothstep(-2.5,-1.56,hit.z)*(1.-smoothstep(4.3,5.,hit.z))*(1.-smoothstep(2.9,3.85,hit.y));
    radiance+=vec3f(.195,.172,.122)*glass*smoothstep(.0,.33,r.x)*floorAO(p.xz);
  }
  let corner=i.clip.xy*vec2f(v.east.w,v.sky.w)-vec2f(.5);
  let vignette=1.-.397*dot(corner,corner);
  return vec4f(grade(radiance*vignette)+.008*(grainy-.5),1.);
}
@fragment fn glass(i:Fragment)->@location(0) vec4f {
  let eye=normalize(v.eye.xyz-i.p);
  let frequency=fwidth(i.p.x);
  if(u32(i.prop)==21u){
    let edge=1.-smoothstep(.005,.024,frequency);
    let phase=6.283185*i.p.x/.027;
    let rib=sin(phase)*edge;
    let glint=pow(.5+.5*cos(phase-.756),9.)*edge;
    let light=smoothstep(-.01,.19,-eye.x);
    let tint=mix(vec3f(.469,.568,.57),vec3f(.941,.927,.82),.49+.184*rib+.207*sin(i.p.y*3.14));
    return vec4f(tint+glint*.227,.486+.219*glint+.077*light);
  }
  if(u32(i.prop)==25u) {
    let fold=sin(i.p.x*39.+.458*sin(i.p.y*2.21));
    let thread=cos(i.p.y*644.)*.036;
    return vec4f(vec3f(.987,.96,.903)*(.962+.039*fold+thread),.339+.118*fold);
  }
  let sheen=pow(1.-abs(dot(eye,normalize(i.n))),3.);
  return vec4f(.81,.878,.82,.021+.117*sheen);
}
`;
