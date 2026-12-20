// Coordinates on the glass are measured in cap radii. The background remains
// in screen space, so tilting or pulling the lens changes the image inside it.
export const optics = /* wgsl */ `
struct Frame {
  size: vec4f,    // width, height, radius, half barrel
  axis: vec4f,    // centre and orientation
  pose: vec4f,    // foreshortening, obliqueness, seconds, audio envelope
  touch: vec4f,   // grab site, displacement
  plate: vec4f,   // inverse image dimensions and UV offset
  key: vec4f,     // key depth, proximity, opening, voice
}
@group(0) @binding(0) var<uniform> f: Frame;
@group(0) @binding(1) var felt: texture_2d<f32>;
@group(0) @binding(2) var wool: sampler;

@vertex fn plane(@builtin(vertex_index) i:u32)-> @builtin(position) vec4f {
  let v=array<vec2f,3>(vec2f(-1,-1),vec2f(-1,3),vec2f(3,-1));
  return vec4f(v[i],0,1);
}

fn sat(x:f32)->f32 { return clamp(x,0.,1.); }
fn sq(x:f32)->f32 { return x*x; }
fn bell(x:f32)->f32 { return exp(-x*x); }
fn orient(p:vec2f)->vec2f {
  return vec2f(dot(p,f.axis.zw),dot(p,vec2f(-f.axis.w,f.axis.z)));
}
fn project(p:vec2f)->vec2f {
  let v=p*vec2f(1.,f.pose.x);
  return vec2f(v.x*f.axis.z-v.y*f.axis.w, dot(v,f.axis.wz));
}
fn plate(p:vec2f)->vec3f {
  let uv=p*f.plate.xy+f.plate.zw;
  return textureSampleLevel(felt,wool,uv,0.).rgb;
}
fn dispersive(p:vec2f,split:vec2f,blur:f32)->vec3f {
  let r=vec2f(blur,0.);
  let mid=plate(p);
  let a=plate(p+split+r);
  let b=plate(p-split-r);
  let c=plate(p+split-r.yx);
  let d=plate(p-split+r.yx);
  return mid*.22 + .39*(vec3f(a.r,c.g,b.b)+vec3f(c.r,d.g,d.b));
}
fn barrel(p:vec2f)->vec2f {
  return p-vec2f(clamp(p.x,-f.size.w,f.size.w),0.);
}
fn stretch(x:vec2f)->vec2f {
  // Pull a patch of the near surface, with a slight wake toward the rim.
  let v=x-f.touch.xy-.61*f.touch.zw;
  let q=x-f.touch.zw*exp(-dot(v,v)*1.04);
  let t=f.pose.z;
  let phase=q.x*2.62-t*3.1;
  let amp=(.009+.034*f.pose.w)*f.key.z;
  let dy=amp*(sin(phase)+.49*sin(4.7*q.x+t*4.))*q.y*q.y;
  return q+vec2f(.014*sin(t*2.+q.y*2.)*f.pose.w,dy);
}
fn edge(x:vec2f)->f32 {
  return length(barrel(stretch(x)))-1.;
}
fn normal(x:vec2f)->vec2f {
  let v=vec2f(.003,0.);
  let n=vec2f(edge(x+v)-edge(x-v),edge(x+v.yx)-edge(x-v.yx));
  return n*inverseSqrt(max(1e-10,dot(n,n)));
}
fn spectrum(x:f32,t:f32)->vec3f {
  let middle=.1+.24*sin(t*1.43+f.key.w);
  let warm=mix(vec3f(1.,.41,.045),vec3f(1.,.068,.39),smoothstep(-1.7,middle,x));
  let cool=mix(vec3f(.57,.15,1.),vec3f(.02,.68,1.),smoothstep(.4,1.94,x));
  return mix(warm,cool,smoothstep(middle-.35,middle+.78,x));
}
@fragment fn transmit(@builtin(position) frag:vec4f)-> @location(0) vec4f {
  let pixel=frag.xy;
  let R=f.size.z;
  let base=plate(pixel);
  let screen=(pixel-f.axis.xy)/R;
  if(abs(screen.y)>2.75 || abs(screen.x)>f.size.w+2.26) { return vec4f(base,1.); }
  let flat=orient(screen);
  let x=flat/vec2f(1.,f.pose.x);
  let q=stretch(x);
  let cap=barrel(q);
  let dist=length(cap)-1.;
  let t=f.pose.z;
  let amp=f.pose.w;
  let tilt=f.pose.y;
  let arc=f.size.w;
  let aa=1.15/R;
  let shade=edge(x-vec2f(.043,.158+tilt*.17));
  let level=clamp(f.key.z*.52+.58*amp,0.,1.1);
  let glow=spectrum(q.x,t);
  let wash=bell(q.x/(arc*.84+.57));
  var around=base*(1.-.43*(1.-smoothstep(-.18,.61,shade))-.16*bell((shade+.05)*6.2));
  around+=vec3f(.125,.15,.22)*bell(shade*21.)*max(q.y,0.);
  around+=glow*wash*bell((q.y-.91)*1.67)*.78*level;
  if(dist>aa) {return vec4f(around,1.);}
  let n=normal(x);
  let h=max(0.,-dist);
  let edgeN=project(n);
  let lip=exp(-h*15.);
  let width=.087+.086*max(n.y,0.)*tilt;
  let bevel=1.-smoothstep(0.,width,h);
  let face=1.-smoothstep(0.,.52,h);
  // A shallow convex core with an overturned image through the rolled lip.
  let path=cap*(.095+.105*dot(cap,cap))+n*(.27*face+1.36*bevel+.22*lip);
  let ray=pixel-R*project(path+vec2f(.024*sin(t*.84),.035+.21*tilt)+.088*f.touch.zw);
  let spread=(.0025+.022*face+.081*bevel)*R;
  let blur=clamp(R*.009,1.,3.1)*(1.+face);
  let transmitted=dispersive(ray,edgeN*spread,blur);
  let diffused=dispersive(ray+vec2f(-blur,blur*.75),edgeN*spread*.59,blur*2.7);
  var glass=mix(transmitted,diffused,.46);
  glass=mix(glass*vec3f(.87,.92,1.04),vec3f(.015,.106,.29),.24+.19*bell(cap.y*2.85));
  let keyOffset=vec2f(arc,-.014);
  let k=q-keyOffset;
  let kr=length(k);
  let keyR=.705-.048*f.key.x+.013*f.key.y;
  let keyHeight=kr-keyR;

  // Moving studio softboxes, grazing reflection and internal rim highlights.
  let spin=.17*sin(.82*t)+tilt*.52;
  let light=normalize(vec2f(-.53+spin,-.85));
  let incidence=dot(n,light);
  let strip=bell((h-.022)*138.);
  let line=bell((h-.054)*124.);
  let glint=pow(abs(incidence),12.);
  let fresnel=pow(1.-sqrt(sat(2.*h-h*h)),3.4);
  let sky=bell((q.y+.745-.11*sin(1.8*q.x+spin*6.))*4.2);
  glass+=vec3f(.29,.4,.54)*sky*(.21+.16*tilt);
  glass=mix(glass,vec3f(.012,.045,.13),(.58-.32*max(n.y,0.))*bevel);
  glass+=vec3f(.28,.38,.59)*bell((h-.086)*26.)*(.56+.44*incidence);
  glass+=vec3f(.65,.79,.99)*fresnel*(.63+.38*incidence);
  glass+=vec3f(.69,.82,1.)*strip*(.52+glint+.39*n.y);
  glass+=mix(vec3f(.27,.51,1.),vec3f(1.,.64,.28),sat(-n.x))*line*(.21+.28*abs(incidence));
  glass+=vec3f(1.,.98,.96)*bell((h-.034)*35.)*glint*.82;
  glass+=vec3f(.87,.92,1.)*bell((h-.011)*190.)*(.52+.46*sin(q.x*3.+t+q.y*2.));
  let streak=bell((h-.133)*44.)*bell((incidence-.57)*7.)*sat(.7-q.y);
  glass+=vec3f(.62,.72,.91)*streak*(.28+.26*tilt);

  // Caustic pool follows the melody. Keep a clear band under the numerals.
  let crest=.99-.08*sin(t*2.1+q.x*2.)-.06*sin(t*3.4-q.x*4.)-.23*amp;
  let pool=bell((q.y-crest)/( .36+.14*amp))*wash*level;
  glass+=glow*pool*1.16+vec3f(1.,.72,.76)*sq(pool)*.43;
  glass+=glow*bell((h-.046)*27.)*.67*max(n.y,0.)*level;
  glass+=vec3f(.71,.78,1.)*bell((h-.026)*88.)*max(n.y,0.)*.55;

  // The inset actuator has a second optical path, its own occlusion and moving catchlight.
  let depth=f.key.x;
  let shadow=length(k-vec2f(.034,.088*(1.-depth)))-keyR;
  glass*=1.-.38*bell((shadow+.07)*5.8)-.18*bell(keyHeight*28.);
  if(keyHeight<aa){
    let d=k/keyR;
    let r=min(1.,length(d));
    let eye=normalize(vec2f(-.84*cos(.79*t)-.16,-.78+.48*sin(t*.81)));
    let halo=bell((r-.99)*54.);
    let bend=dot(d,eye);
    let source=pixel-R*project(k*(.53+sq(r)*.8)+vec2f(0.,.15));
    let blurKey=dispersive(source,project(d)*R*.027,blur*4.8);
    var button=mix(vec3f(.03,.078,.194),blurKey,.24+.17*r);
    button+=vec3f(.33,.4,.5)*(.23+.35*max(0.,bend)+.54*sq(r))*r;
    button=mix(button,vec3f(.11,.2,.36),depth*.4);
    button+=vec3f(.52,.66,.95)*bell((r-1.)*7.)*(.34+.27*bend);
    button+=vec3f(.21,.25,.32)*bell((bend-.69)*4.2)*sq(r)*(1.-depth);
    button+=vec3f(.93,.91,.84)*halo*(.75+.43*bend);
    button+=vec3f(.32,.39,.98)*bell((r-.945)*58.)*.48;
    let sun=d-vec2f(-eye.y,eye.x)*.696;
    button+=vec3f(1.,.98,.95)*(exp(-dot(sun,sun)*570.)+.18*exp(-dot(sun,sun)*46.));
    glass=mix(glass,button,1.-smoothstep(-aa,aa,keyHeight));
  }
  return vec4f(mix(around,glass,1.-smoothstep(-aa,aa,dist)),1.);
}
`
