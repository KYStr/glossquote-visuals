export const shader=/* wgsl */`
struct Scene {
  // camera XY, lens radius as a fraction of viewport, explosion
  frame: vec4f,
  // yaw, tilt, roll, focus
  angle: vec4f,
  // iris, finish, macro, aperture ring
  setting: vec4f,
  anchor: vec4f
}
@group(0) @binding(0) var<uniform> s: Scene;
@group(0) @binding(1) var etch: texture_2d<f32>;
@group(0) @binding(2) var linear: sampler;
const tau=6.2831853;
fn rot(a:f32)->mat2x2f {
  return mat2x2f(cos(a),sin(a),-sin(a),cos(a));
}
fn orient(p:vec3f,spin:f32)->vec3f{
  let radial=rot(spin)*p.xy;
  let axial=rot(s.angle.x)*vec2f(p.z,radial.x);
  return vec3f(rot(s.angle.y)*vec2f(axial.y,radial.y),axial.x);
}
struct Vary {
  @builtin(position) pos:vec4f,
  @location(0) normal:vec3f,
  @location(1) view:vec3f,
  @location(2) local:vec3f,
  @location(3) uv:vec2f,
  @location(4) part:vec4f,
  @location(5) tangent:vec3f
}
@vertex fn vertex(@location(0) p:vec3f,@location(1) n:vec3f,
  @location(2) uv:vec2f,@location(3) part:vec4f)->Vary{
  var o:Vary;
  let spin=s.angle.z+select(0.,s.angle.w,p.z>-.09 && p.z<.58)
      +select(0.,s.setting.w,p.z<-.312 && p.z>-.614);
  let world=orient(p+vec3f(0,0,s.frame.w*part.x),spin);
  let k=1.-world.z*.102;
  o.pos=vec4f(world.xy*s.frame.xy+s.frame.zw*0.,.52-world.z*.10,k);
  o.pos.x+=s.frame.z*k; o.pos.y+=s.anchor.x*k;
  o.normal=orient(n,spin);
  o.view=vec3f(0,0,9.804)-world;
  o.local=p; o.uv=uv; o.part=part;
  o.tangent=orient(vec3f(-p.y,p.x,0),spin);
  return o;
}
fn sq(x:f32)->f32 {return x*x;}
fn bloom(x:f32)->f32 {return exp(-x*x);}
fn band(x:f32,w:f32,b:f32)->f32{return 1.-smoothstep(w,w+b,abs(x));}
fn grain(p:vec2f)->f32 {
  return fract(52.982*fract(.06711056*p.x+.00583715*p.y))-.5;
}
// A ring of strip softboxes. The narrow core of each reflection rides a broad satin lobe.
fn studio(n:vec3f,v:vec3f,rough:f32)->vec3f {
  let r=reflect(-v,n);
  let key=dot(r,vec3f(-.41,.84,.35));
  let soft=pow(max(0.,dot(n,vec3f(-.28,.91,.31))),5.);
  let left=dot(r,normalize(vec3f(-.8,.54,-.44)));
  let edge=pow(max(0.,dot(r,normalize(vec3f(.85,-.62,-.08)))),12.);
  let line=band(r.x+.27*r.y+.02,.036,.025+rough*.11)*smoothstep(.04,.52,r.y);
  let panel=band(r.y+.47*r.x-.66,.078,.04+rough*.16)*smoothstep(.16,.38,-r.x);
  let strip=band(r.x-.35*r.y-.70,.02,.018+rough*.08)*smoothstep(-.1,.5,r.y);
  let top=smoothstep(.57,.96,r.y);
  let bounce=pow(max(0.,-r.y),9.);
  return vec3f(1.,.97,.91)*(.22*soft+.52*pow(max(0.,key),8.)+.25*top+.95*panel+.84*line)
      +vec3f(.84,.91,1.)*(.22*edge+.19*bounce+.82*strip+.86*pow(max(0.,left),9.));
}
// Eleven overlapping blades. Unwrap each swept edge relative to the moving entry pupil.
fn iris(p:vec2f,noise:f32)->vec3f{
  let r=length(p);
  let stop=s.setting.x;
  let a=atan2(p.y,p.x)+stop*1.74;
  let sector=tau/11.;
  let slice=(fract(a/sector+.5)-.5)*sector;
  let d=r*(.25+.75*cos(slice))-stop;
  let blade=fract((a+acos(clamp(stop/max(r,.001),0.,1.))-.38*r)/sector);
  let brush=.009*sin(520.*(r+.043*blade))+.021*noise;
  let shade=.10+.27*blade+.086*cos(a+.71)+.038*cos(a*3.)+brush;
  let overlap=1.-.53*bloom(blade*6.);
  var steel=vec3f(.77,.865,.96)*shade*overlap;
  steel+=.25*bloom((blade-.99)*65.);
  steel+=.31*bloom((d-.004)*270.);
  let bore=vec3f(.004,.004,.009)+vec3f(.015,.006,.024)*pow(min(r/stop,1.),4.);
  return mix(bore,steel,smoothstep(-.002,.002,d))*(1.-.7*smoothstep(.35,.54,r));
}
fn coating(p:vec2f,v:vec3f,id:f32,noise:f32)->vec4f{
  let primary=id>3.5;
  let radius=select(.704-.057*id,.681,primary);
  let q=p/radius;
  let axis=orient(vec3f(0,0,1),0.);
  let dir=vec2f(dot(v,orient(vec3f(1,0,0),s.angle.z)), dot(v,orient(vec3f(0,1,0),s.angle.z)));
  let a=rot(s.angle.z-s.angle.y*.23)*q;
  let f=length(q);
  let curve=sqrt(max(.0,1.-.68*f*f));
  let offset=rot(s.angle.z-s.angle.y*.23)*dir;
  let lens=a+offset*(.24+.10*id)*curve;
  let r=length(lens);
  let t=rot(.48+.035*id)*lens;
  let pr=length(lens+vec2f(.2,-.44));
  let fr=pow(1.-abs(dot(v,axis)),2.);
  // Each coating has its own curved edge reflection and decentered projected softbox.
  let cold=vec3f(.25,.99,.80);
  let plum=vec3f(.55,.25,.98);
  let tint=mix(plum,cold,smoothstep(-.4,.65,a.x-a.y*.53+.5*cos(id*2.)));
  let lip=smoothstep(.6,1.,f);
  var light=tint*(.032+.174*lip+.058*fr);
  light+=tint*(.4*bloom(91.*(f-.957))+.24*bloom(36.*(f-.93)))*(.5+.45*a.y);
  light+=mix(vec3f(.25,.18,.88),vec3f(.26,1.,.7),.5+.45*a.x)
    *(.17*bloom(15.*(r-.78))+.37*bloom(105.*(r-.83)))*smoothstep(.06,.64,a.y+.66*a.x);
  light+=vec3f(.34,.11,.92)*bloom(6.*(pr-1.12))*.32;
  light+=vec3f(.15,.64,.65)*bloom(18.*(pr-1.3))*.24;
  let key=rot(-.34)*lens;
  let line=key.y+.47*sq(key.x-.14)-.17*key.x;
  let highlight=band(line-(.62-.06*id),.07,.017)*band(key.x+.22,.31,.024);
  let strip=band(line-(.48-.06*id),.009,.006)*band(key.x+.25,.27,.016);
  light+=(vec3f(.84,.92,.97)*highlight+strip*cold*.85)*(.37+.59*smoothstep(-.37,.4,key.x));
  light+=vec3f(.5,.91,.95)*bloom(22.*(line-.86+.06*id))*band(key.x+.1,.41,.1)*.19;
  let rim=band(t.y+.21*t.x*t.x+.55,.04,.02)*band(t.x-.21,.18,.02);
  light+=vec3f(.89,.3,.58)*rim*.45;
  let dot1=length(key-vec2f(.32,.21)+.06*offset*id);
  light+=vec3f(1.,.84,.49)*(.77*band(dot1,.028,.008)+.21*bloom(dot1*13.));
  light+=vec3f(.4,.55,.96)*band(length(key+vec2f(.14,.16)),.086,.019)*.26;
  let strength=select(.39+.56*s.frame.w,1.,primary);
  let dim=1.-.65*s.setting.z;
  let opacity=select(.093+.56*s.frame.w,.23,primary)+.17*lip;
  let rgb=(light*strength*dim+noise*.007);
  return vec4f(rgb,min(.98,opacity*dim+max(rgb.r,max(rgb.g,rgb.b))*.6));
}
@fragment fn fragment(i:Vary)->@location(0) vec4f {
  let mat=i32(i.part.y+.5);
  let p=i.local;
  let radius=length(p.xy);
  let n=normalize(i.normal);
  let v=normalize(i.view);
  let noise=grain(i.pos.xy);
  let coord=select(i.uv*vec2f(1,.5), vec2f(.125,.75)+p.xy*vec2f(.125,-.25), mat==3);
  let du=dpdx(coord); let dv=dpdy(coord);
  let freq=select(172.,132.,mat==2);
  let a=i.uv.x*freq;
  let h=p.z*29.;
  let fa=fwidth(a);
  let fh=fwidth(h);
  let fr=fwidth(radius);
  if(mat==6){ return coating(p.xy,v,i.part.z,noise); }
  if(mat==5){ return vec4f(iris(p.xy,noise),1.); }
  let dotNV=abs(dot(n,v));
  let fres=pow(1.-dotNV,3.);
  var shade=1.;
  var m=n;
  let t=normalize(i.tangent);
  if((mat==1 || mat==2) && abs(n.z)<1.01 && abs(dot(n,orient(vec3f(0,0,1),0.)))<.2){
    let fade=1.-smoothstep(.27,.72,fa+fh*.42);
    let u=sin(tau*(a+h));
    let w=sin(tau*(a-h));
    let zig=cos(tau*(a+h))+cos(tau*(a-h));
    let stripe=sin(tau*a);
    let ridge=select((u+w)*.41,stripe*.82,mat==2);
    let axial=select((u-w)*.43,0.,mat==2);
    m=normalize(n+fade*(t*ridge+orient(vec3f(0.,0.,axial),0.)));
    shade=mix(.76,select(.64+.23*zig,.60+.38*cos(tau*a),mat==2),fade);
  }
  let isBright=mat==4 || mat==8;
  let silver=select(0.,1.,s.setting.y>.5 && s.setting.y<1.5);
  let warm=select(0.,1.,s.setting.y>1.5);
  let paintable=mat==0 || mat==1 || mat==2;
  let spec=studio(m,v,select(.51,.15,isBright));
  let env=studio(n,v,.68);
  let metallic=vec3f(.96,.985,1.);
  let smoothMetal=vec3f(.058,.064,.072)+.066*max(0.,m.y)+.27*spec+.08*env+vec3f(.21*fres);
  var base=smoothMetal;
  if(paintable && silver+warm>0.){
    base=(vec3f(.42)+.24*m.y+.40*spec+.24*env+.18*fres)*mix(metallic,vec3f(1.,.74,.48),warm);
  }
  if(isBright){
    base=(.2+.74*spec+.24*env+vec3f(.11*m.y+.26*fres))*select(metallic,vec3f(1.28,.81,.32),mat==8);
  }
  if(mat==10){base=vec3f(.96,.15,.036)+spec*.35;}
  if(mat==7){base=vec3f(.022)+.13*spec;}
  if(mat==9){base=vec3f(.062,.086,.10)+vec3f(.37,.72,.78)*spec+vec3f(.23,.11,.34)*fres;}
  if(mat==3){base=vec3f(.085,.089,.092)+env*.235;}
  let brush=select(.01*sin(1650.*p.z)*(1.-smoothstep(.001,.004,fh/29.)), .019*sin(1450.*radius)*(1.-smoothstep(.001,.004,fr)),abs(dot(n,orient(vec3f(0,0,1),0.)))>.9);
  base=base*shade+vec3f(brush+noise*(.03+silver*.027));
  if(i.part.z>0. || mat==3){
    let engraving=textureSampleGrad(etch,linear,coord,du,dv);
    let darkText=paintable && silver+warm>0.;
    let c=select(vec3f(.92,.92,.86),vec3f(.035),darkText);
    let ink=select(c,select(vec3f(.99,.24,.065),vec3f(1.,.71,.28),engraving.g>engraving.r*.61),engraving.b<engraving.r*.7);
    base=mix(base,ink*(.79+.21*dotNV),engraving.a);
  }
  return vec4f(base,1.);
}
`
