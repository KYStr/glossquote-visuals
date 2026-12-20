// Model units are half the width of the mould, plus the two cut shoulders.
// World Y points up. The meniscus is evaluated in world gravity, not label space.
export const crystal=/* wgsl */ `
struct Frame {
  size:vec4f, // width, height, centre X, projected scale
  pose:vec4f, // cos and sin, roll and yaw
  clock:vec4f, // time, level, slosh, piston
  color:vec4f, // absorption, die
  pack:vec4f, // centre Y, volume index, mist time, direction
  ocean:vec4f, // environment scale, shift X, wave amplitude, release time
}
@group(0) @binding(0) var<uniform> u:Frame;
@group(0) @binding(1) var dusk:texture_2d<f32>;
@group(0) @binding(2) var die:texture_2d<f32>;
@group(0) @binding(3) var silk:sampler;

@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  let xy=array<vec2f,3>(vec2f(-1,-1),vec2f(-1,3),vec2f(3,-1));
  return vec4f(xy[i],0.,1.);
}

fn sat(v:f32)->f32 {return clamp(v,0.,1.);}
fn sq(x:f32)->f32 {return x*x;}
fn bell(v:f32)->f32 {return exp(-v*v);}
fn grain(p:vec2f)->f32 {return fract(52.982*fract(dot(p,vec2f(.06711,.005839))));}
fn sunset(coord:vec2f)->vec3f {return textureSampleLevel(dusk,silk,coord,0.).rgb;}
fn ink(coord:vec2f)->f32 {return textureSampleLevel(die,silk,coord,0.).r;}
fn rotate2(p:vec2f,cs:vec2f)->vec2f {
  return vec2f(cs.x*p.x-cs.y*p.y,cs.y*p.x+cs.x*p.y);
}
fn model(p:vec3f)->vec3f {
  let q:vec2f=rotate2(p.xy,u.pose.xy*vec2f(1.,-1.));
  let h:vec2f=rotate2(vec2f(q.x,p.z),u.pose.zw);
  return vec3f(h.x,q.y,h.y);
}
fn world(p:vec3f)->vec3f {
  let h:vec2f=rotate2(p.xz,u.pose.zw*vec2f(1.,-1.));
  return vec3f(rotate2(vec2f(h.x,p.y),u.pose.xy),h.y);
}
fn projectPoint(p:vec3f)->vec2f {
  let v:vec3f=world(p);
  return vec2f(u.size.z,u.pack.x)+((v.xy+vec2f(0.,.41))*8./(8.-v.z)-vec2f(0.,.41))*u.size.w*vec2f(1.,-1.);
}

// Intersect paired support planes. A mould is a box with all twelve edges cut.
fn slab(o:vec3f,d:vec3f,b:vec3f)->vec2f {
  let inv:vec3f=sign(d+vec3f(1e-9))/max(abs(d),vec3f(1e-7));
  let a:vec3f=-o*inv;
  let r:vec3f=b*abs(inv);
  let nearV:vec3f=a-r;
  let farV:vec3f=a+r;
  return vec2f(max(nearV.x,max(nearV.y,nearV.z)),min(farV.x,min(farV.y,farV.z)));
}
fn clipPair(a:vec2f,b:vec2f)->vec2f {return vec2f(max(a.x,b.x),min(a.y,b.y));}
fn mould(o:vec3f,d:vec3f,b:vec3f,k:vec3f)->vec2f {
  let r:vec3f=b+b.yzx-k;
  let a:vec2f=slab(o,d,b);
  let c:vec2f=slab(o+o.yzx,d+d.yzx,r);
  let e:vec2f=slab(o-o.yzx,d-d.yzx,r);
  return clipPair(a,clipPair(c,e));
}
fn facet(p:vec3f,b:vec3f,k:vec3f,edge:f32)->vec3f {
  let q:vec3f=abs(p)-b;
  let a:vec3f=max(vec3f(0.),vec3f(1.)+q/edge);
  let c:vec3f=max(vec3f(0.),vec3f(1.)+(q+q.yzx+k)/edge);
  let v:vec3f=c*c*.7071;
  return normalize(sign(p)*(a*a+v+v.zxy)+p*.009);
}
fn bath(p:vec3f)->f32 {
  let w:vec3f=world(p);
  return w.y-u.clock.y+w.x*u.clock.z+
    (.003+.052*abs(u.clock.z))*sin(w.x*6.+w.z*4.-u.clock.x*5.)-
    .016*exp(min(0.,(abs(p.x)-.693)*41.));
}

// Vertical studio flags and the high, narrow reflection from the horizon.
fn flags(r:vec3f)->vec3f {
  let x:f32=r.x+.14*r.y+.055*sin(u.clock.x*.66);
  let gold:vec3f=vec3f(1.,.65,.31);
  let soft:vec3f=vec3f(1.,.91,.78);
  let strip:f32=bell((x+.77)*9.)*.69+bell((x+.93)*59.)*.87+
    .5*bell((x-.92)*27.)+.29*bell((x-.64)*31.);
  let window:f32=(.51*bell((r.y-.73)*12.)+1.4*bell((r.y-.91)*44.));
  return soft*strip+gold*(window+.11*bell((x-.49)*2.)+.4*bell((r.y+.71)*11.));
}
fn rear(p:vec3f,d:vec3f)->vec3f {
  let q:vec3f=world(p);
  let l:vec3f=world(d);
  let uv:vec2f=vec2f(.694,.512)+(q.xy+l.xy*.96)*vec2f(.198,-.251);
  let glow:f32=.28*bell(2.*(uv.x-.70))*bell(4.*(uv.y-.63));
  return sunset(uv)*(.956+glow)+vec3f(1.,.76,.36)*glow+flags(l)*.39;
}
fn shell(p:vec3f,d:vec3f,n:vec3f,aa:f32)->vec3f {
  let outerB:vec3f=vec3f(.811,.88,.412);
  let cut:vec3f=vec3f(.085,.068,.112);
  let innerB:vec3f=vec3f(.697,.716,.323);
  let centre:vec3f=vec3f(0.,.067,0.);
  let polish:vec3f=vec3f(.13,.068,.098);
  let champagne:vec3f=vec3f(1.,.694,.363);
  let cream:vec3f=vec3f(1.,.88,.69);
  let g:vec3f=refract(d,n,1./1.515);
  let outT:f32=mould(p,g,outerB,cut).y;
  let cavity:vec2f=mould(p-centre,g,innerB,polish);
  var back:vec3f=p+g*outT;
  var dir:vec3f=g;
  var absorption:vec3f=vec3f(1.);
  var edgeLight:vec3f=vec3f(0.);
  var inside:f32=0.;
  var path:f32=0.;
  if(cavity.x<cavity.y && cavity.x>0. && cavity.y<outT+.0001){
    inside=1.;
    let front:vec3f=p+g*cavity.x;
    let wall:vec3f=facet(front-centre,innerB,polish,.081);
    let layer:f32=bath(front);
    let wet:f32=1.-smoothstep(-aa,aa,layer);
    let ior:f32=mix(1.,1.378,wet);
    var ray:vec3f=refract(g,wall,1.515/ior);
    let trapped:f32=1.-step(.1,dot(ray,ray));
    ray=mix(ray,reflect(g,wall),trapped);
    var exitT:f32=max(0.,mould(front-centre,ray,innerB,polish).y);
    var last:vec3f=front+ray*exitT;
    let farLayer:f32=bath(last);
    let through:f32=step(layer*farLayer,0.)*(1.-trapped);
    path=wet*exitT;
    var outIndex:f32=ior;
    if(through>.5){
      let reach:f32=exitT*sat(abs(layer)/max(.0001,abs(layer-farLayer)));
      let meniscus:vec3f=front+ray*reach;
      let grad:vec3f=normalize(model(vec3f(u.clock.z+.019*cos(meniscus.x*6.-u.clock.x*5.),1.,.012)));
      let newIndex:f32=2.378-ior;
      let refr:vec3f=refract(ray,grad*(1.-2.*wet),ior/newIndex);
      let bounces:f32=1.-step(.1,dot(refr,refr));
      ray=mix(refr,reflect(ray,grad),bounces);
      outIndex=mix(newIndex,ior,bounces);
      exitT=max(0.,mould(meniscus-centre,ray,innerB,polish).y);
      last=meniscus+ray*exitT;
      path=wet*reach+exitT*step(1.2,outIndex);
      edgeLight+=champagne*(.09+.31*bounces);
    }
    let farN:vec3f=facet(last-centre,innerB,polish,.075);
    dir=refract(ray,-farN,outIndex/1.515);
    back=last+dir*max(0.,mould(last,dir,outerB,cut).y);
    absorption=exp(-u.color.rgb*path)*(1.-.79*trapped);
    let tau:f32=(1.-abs(wall.z))*.51+(1.-abs(farN.z))*.38;
    absorption*=1.-tau*.74;
    edgeLight+=champagne*(.33*bell((layer+.006)*93.)+.47*bell((farLayer-.005)*225.)+
      .13*bell(layer*37.)+.41*bell((tau-.37)*31.));
    absorption*=1.-.69*bell((layer-.009)*126.);
    let tubing:f32=front.x+.78*ray.x*.39+.028*sq(.6-front.y);
    absorption*=1.-.15*bell(tubing*122.);
    edgeLight+=cream*.075*bell((tubing-.01)*143.);
  }

  let bn:vec3f=facet(back,outerB,cut,.032);
  let transmitted:vec3f=refract(dir,-bn,1.515);
  let tir:f32=1.-step(.1,dot(transmitted,transmitted));
  let outgoing:vec3f=mix(transmitted,reflect(dir,bn),tir);
  var light:vec3f=rear(back,outgoing)*absorption*(1.-tir*.63)+edgeLight;
  let normalW:vec3f=world(n);
  let incidence:f32=sat(-dot(d,n));
  let shine:vec3f=flags(world(reflect(d,n)));
  let side:f32=1.-abs(n.z);
  let x:f32=abs(p.x);
  let y:f32=p.y;
  let depth:f32=.88-abs(y);
  let inset:f32=.811-x;
  let base:f32=1.-smoothstep(-.75,-.60,y);
  let seam:f32=abs(.81-x+depth-.085);
  let band:f32=min(inset-.112,depth-.068);
  let cutGlow:f32=bell((band-.003)*164.)+bell((band+.018)*236.)+.55*bell(seam*132.);
  let focus:f32=.046*sin(p.x*3.7+.8*sin(u.clock.x*.78))+.017*back.x;
  let caustic:f32=bell((y+.77+focus)*69.)+.48*bell((y+.755+focus)*21.);
  light*=1.-.19*side-.31*(1.-inside)-.29*base;
  light*=1.-.46*sat(path*1.7)*bell((y-.42)*3.)-.24*bell((x-.54)*12.);
  light+=vec3f(.11,.046,.01)*bell((p.x+.38)*6.)*bell(y*1.9);
  light+=champagne*(caustic*.665+.021*base+.033*bell((y+.49)*5.));
  light+=cream*(.42*cutGlow+bell((depth-.021)*185.)*.75+.37*bell((inset-.026)*216.));
  light+=shine*(.105+.68*side+.5*(1.-incidence));
  light+=champagne*(.43*bell((x-.661)*60.)+.39*bell((x-.7)*108.))*(.29+abs(bn.x));
  light+=cream*(.17*bell((x-.621)*25.)+.69*bell((x-.693)*194.))*sat(.36-.71*p.x);
  light+=cream*(.21*bell((y-.795)*136.)+.47*bell((y-.75)*78.))*sat(.8-p.x);
  light+=cream*(.07+.76*pow(1.-incidence,4.))*sat(.45+normalW.x*.68+normalW.y*.49);
  light*=1.-.5*bell((y-.864)*147.)-.23*bell((band-.025)*195.);

  // Thin dark enamel, two rolled gold rules and copperplate type, in local face coordinates.
  if(p.z>.40){
    let q:vec2f=(p.xy+vec2f(0.,.015))/vec2f(.49,.317);
    let ip:vec2f=vec2f(.49,.317)-abs(p.xy+vec2f(0.,.015));
    let dist:f32=min(ip.x,ip.y);
    let gleam:f32=bell((p.x+.26+.31*p.y+.27*u.pose.w)*8.)+.45*bell((p.x-.26)*6.);
    let foil:vec3f=mix(vec3f(.854,.636,.385),vec3f(1.,.959,.795),sat(.23+gleam));
    let coord:vec2f=vec2f(.5+q.x*.5,(u.color.w+.5-q.y*.5)*.3125);
    let sep:vec2f=vec2f(.63/1024.,.93/2048.);
    let mark:f32=(ink(coord+sep)+ink(coord-sep)+ink(coord+vec2f(sep.x,-sep.y))+ink(coord+vec2f(-sep.x,sep.y)))*.25;
    var plate:vec3f=vec3f(.091,.045,.035)+vec3f(.023,.016,.012)*gleam+vec3f(.014*grain(floor(p.xy*456.)));
    plate+=shine*.087;
    let rule:f32=bell((dist-.005)/max(.0033,aa))+.79*bell((dist-.022)/max(.0016,.62*aa));
    plate=mix(plate,foil,sat(rule+mark*1.27));
    light*=1.-.32*bell((dist+.002)*73.);
    light=mix(light,plate,smoothstep(-aa,aa,dist));
    if(abs(p.x)<.142 && abs(y+.533)<.054){
      let sizeUV:vec2f=vec2f((u.pack.y+.5+p.x/.29)/3.,.96875-(p.y+.533)*.52);
      light=mix(light,vec3f(.24,.068,.018),ink(sizeUV)*.94);
    }
  }
  return light;
}
`

