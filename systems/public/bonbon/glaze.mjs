// Object coordinates are interpolated before lighting. The foil, cocoa nibs,
// printed arches and cut layers stay fixed to the mould during a turn.
export const shader=`
struct Form {
  x: vec4f, y: vec4f, z: vec4f, origin: vec4f
}
struct Scene {
  view: vec4f,
  forms: array<Form, 8>
}
@group(0) @binding(0) var<uniform> scene: Scene;

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) p: vec3f,
  @location(1) n: vec3f,
  @location(2) world: vec3f,
  @location(3) dye: vec4f
}
@vertex fn mould(@location(0) p:vec3f, @location(1) n:vec3f,
  @location(2) dye:vec4f, @builtin(instance_index) index:u32) -> Out {
  let m=scene.forms[index];
  let basis=mat3x3f(m.x.xyz,m.y.xyz,m.z.xyz);
  let world=basis*p+m.origin.xyz;
  let v=world.y*0.835-world.z*0.55024994;
  let depth=world.y*0.55024994+world.z*0.835;
  return Out(vec4f(world.x*2.0/(scene.view.x*1.20),(-v*2.0/scene.view.y-0.32)/1.32,0.54-depth*0.038,1.0),p,basis*n,world,dye);
}
fn dice(q:vec3f) -> f32 {
  var k:vec3f=fract(q*vec3f(0.1031,0.1030,0.0973));
  k=k+vec3f(dot(k,k.yzx+vec3f(33.33)));
  return fract((k.x+k.y)*k.z);
}
fn velvet(q:vec3f) -> f32 {
  let i:vec3f=floor(q);
  let f:vec3f=fract(q);
  let a:vec3f=f*f*(vec3f(3.0)-2.0*f);
  let x:vec3f=vec3f(1.0,0.0,0.0);
  let y:vec3f=x.zxy;
  let z:vec3f=x.yzx;
  return mix(mix(mix(dice(i),dice(i+x),a.x),mix(dice(i+y),dice(i+x+y),a.x),a.y),
    mix(mix(dice(i+z),dice(i+z+x),a.x),mix(dice(i+y+z),dice(i+vec3f(1.0)),a.x),a.y),a.z);
}
fn sdRect(p:vec2f,b:vec2f) -> f32 {
  let d:vec2f=abs(p)-b;
  return length(max(d,vec2f(0.0)))+min(0.0,max(d.x,d.y));
}
fn band(u:f32,w:f32,aa:f32) -> f32 {
  return 1.0-smoothstep(w-aa,w+aa,abs(u));
}
fn arches(st:vec2f,aa:f32) -> f32 {
  let a:vec2f=fract(st)-vec2f(0.5);
  let b:vec2f=fract(st+vec2f(0.5))-vec2f(0.5);
  let k:f32=min(abs(length(a)-0.434),abs(length(b)-0.434));
  return max(band(k,0.026,aa),max(band(length(a),0.061,aa),band(length(b),0.061,aa)));
}
fn shade(p:vec3f,normal:vec3f,world:vec3f,dye:vec4f) -> vec4f {
  let t:f32=scene.view.z;
  let slide:f32=scene.view.w;
  let id:i32=i32(round(dye.w));
  let aa:f32=clamp(length(fwidth(p)),0.003,0.05);
  if(id==5){
    let d:f32=sdRect(p.xy-vec2f(0.12,0.14),vec2f(3.11,2.11));
    let h:f32=sdRect(p.xy-vec2f(0.194,0.24),vec2f(3.02,2.02));
    let edge:f32=(1.0-smoothstep(2.38,2.73,abs(p.y)))*(1.0-smoothstep(3.34,3.77,abs(p.x)));
    let a:f32=(0.47*(1.0-smoothstep(-0.16,0.279,d))+0.32*(1.0-smoothstep(-0.18,0.71,h)))*edge;
    return vec4f(vec3f(0.095,0.094,0.127)*a,a);
  }
  let grain:f32=dice(floor(p*158.0))-0.5;
  var n:vec3f=normalize(normal);
  let eye:vec3f=vec3f(0.0,0.55024994,0.835);
  let key:vec3f=normalize(vec3f(-0.51,-0.61,0.94));
  let l:f32=dot(n,key);
  var col:vec3f=dye.rgb;
  var rough:f32=0.74;
  var metal:f32=0.0;
  var occlusion:f32=1.0;
  if(id>=30){
    let pulp:f32=velvet(p*29.0);
    let ripple:f32=velvet(p*7.6);
    let dist:f32=dye.x+(0.023*pulp+0.026*ripple-0.024)+0.026*grain;
    var cream:vec3f=vec3f(1.0,0.701,0.69);
    var jam:vec3f=vec3f(0.84,0.012,0.172);
    var shell:vec3f=vec3f(0.507,0.026,0.074);
    if(id==31){
      jam=vec3f(0.964,0.50,0.101);cream=vec3f(0.438,0.21,0.15);shell=vec3f(0.20,0.071,0.046);
    }
    if(id==32){
      jam=vec3f(0.60,0.68,0.146);cream=vec3f(0.82,0.84,0.42);shell=vec3f(1.0,0.824,0.617);
    }
    if(id==33){
      jam=vec3f(0.697,0.401,0.181);cream=vec3f(0.938,0.67,0.364);shell=vec3f(0.35,0.162,0.085);
    }
    if(id==34){
      jam=vec3f(0.97,0.719,0.465);cream=vec3f(1.0,0.863,0.780);shell=vec3f(0.88,0.231,0.359);
    }
    if(id==35){
      jam=vec3f(0.34,0.149,0.094);cream=vec3f(0.718,0.422,0.28);shell=vec3f(0.196,0.076,0.041);
    }
    col=mix(jam,cream,smoothstep(0.49,0.518,dist));
    col=mix(col,shell,smoothstep(0.799,0.832,dist));
    col=col*(0.84+0.22*pulp+0.15*ripple+0.176*grain);
    col+=vec3f(band(dist-0.804,0.016,aa)*0.136+0.17*band(dist-0.522,0.012,aa));
    col+=vec3f(0.28*smoothstep(0.82,0.91,pulp)*band(dist,0.786,aa));
    if(dist<0.5){rough=0.213;n=normalize(n+vec3f(0.092*pulp,0.082*ripple,0.12*grain));}
  }else if(id>=10){
    let mottling:f32=velvet(p*5.9);
    let speck:f32=velvet(p*57.0);
    let v:f32=p.x*0.88+p.y*0.54;
    rough=0.196;
    col=col*(0.873+0.22*mottling+0.05*grain);
    if(id==10){
      let wave:f32=v+sin(p.y*5.0)*0.085+0.18*mottling;
      col*=0.84+0.29*smoothstep(-0.08,0.58,sin(wave*16.7));
      col=mix(col,vec3f(1.0,0.542,0.508),band(wave+0.227,0.019,aa)+band(wave+0.137,0.008,aa));
      metal=smoothstep(0.74,0.873,speck+0.31*band(wave-0.024,0.061,0.04));
      rough=0.069;
    }
    if(id==11){
      let ink:f32=arches(vec2f(v,p.y*0.88-p.x*0.54)*2.53,aa*1.58);
      metal=ink*smoothstep(1.01,1.209,p.z);
      rough=0.283;
    }
    if(id==12){
      let r:f32=length(p.xy);
      col=col*(0.73+0.19*smoothstep(0.1,0.44,r)+0.13*mottling);
      rough=0.185;
    }
    if(id==13){
      col=col*(0.814+0.22*smoothstep(0.1,0.38,length(p.xy)));
      rough=0.259;
    }
    if(id==14){
      col=mix(col,vec3f(0.842,0.007,0.19),smoothstep(0.56,0.845,speck)*smoothstep(0.1,0.84,mottling));
      metal=smoothstep(0.70,0.8,speck+0.29*band(v+0.326,0.081,0.03));
      rough=0.112;
    }
    if(id==15){
      let cocoa:f32=smoothstep(-0.11,0.12,v+0.36*mottling+0.411*grain);
      col=mix(col,vec3f(0.56,0.264,0.119)*(0.70+0.42*speck+0.286*grain),cocoa);
      rough=0.181+0.8*cocoa;
      metal=max(band(v+0.091,0.013,aa),band(v+0.179,0.008,aa));
    }
    if(id==21){
      let ribs:f32=sin(p.x*91.0+sin(p.y*24.0)*0.66);
      col=col*(0.921+0.07*ribs+0.156*grain);
      rough=0.59;
    }
    if(id==22){
      col*=0.95+0.217*grain;
      rough=0.648;
    }
    occlusion=0.45+0.55*smoothstep(0.09,0.809,p.z);
    n=normalize(n+vec3f(0.025,-0.027,0.013)*(mottling-0.52)+vec3f(0.004*grain));
  }else{
    col*=1.0+grain*0.064;
    if(id==2){metal=1.0;}
    if(id==6||id==7){
      let u:f32=(p.x+p.y*0.66+p.z*0.41)*1.89;
      let stripe:f32=band(fract(u)-0.5,0.246,aa*1.7);
      col=mix(vec3f(1.0,0.571,0.723),vec3f(0.898,0.065,0.333),stripe);
      metal=band(fract(u)-0.152,0.02,aa*1.7);
      if(id==7){
        let d:f32=sdRect(p.xy,vec2f(3.005,2.004));
        metal=max(band(d,0.024,aa),band(d+0.084,0.009,aa));
      }
    }
    if(id==3||id==4){
      let cell:vec2f=clamp(floor((p.xy+vec2f(3.0,2.0))*0.5),vec2f(0.0),vec2f(2.0,1.0));
      let cup:vec2f=p.xy-cell*2.0+vec2f(2.0,1.0);
      let contact:f32=scene.forms[2+i32(cell.x+3.0*cell.y)].origin.w;
      occlusion=(0.51+0.49*smoothstep(0.2,0.83,p.z))*(1.0-contact*(1.0-smoothstep(0.63,1.354,length(cup-vec2f(0.061))))*0.68);
      rough=0.49;
    }
  }
  if(id!=7&&world.z<1.16){
    let h:f32=1.0-smoothstep(-0.8,1.01,world.y-0.48+slide*10.1);
    occlusion*=1.0-0.46*h;
  }
  rough=mix(rough,0.196,metal);
  let nv:f32=clamp(dot(n,eye),0.0,1.0);
  let fresnel:f32=pow(1.0-nv,3.7);
  let reflected:vec3f=reflect(-eye,n);
  let u:f32=reflected.x+0.227*sin(1.39*t+world.y*0.411)+world.x*0.043;
  let v:f32=reflected.y+0.128*cos(1.62*t);
  let bevel:f32=0.028+0.253*rough*rough;
  let strip:f32=band(u+0.63+v*0.26,0.086,bevel)*band(v+0.31,0.42,bevel)*smoothstep(-0.16,0.27,reflected.z);
  let fill:f32=band(u-0.718,0.038,bevel)*band(v+0.247,0.413,bevel)*smoothstep(-0.52,0.31,reflected.z);
  let windowLight:f32=band(v+0.92,0.066,bevel)*band(u+0.06,0.528,bevel);
  let shine:f32=pow(max(0.0,dot(reflected,key)),24.0/(0.2+rough*rough*5.0));
  let light:f32=(strip*0.76+fill*0.54+windowLight*0.37+shine*0.48)*(1.0-rough);
  var rgb:vec3f=col*(0.63+0.43*max(l,0.0)+0.086*n.z);
  rgb+=col*vec3f(0.37,0.164,0.132)*max(-l,0.0);
  rgb+=vec3f(0.971,0.899,0.812)*(light+fresnel*0.38+0.125*pow(max(l,0.0),7.0))*(1.0-rough);
  let glint:f32=sin(2.31*world.x+world.y*1.91+1.81*t+n.x*3.0);
  let brass:vec3f=mix(vec3f(0.65,0.322,0.092),vec3f(1.08,0.933,0.535),0.43+0.39*glint+0.133*grain+light+0.24*l);
  rgb=mix(rgb,brass,metal);
  return vec4f(rgb*occlusion,1.0);
}
@fragment fn coat(v:Out) -> @location(0) vec4f {
  return shade(v.p,v.n,v.world,v.dye);
}
`
