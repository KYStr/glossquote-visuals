// Linear loft geometry, screen-space film response and two broad studio reflectors.
export const shader = /* wgsl */ `
struct View {
  // cos(yaw), sin(yaw), cos(pitch), sin(pitch)
  camera: vec4f,
  // clip units per pitch, centre of frame in clip units
  scale: vec4f,
  scene: vec4f,
  colors: array<vec4f, 11>,
  // cap height, stem travel, glow, unused
  switches: array<vec4f, 68>
}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var letters: texture_2d<f32>;
@group(0) @binding(2) var ink: sampler;
struct Varying {
  @builtin(position) p: vec4f,
  @location(0) n: vec3f,
  @location(1) world: vec3f,
  @location(2) @interpolate(flat) ids: vec3f,
  @location(3) uv: vec2f,
  @location(4) shade: vec3f
}
fn rotate(p: vec3f) -> vec3f {
  let c = view.camera;
  let q = vec2f(c.x*p.x-c.y*p.y,c.y*p.x+c.x*p.y);
  return vec3f(q.x,q.y*c.z-p.z*c.w,q.y*c.w+p.z*c.z);
}
fn project(world: vec3f) -> vec4f {
  let pos = rotate(world-vec3f(0,0,.82));
  let w = 1.-pos.z*view.scene.w;
  return vec4f(pos.xy*view.scale.xy+view.scale.zw*w, .52-pos.z*.025,w);
}
@vertex fn vertex(@location(0) pos: vec3f,@location(1) normal: vec3f,@location(2) attrib: vec4f,@location(3) uv: vec2f)->Varying {
  var v:Varying;
  let sw = view.switches[u32(max(0.,attrib.y))];
  var dz = 0.;
  let lift = view.scene.x;
  switch i32(attrib.z) {
    case 1: {dz=sw.x;}
    case 2: {dz=lift*.45;}
    case 3: {dz=lift*1.07;}
    case 4: {dz=lift*1.07+sw.y;}
    default: {}
  }
  v.world=pos+vec3f(0.,0.,dz);
  v.p=project(v.world);
  v.n=rotate(normal);
  v.ids=attrib.xyz;
  v.uv=uv;
  v.shade=vec3f(attrib.w,sw.x,sw.z);
  return v;
}

fn grain(p:vec2f)-> f32 {
  return fract(52.982*fract(dot(p,vec2f(.06711056,.00583715))))-.5;
}
fn phong(n:vec3f, e:vec3f, l:vec3f, gloss:f32)-> f32 {
  return pow(max(0.,dot(n,normalize(e+l))),gloss);
}
@fragment fn surface(v:Varying)-> @location(0) vec4f {
  let n=normalize(v.n);
  let code=i32(v.ids.x);
  let id=i32(v.ids.y);
  let part=i32(v.ids.z);
  let eye=normalize(vec3f(0.,0.,1.)-view.scene.w*rotate(v.world-vec3f(0.,0.,.82)));
  let key=normalize(vec3f(-.45,-.71,.88));
  let rim=normalize(vec3f(.84,-.2,.14));
  let fill=normalize(vec3f(.1,.72,.07));
  let fres=pow(1.-clamp(abs(dot(n,eye)),0.,1.),3.);
  let noise=grain(v.p.xy);
  let k=max(0.,dot(n,key));
  let r=max(0.,dot(n,rim));
  let f=max(0.,dot(n,fill));
  var base=view.colors[code].rgb;
  var ao=v.shade.x;
  let local=vec2f((f32(id%8)*256.+12.+232.*clamp(v.uv.x,0.,1.))/2048.,
    (f32(id/8)*128.+12.+104.*clamp(v.uv.y,0.,1.))/1152.);
  let density=textureSample(letters,ink,local).a;
  if(part==1){
    let print=mix(vec3f(.078,.074,.071),vec3f(1.,.992,.945),view.colors[code].w);
    base=mix(base,print,select(0.,density, v.uv.x>0. && v.uv.x<1. && v.uv.y>0. && v.uv.y<1.));
    let relief=clamp((v.world.z-v.shade.y-1.)/.44,0.,1.);
    let occlusion=mix(.48+.52*relief,1.,smoothstep(.02,.48,v.shade.y));
    ao*=occlusion;
    base+=v.shade.z*vec3f(.23,.075,.018);
  }
  if(part==2||part==3||part==4){
    ao*=mix(.32,1.,smoothstep(0.,.91,v.shade.y+view.scene.x));
  }
  let bounce=vec3f(.474,.478,.496)+f*vec3f(.109,.095,.077);
  let softbox=phong(n,eye,key,22.);
  var c=base*(bounce+.603*k+.224*r);
  c+=.045*softbox+.065*phong(n,eye,rim,24.)+.048*fres+noise*.025;
  if(code==3||code==4||code==7){
    let mirrored=reflect(-eye,n);
    let strip=smoothstep(.18,.26,abs(mirrored.y))*(1.-smoothstep(.37,.68,abs(mirrored.y)));
    let brushed=grain(vec2f(floor(v.world.x*14.),floor(v.world.z*720.+v.world.y*320.)));
    c=base*(.48+.58*k+.29*f+.34*r+strip*.42+mirrored.x*.19);
    c+=vec3f(.28*softbox+.24*phong(n,eye,rim,10.)+.33*fres+.125*strip+brushed*.037+noise*.05);
  }
  if(code==2||code==5){c+=vec3f(.08,.012,0.)*max(0.,n.z);}
  if(code==9){c=vec3f(1.,.31,.045);}
  if(code==10){
    let shine=pow(abs(dot(n,normalize(eye+key))),45.)+.63*phong(n,eye,rim,24.);
    let opacity=clamp(.23+fres*.57+shine*.6,.19,.95);
    return vec4f(mix(c,vec3f(1.),.32*shine+.42*fres)*ao,opacity);
  }
  return vec4f(c*ao,1.);
}

struct Floor {
  @builtin(position) position:vec4f,
  @location(0) xy:vec2f
}
@vertex fn ground(@builtin(vertex_index) id:u32)-> Floor {
  let xy=array<vec2f,3>(vec2f(-18.,-13.),vec2f(38.,-13.),vec2f(-18.,33.))[id];
  return Floor(project(vec3f(xy,0.)),xy);
}
fn sd(p:vec2f,b:vec2f,r:f32)->f32 {
  let q=abs(p)-b+r;
  return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-r;
}
@fragment fn shadow(v:Floor)-> @location(0) vec4f {
  let p=v.xy;
  let d=sd(p-vec2f(.1,.1),vec2f(8.12,2.66),.28);
  let d2=sd(p-vec2f(.42,.52),vec2f(8.06,2.61),.39);
  let d3=sd(p-vec2f(.96,.95),vec2f(7.56,2.39),.72);
  let dark=.58*(1.-smoothstep(-.23,.375,d))+.24*(1.-smoothstep(-.48,.78,d2))+.16*(1.-smoothstep(-1.,1.9,d3));
  return vec4f(vec3f(.095,.073,.047),dark);
}
`;