export const atomizer=/* wgsl */ `
fn turn(o:vec3f,d:vec3f,r:f32,lo:f32,hi:f32)->vec2f {
  let a:f32=dot(d.xz,d.xz);
  let b:f32=dot(o.xz,d.xz);
  let disc:f32=b*b-a*(dot(o.xz,o.xz)-r*r);
  if(disc<0.){return vec2f(1.,-1.);}
  let t:vec2f=(vec2f(-b)+vec2f(-1.,1.)*sqrt(disc))/a;
  let c:vec2f=vec2f(lo-o.y,hi-o.y)/(d.y+.0000001);
  return clipPair(t,vec2f(min(c.x,c.y),max(c.x,c.y)));
}
fn metal(p:vec3f,r:f32,low:f32,top:f32,ribs:f32,aa:f32)->vec3f {
  let h:f32=min(p.y-low,top-p.y);
  let theta:f32=atan2(p.x,p.z);
  let q:f32=theta-.58*u.pose.w;
  let a:f32=sin(theta*48.);
  let flutes:f32=a*(1.-smoothstep(.002,.04,aa/max(.08,p.z)));
  let phi:f32=q+.049*flutes*ribs;
  let soft:f32=bell((phi+.81)*4.1)+.72*bell((phi-.74)*3.5);
  let rim:f32=bell((phi+.93)*17.)+bell((phi-.87)*21.)+.26*bell((phi+.49)*64.);
  let glint:f32=bell((phi+1.28)*17.)+bell((phi-1.41)*18.)+.8*bell((q-.26)*26.);
  let gold:vec3f=vec3f(.99,.71,.39);
  let white:vec3f=vec3f(1.,.944,.82);
  let silkBlack:vec3f=vec3f(.041,.022,.016)+vec3f(.94,.65,.4)*(.21*soft+.11*rim+.22*glint);
  var light:vec3f=gold*(.22+.73*soft+.42*glint)+white*(.7*rim+.33*glint);
  light*=1.-.74*bell((phi+.22)*6.)-.29*bell((phi-1.18)*14.);
  let lower:f32=p.y-low;
  if(ribs>.5 && lower>.037){
    light=silkBlack*(.66+.28*flutes)+white*(.04+.28*soft+.085*rim)*pow(sat(flutes),4.);
    light+=gold*.16*bell((h-.017)*120.);
    light*=.83+.17*smoothstep(.03,.21,h);
    light+=gold*bell((p.y-top+.012)*312.)*(.13+.49*soft);
  }
  light*=1.-.78*bell((lower-.031)*320.);
  light+=white*bell((h-.005)*294.)*(.36+.52*soft);
  light+=gold*bell((lower-.034)*200.)*.29;
  if(h<.001 && length(p.xz)<r-.001){
    light=vec3f(.014,.007,.006)+gold*(.018+bell((length(p.xz)-r+.018)*126.)*.28+bell(p.x*10.)*.124);
  }
  return light;
}

fn product(q:vec2f,env:vec3f,aa:f32)->vec3f {
  if(abs(q.x)>1.23 || q.y>1.81 || q.y< -1.17){return env;}
  let o:vec3f=model(vec3f(0.,-.41,8.));
  let d:vec3f=normalize(model(vec3f(q.x,q.y+.41,-8.)));
  let top:f32=1.54-u.clock.w*.078;
  let low:f32=top-.457;
  let cap:vec2f=turn(o,d,.357,low,top);
  if(cap.x<cap.y){
    return metal(o+d*cap.x,.357,low,top,1.,aa);
  }
  let foot:vec2f=turn(o,d,.24,.858,.923);
  let neck:vec2f=turn(o,d,.186,.892,1.14);
  if(neck.x<neck.y && (foot.y<foot.x||neck.x<foot.x)){
    let p:vec3f=o+d*neck.x;
    return metal(p,.186,.892,1.14,0.,aa)*(.96-.82*bell((low-p.y)*29.)-.54*bell((p.y-.93)*34.));
  }
  if(foot.x<foot.y){return metal(o+d*foot.x,.24,.858,.923,0.,aa);}
  let b:vec3f=vec3f(.811,.88,.412);
  let cuts:vec3f=vec3f(.085,.068,.112);
  let hit:vec2f=mould(o,d,b,cuts);
  if(hit.x>=hit.y){return env;}
  let p:vec3f=o+d*hit.x;
  let n:vec3f=facet(p,b,cuts,.036);
  let value:vec3f=shell(p,d,n,aa);
  return value*(1.-.52*bell(p.x*3.)*bell((p.y-.869)*17.));
}

fn scene(pixel:vec2f)->vec3f {
  let uv:vec2f=pixel/u.size.xy;
  let time:f32=u.clock.x;
  let q:vec2f=(pixel-vec2f(u.size.z,u.pack.x))*vec2f(1.,-1.)/u.size.w;
  let aa:f32=.77/u.size.w;
  let base:f32=(uv.y-.789)*u.size.y/u.size.w;
  let wave:f32=sin(q.x*8.6+sin(base*16.-time*1.5)+time)+
    .49*sin(q.x*29.4+base*63.+time*1.82)+.22*sin(q.x*17.6+base*106.-time*3.);
  let edge:f32=length(vec2f(q.x,base*4.8));
  let ring:f32=sin(26.*edge-time*4.+wave*.86);
  let waves:f32=(wave+.45*ring)*smoothstep(.696,.802,uv.y);
  let coord:vec2f=vec2f((uv.x-u.ocean.y)*u.ocean.x+.705,uv.y)+waves*vec2f(.002,.0036);
  var bg:vec3f=sunset(coord);
  if(uv.y>.707){
    let lit:vec3f=vec3f(1.,.52,.107);
    bg*=1.-.72*bell((base-.073)*6.)*bell(q.x*1.33);
    bg+=lit*(.27+.24*ring)*bell((edge-1.13)*3.)*(1.+u.ocean.z);
    bg+=lit*.84*bell((edge-.998-.018*wave)*73.);
    let ground:f32=base+.016*wave;
    if(ground>-.024 && abs(q.x)<1.26){
      let bend:f32=ground*(.78+.14*wave)+.025*waves;
      let flipped:vec2f=q+vec2f(.022*waves,base+bend);
      let mirror:vec3f=product(flipped,bg,aa*2.);
      bg=mix(bg,mirror,.66*exp(-max(0.,ground)*2.6)*smoothstep(-.024,.034,ground));
    }
  }
  var color:vec3f=product(q,bg,aa);
  let over:vec3f=max(vec3f(0.),color-vec3f(.84));
  color=color-over+over/(vec3f(1.)+4.82*over);
  return color+vec3f((grain(pixel)-.5)*.015);
}
@fragment fn display(@builtin(position) pos:vec4f)->@location(0) vec4f {
  let q=(pos.xy-vec2f(u.size.z,u.pack.x))/u.size.w;
  let count=select(1,2,abs(q.x)<1.14 && q.y> -1.8 && q.y<1.14);
  var value=vec3f(0.);
  for(var i=0;i<count;i+=1){
    let shift=vec2f(.271,.21)*(2.*f32(i)-f32(count-1));
    value+=scene(pos.xy+shift);
  }
  return vec4f(value/f32(count),1.);
}
`

