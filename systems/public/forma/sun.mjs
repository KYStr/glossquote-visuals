// All shading is in scene coordinates, including the fabric nap and wood pores.
// The two passes share the breeze deformation so foliage and shadows stay together.
export const lighting = /* wgsl */ `
fn breeze(p:vec3f, kind:f32, time:f32)->vec3f {
  if(kind==12.){
    let wind:f32=sin(1.54*time+3.4*p.z+p.x)+.36*sin(2.9*time+5.5*p.y);
    return p+vec3f(.013,.006,.017)*wind*min(p.y,1.7);
  }
  return p;
}
fn solar(p:vec3f)->vec3f{
  let d:vec3f=p-vec3f(0.,1.35,0.);
  return vec3f(dot(d,east.xyz)/4.75,dot(d,sky.xyz)/4.5,.5-dot(d,sun.xyz)/19.);
}
fn visibility(p:vec3f,n:vec3f)->f32{
  let q:vec3f=solar(p+n*.005);
  let uv:vec2f=q.xy*vec2f(.5,-.5)+.5;
  let spread:f32=(1.45+.26*(p.x+2.))/2048.;
  var a:f32=0.;
  for(var k:i32=0;k<9;k++){
    let delta:vec2f=vec2f(f32(k%3)-1.,f32(k/3)-1.)*spread;
    a+=compareSun(uv+delta,q.z-.00017);
  }
  return a/9.;
}
fn stone(q:vec2f)->f32{
  return .47*grain(q)+.29*grain(q*2.31)+.16*grain(q*5.26)+.08*grain(q*12.8);
}
fn relief(p:vec2f)->vec3f{
  let q:vec2f=p+vec2f(.713,-1.693);
  var c:vec3f=vec3f(.85,.745,.573);
  if(length(q+vec2f(.109,-.088))<.405){c=vec3f(.718,.256,.112);}
  if(length((q-vec2f(.193,-.24))*vec2f(1.,1.21))<.38){c=vec3f(.199,.172,.133);}
  if(q.y< -.23 && q.x<.047){c=vec3f(.602,.404,.237);}
  if(abs(q.x+.338)<.011 && q.y<.424){c=vec3f(.99,.89,.75);}
  return c;
}
fn shade(p:vec3f,normal:vec3f,albedo:vec3f,kind:f32,occ:f32,screen:vec2f)->vec3f {
  var n:vec3f=normalize(normal);
  let view:vec3f=normalize(eye.xyz-p);
  if(dot(n,view)<0.){n= -n;}
  let facing:f32=clamp(dot(n,view),0.,1.);
  let fuzz:f32=pow(1.-facing,3.);
  let mirror:vec3f=reflect(-view,n);
  let spec:vec3f=normalize(view+sun.xyz);
  let hd:f32=clamp(dot(spec,n),0.,1.);
  let light:f32=max(0.,dot(n,sun.xyz));
  var q:vec2f=p.xz;
  if(abs(n.y)<.68){
    q=p.xy;
    if(abs(n.x)>.66){q=p.zy;}
  }
  let grainUV:vec2f=vec2f(p.x+p.z*.42,p.y+p.z*.87-p.x*.21);
  let small:f32=grain(grainUV*698.);
  let rough:f32=grain(q*310.);
  var base:vec3f=albedo;
  var bounce:f32=occ*occ;
  var strength:f32=.013;
  var power:f32=34.;
  var shine:vec3f=vec3f(0.);
  if(kind==1. || kind==3.){
    let pile:f32=.153*(small-.5)+.076*(grain(grainUV*170.)-.5);
    let roll:f32=stone(grainUV*vec2f(14.,3.));
    base*=.954+.088*roll+pile;
    if(kind==1.){
      let silk:f32=pow(1.-facing,2.15);
      let sheen:f32=.19*silk*(.76+small*.48)+.055*pow(max(n.y,0.),4.);
      shine+=sheen*(base+vec3f(.41,.27,.19))*bounce;
      base*=.97+.068*grain(grainUV*vec2f(121.,19.));
      strength=.016;
      power=8.;
    }else{
      base*=.952+.095*grain(q*vec2f(43.,540.));
      shine+=base*fuzz*.069*bounce;
    }
  }else if(kind==2.){
    var w:vec2f=q;
    if(abs(n.y)>.5){w=q.yx;}
    let curve:f32=w.x+.061*stone(w*vec2f(5.,1.3))+.008*grain(w*vec2f(12.,3.));
    let veins:f32=grain(vec2f(curve*277.,w.y*6.1));
    let ring:f32=sin(323.*curve+3.*grain(vec2f(31.*curve,w.y*1.32)));
    base*=.833+.129*veins+.196*grain(vec2f(curve*58.,w.y*1.9))+.041*ring+.051*(small-.5);
    strength=.061;
    power=51.;
  }else if(kind==4.){
    let reflection:f32=smoothstep(.13,.97,-mirror.x)*(1.-smoothstep(.43,.6,abs(mirror.y)));
    let strip:f32=pow(max(dot(mirror,normalize(vec3f(.82,.2,.55))),0.),20.);
    shine+=(.245*reflection+.14*strip+.09*fuzz)*(base+.24)*bounce;
    base*=.953+.094*small;
    strength=.51;
    power=121.;
  }else if(kind==5.){
    base*=.868+.18*stone(q*11.)+.088*rough;
    strength=.11;
    power=91.;
  }else if(kind==6.){
    return min(base*1.075,vec3f(1.));
  }else if(kind==7.){
    base*=.881+.124*stone(q*3.74)+.075*grain(q*61.)+.045*rough;
  }else if(kind==8. || kind==10.){
    let t:vec2f=clamp(p.xz/6.+.5,vec2f(.002),vec2f(.998));
    let a:f32=ground(t);
    bounce=a*a*(.36+.64*a*a);
    let seat:f32=length(p.xz-vec2f(.52,.64));
    let table:f32=length(p.xz+vec2f(.52,.047));
    bounce*=.19+.81*smoothstep(.263,.565,seat);
    bounce*=.33+.67*smoothstep(.19,.301,table);
    bounce*=.64+.36*smoothstep(.012,.56,p.z+2.548);
    if(kind==8.){
      let line:vec2f=abs(fract((q+.42)/1.51)-.5);
      let fleck:f32=grain(q*143.);
      let flake:f32=grain(q*63.);
      base*=.93+.073*stone(q*3.)+.077*rough-.215*smoothstep(.776,.88,fleck)+.166*smoothstep(.805,.94,flake);
      base*=.84+.16*smoothstep(.0001,.0017,min(line.x,line.y));
      let ray:vec3f=p+mirror*(3.54+p.x)/max(.001,-mirror.x);
      let windows:f32=(1.-smoothstep(2.,2.67,abs(ray.z)))*(1.-smoothstep(2.32,3.14,ray.y));
      shine+=vec3f(.132,.126,.11)*windows*smoothstep(.1,.4,-mirror.x)*bounce;
      strength=.087;
      let radius:f32=length(p.xz+vec2f(.45,.527));
      bounce*=.76+.24*smoothstep(1.41,1.442,radius);
    }else{
      let braid:f32=grain(q*vec2f(72.,526.));
      base*=.74+.132*grain(q*42.)+.254*braid+.143*rough;
    }
  }else if(kind==12.){
    base*=.91+.25*rough;
    shine+=vec3f(.061,.062,.018)*abs(n.x)*bounce;
  }else if(kind==13.){
    base=relief(p.xy)*(.84+.18*rough+.14*stone(q*13.));
  }else if(kind==14.){
    return vec3f(.98,.93,.83)*(.916+.092*n.z+.038*rough);
  }
  let edge:f32=min(3.6-abs(p.x),min(3.66-p.y,p.z+2.548));
  if(kind==7. && abs(n.y)<.32){bounce*=1.-.43*exp(-abs(p.y)*5.);}
  if(p.z< -2.6){bounce*=.58;}
  if(p.z> -2.53 && edge>0.){bounce*=1.-.18*exp(-edge*4.);}
  var visible:f32=0.;
  if(light>.0){visible=visibility(p,n);}
  let daylight:vec3f=vec3f(1.84,1.52,1.18)*visible*light;
  let air:vec3f=mix(vec3f(1.,.88,.756),vec3f(.91,.946,1.),clamp(.32-.22*p.x,0.,1.));
  let diffuse:f32=.456+.152*n.y-.143*n.x-.049*p.x;
  let lamp:vec3f=vec3f(.805,.947,-1.137)-p;
  let pool:vec3f=vec3f(1.,.56,.21)*.24/(.19+dot(lamp,lamp))*max(0.,dot(n,normalize(lamp)))*smoothstep(-.03,.33,lamp.y);
  let skylight:f32=.24*exp(-.52*dot(p.xz,p.xz))*max(0.,n.y);
  let fill:vec3f=(diffuse*air+pool+skylight)*(.022+.978*bounce);
  var radiance:vec3f=base*base*(fill+daylight*(.42+.58*bounce))+shine;
  radiance+=strength*daylight*pow(hd,power);
  radiance*=1.-.305*dot(screen-.5,screen-.5);
  let film:vec3f=sqrt(max(radiance,vec3f(.00001)));
  let outRGB:vec3f=film*1.22/(1.+film*film*.27);
  return clamp(outRGB*vec3f(1.021,1.,.986)+vec3f(.016,.012,.008),vec3f(0.),vec3f(1.));
}
`

