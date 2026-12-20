// One pass, one locally photographed-style plate per shot. All coordinates
// below are in the source film gate, so the same masks survive every crop.
export const emulsion = /* wgsl */ `
struct Shot {
  gate: vec4f,
  cue: vec4f,
}
@group(0) @binding(0) var<uniform> shot: Shot;
@group(0) @binding(1) var plate: texture_2d<f32>;
@group(0) @binding(2) var lens: sampler;

@vertex fn vertex(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let p = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[id],0,1);
}
fn picture(p:vec2f) -> vec3f { return textureSampleLevel(plate,lens,p,0.).rgb; }
fn noise(p:vec2f) -> f32 {
  var a=fract(p.xyx*vec3f(.1031,.103,.0973));
  a+=vec3f(dot(a,a.yzx+33.33));
  return fract((a.x+a.y)*a.z);
}
fn belt(x:f32,r:f32,b:f32) -> f32 { return 1.-smoothstep(r-b,r+b,abs(x)); }
fn light(p:vec2f) -> f32 { return 1./(1.+dot(p,p)); }

// The near train moves past the wet pane faster than the lights across the tracks.
fn rail(p:vec2f,t:f32) -> vec3f {
  let y=p.y;
  let x=p.x;
  let still=picture(p);
  let arrive=.74-.47*t;
  let u=x-arrive;
  let passing=smoothstep(-.022,.022,u)*(1.-smoothstep(1.12,1.16,u));
  let head=light(vec2f((u-.025)*24.,(y-.558)*35.));
  let flash=sin(16.*t)*.012+.03*sin(t*3.22);
  let spill=light(vec2f((arrive-.36)*5.,0.))+.5*light(vec2f((arrive+.92)*6.,0.));
  let beam=pow(.5+.5*cos(6.28*(x*1.06+t*.78)),6.);
  var face=still*(.98+flash+spill*vec3f(.39,.31,.21)+.27*beam);
  face+=vec3f(.09,.029,.015)*spill*light((p-vec2f(.565,.44))*vec2f(10.,4.));
  // A soft travelling matte follows hair, nose, chin and coat in this plate.
  let edge=.532+.15*(1.-smoothstep(.035,.226,y))+.015*smoothstep(.38,.45,y)
     +.064*smoothstep(.588,.745,y)-.062*smoothstep(.78,.98,y);
  let glass=1.-smoothstep(edge-.039,edge+.003,x);
  if(glass<.001){ return face; }
  let trace=.5-abs(fract(x+t*.135)-.5);
  let q=vec2f(.012+trace*.978,y);
  let city=.5*picture(q)+.25*(picture(q+vec2f(.004,0.))+picture(q-vec2f(.004,0.)));
  var back=mix(still,city,vec3f(.66*smoothstep(.0,.4,t)));
  // Rounded carriage windows, dark passengers and light boxes in perspective.
  let track=y-.074*x;
  let bay=u*5.25;
  let panel=fract(bay)-.5;
  let v=track-.387;
  let pane=belt(panel,.392,.065)*belt(v,.105-.018*pow(abs(panel)*2.,6.),.013);
  let seed=noise(vec2f(floor(bay),14.));
  let rider=panel+.13-seed*.35;
  let person=max(belt(rider,.15,.065)*smoothstep(.026,.064,v),
    1.-smoothstep(.68,1.15,length(vec2f(rider*11.,(v-.02)*22.))));
  let tube=belt(v+.072,.008,.007)*belt(panel,.295,.086);
  var carriage=vec3f(.022,.106,.132)*(.59+track+.18*sin(track*181.));
  carriage+=vec3f(.17,.54,.56)*pane*(1.1-.7*person-.24*seed);
  carriage+=vec3f(.4,.5,.42)*tube;
  carriage+=vec3f(.58,.04,.018)*belt(track-.524,.012,.007);
  carriage+=vec3f(.025,.083,.098)*belt(track-.225,.012,.008);
  carriage*=.65+.35*smoothstep(.04,.12,u);
  back=mix(back,carriage+still*.22,vec3f(.85*passing*belt(track-.42,.255,.025)));
  back+=head*vec3f(1.3,.76,.34);
  // Near station columns momentarily occlude both moving layers.
  let post=fract(x*.99+t*.83+.23)-.5;
  back*=1.-.75*belt(post,.033,.021);
  let sign=light(vec2f((post-.135)*12.,(track-.306)*61.));
  back+=vec3f(.05,.38,.46)*sign;
  // Individual rivulets accelerate and leave a narrow specular tail.
  let column=floor(86.*x);
  let k=noise(vec2f(column,17.));
  let drip=fract(y*2.1+k*25.-t*(.16+.4*k));
  let d=vec2f(fract(x*86.)-.47+.082*sin(y*42.+k),drip-.5);
  let bead=light(d*vec2f(10.,101.))+.18*belt(d.x,.028,.024)*belt(d.y+.1,.095,.04);
  back+=bead*(.12+.5*k)*vec3f(.52,.85,.98);
  return mix(face,back,vec3f(glass));
}

fn rain(p:vec2f,t:f32,scale:f32) -> f32 {
  let q=vec2f((p.x+p.y*.23)*scale,p.y*scale*.096);
  let r=noise(vec2f(floor(q.x),scale));
  let z=fract(q.y-t*(6.+7.*r)+38.*r);
  return belt(fract(q.x)-.5,.064,.06)*belt(z-.5,.14,.12)*r*r;
}
fn port(p:vec2f,t:f32) -> vec3f {
  let water=smoothstep(.53+.12*smoothstep(.565,.616,p.x),.55+.125*smoothstep(.565,.616,p.x),p.y)
     *(1.-smoothstep(.847+.096*smoothstep(.687,.91,p.y),.89+.092*smoothstep(.687,.91,p.y),p.x));
  let a=sin(p.y*143.+sin(p.x*23.+1.9*t)*.8-4.9*t);
  let b=sin(p.y*332.+p.x*15.+a*1.4-t*6.9);
  let c=sin(p.y*682.+sin(p.x*54.-t*3.7)+t*3.7);
  let wave=a+.55*b+.18*c;
  let uv=p+water*vec2f(.0055*wave,.0027*b+.0013*c);
  var rgb=picture(uv);
  let blink=pow(.5+.5*sin(t*4.33),8.);
  rgb*=1.+.21*wave*water;
  rgb+=vec3f(.74,.044,.012)*blink*(light((p-vec2f(.811,.124))*86.)+.56*light((p-vec2f(.377,.255))*64.));
  let lamp=light((p-vec2f(.644,.181))*13.);
  let sweep=belt(p.y-.189-(.636-p.x)*(.56+.49*sin(.9*t)),.013+.087*abs(.64-p.x),.043)
      *(1.-smoothstep(.54,.646,p.x))*smoothstep(.04,.47,p.x);
  let mist=rain(p,t,176.)+.44*rain(p,t*.78,269.);
  rgb+=vec3f(1.,.61,.27)*(.23*sweep+.24*lamp*(1.+.63*sin(4.2*t)));
  rgb+=mix(vec3f(.31,.47,.61),vec3f(1.,.79,.44),smoothstep(.24,.75,p.x))*mist*(.28+lamp+sweep*.37);
  return rgb;
}

// A cell follows a bird through space. Left and right wing bones bend at
// the wrist on each stroke, independently of its position in the flock.
fn flock(p:vec2f,t:f32,depth:f32) -> f32 {
  let xy=vec2f(p.x*1.5+(.176+.048*depth)*t,p.y+.032*t);
  let cell=xy*vec2f(8.2,11.)+depth*6.1;
  let key=floor(cell);
  let n=noise(key);
  let m=noise(key+18.);
  // Cull by the fixed home cell, not the live pixel position. A banked
  // wing can cross the flight path without popping in or out mid-stroke.
  let home=(key+vec2f(.5-depth*6.1))/vec2f(8.2,11.);
  let path=.442+.063*depth+.074*sin(home.x*5.7+depth);
  if(abs(home.y-path)>.115 || n<.32 || home.x<1.26 || home.x>2.93){return 0.;}
  let size=.51+.31*m+.31*depth;
  let phase=t*(12.+m*6.)+n*44.;
  let stroke=sin(phase);
  let offset=vec2f(n*.5+.115+.04*cos(t+n*9.),.32*m+.34+.07*sin(2.1*t+n*8.)-.015*stroke);
  let d=(fract(cell)-offset)*vec2f(1.,.75)/size;
  let wing=abs(d.x);
  let bank=.33*sin(n*15.+t*2.);
  let dy=d.y-bank*d.x;
  let reach=.177+.015*m-.044*abs(stroke);
  let tip=smoothstep(.055,.192,wing);
  let bend=wing*(stroke*.81-.30)+tip*(.083-.064*sin(phase+.85));
  let chord=(.018+.011*sin(wing*32.))*(1.-.85*tip);
  let profile=belt(dy-bend,chord,.009)*(1.-smoothstep(reach-.023,reach,wing));
  let body=1.-smoothstep(.62,1.16,length(vec2f(d.x*31.,(dy-.01)*19.)));
  let tail=belt(dy-.047,.012,.01)*belt(d.x-.011,.036,.011);
  return max(max(profile,body),tail)*(.62+.26*depth);
}
fn sunrise(p:vec2f,t:f32) -> vec3f {
  let sun=vec2f(.728,.424);
  let upper=1.-smoothstep(.48,.547,p.y);
  let rise=upper*(1.-smoothstep(.79,.848,p.x))*smoothstep(.51,.66,p.x);
  let q=p+vec2f(0.,.0076*t*rise);
  var rgb=picture(q)*(.88+.027*t);
  let halo=light((q-sun)*vec2f(7.,5.));
  rgb+=vec3f(.12,.053,.018)*halo;
  let birds=max(flock(p,t,0.),flock(p,t,1.));
  return mix(rgb,vec3f(.066,.033,.053)+vec3f(.24,.075,.01)*halo,vec3f(birds*upper));
}
@fragment fn fragment(@builtin(position) xy:vec4f) -> @location(0) vec4f {
  let p=xy.xy*shot.gate.xy+shot.gate.zw;
  if(any(p<vec2f(0.))||any(p>vec2f(1.))){return vec4f(.01,.01,.01,1.);}
  let t=shot.cue.x;
  let film=shot.cue.y;
  var col:vec3f;
  if(film<.5){ col=rail(p,t); }
  else if(film<1.5){ col=port(p,t); }
  else{ col=sunrise(p,t); }
  let grain=noise(xy.xy+floor(t*24.)*14.)-.5;
  col+=vec3f(.033*grain);
  let edge=p-vec2f(.53,.46);
  let vignette=1.-.45*dot(edge,edge);
  return vec4f(col*vignette,1.);
}
`