export const mist=/* wgsl */ `
struct Droplet {
  @builtin(position) point:vec4f,
  @location(0) local:vec2f,
  @location(1) light:vec2f
}
fn noise(k:f32)->f32 {
  var v=fract(k*.1031);
  v*=v+33.33;
  return fract(v*(v+v));
}
@vertex fn scatter(@builtin(vertex_index) i:u32,@builtin(instance_index) j:u32)->Droplet {
  let corners=array<vec2f,6>(vec2f(-1,-1),vec2f(-1,1),vec2f(1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(1,1));
  let id=f32(j+1u);
  let k=noise(id+871.);
  let v=noise(id+81.);
  let phase=noise(id+327.);
  let life=1.36+1.1*phase;
  let age=(u.pack.z-k*life);
  let t=max(0.,age-floor(age/life)*life);
  let emitted=u.pack.z-t;
  let fraction=t/life;
  let a=v*6.28318;
  let w=noise(id+3.);
  let speed=1.25+1.38*noise(id+147.);
  let spread=1.-exp(-t*2.16);
  let x=spread*speed;
  let y=x*(.44*cos(a)*w+u.pack.w)+.105*sin(x*4.+a)*spread-.162*t*t;
  let z=x*.43*sin(a)*w;
  let origin=vec3f(-.321,1.323-u.clock.w*.078,.175);
  let centre=projectPoint(origin+vec3f(-x,y,z));
  let haze=j%6u==0u;
  let radius=max(.96,u.size.w*select(.0035+.006*w,.04+.112*fraction,haze)*(.94+z*.5));
  let xy=centre+corners[i]*radius;
  var particle:Droplet;
  particle.point=vec4f(xy/u.size.xy*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  particle.local=corners[i];
  let show=step(0.,emitted)*step(emitted,u.ocean.w)*smoothstep(.0,.027,t)*(1.-smoothstep(.22,1.,fraction));
  particle.light=vec2f(show*select(.83,.034,haze)*(.62+w*.38),select(4.,2.3,haze));
  return particle;
}
@fragment fn fog(inf:Droplet)->@location(0) vec4f {
  let radius=dot(inf.local,inf.local);
  let alpha=inf.light.x*exp(-radius*inf.light.y)*(1.-smoothstep(.6,1.,radius));
  return vec4f(vec3f(1.,.79,.49)*alpha,alpha);
}
`