export const shader = /* wgsl */ `
struct Lens {
  eye:vec4f, aim:vec4f, right:vec4f, up:vec4f, sun:vec4f, east:vec4f, sky:vec4f
}
@group(0) @binding(0) var<uniform> lens:Lens;
@group(0) @binding(1) var depthMap:texture_depth_2d;
@group(0) @binding(2) var shadowSampler:sampler_comparison;
@group(0) @binding(3) var paper:texture_2d<f32>;
@group(0) @binding(4) var tile:sampler;
@group(0) @binding(5) var ambient:texture_2d<f32>;
fn grain(p:vec2f)->f32{return textureSampleLevel(paper,tile,(p+.5)/256.,0.).r;}
fn ground(p:vec2f)->f32{return textureSampleLevel(ambient,tile,p*vec2f(1.,512./704.),0.).r;}
fn compareSun(p:vec2f,d:f32)->f32{return textureSampleCompareLevel(depthMap,shadowSampler,p,d);}
${lighting.replace(/\b(eye|sun|sky|east)\./g,'lens.$1.')}
struct Point {
  @location(0) p:vec3f, @location(1) n:vec3f, @location(2) color:vec3f, @location(3) kind:f32
}
struct Pixel {
  @builtin(position) clip:vec4f,
  @location(0) p:vec3f, @location(1) n:vec3f, @location(2) color:vec3f,
  @location(3) @interpolate(flat) kind:f32, @location(4) occ:f32
}
@vertex fn shadow(i:Point)->@builtin(position) vec4f {
  if(i.kind==6. || i.kind==14.){return vec4f(3.,3.,2.,1.);}
  return vec4f(solar(breeze(i.p,i.kind,lens.eye.w)),1.);
}
@vertex fn original(i:Point,@builtin(vertex_index) index:u32)->Pixel{
  var o:Pixel;
  o.p=breeze(i.p,i.kind,lens.eye.w);
  let d=o.p-lens.eye.xyz;
  let z=dot(d,lens.aim.xyz);
  o.clip=vec4f(dot(d,lens.right.xyz)*lens.right.w+lens.aim.w*z,
               dot(d,lens.up.xyz)*lens.up.w+lens.sun.w*z,1.0009*z-.028,z);
  o.n=i.n;
  o.color=i.color;
  o.kind=i.kind;
  o.occ=textureLoad(ambient,vec2i(i32(index%512u),512+i32(index/512u)),0).r;
  return o;
}
@fragment fn finish(i:Pixel)->@location(0) vec4f {
  return vec4f(shade(i.p,i.n,i.color,i.kind,i.occ,i.clip.xy*vec2f(lens.east.w,lens.sky.w)),1.);
}
`
