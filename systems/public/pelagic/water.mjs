// Separate the low-frequency scattered light from the sharply focused tissue.
export const water = /* wgsl */`
struct Frame {
  size: vec2f, t: f32, portrait: f32,
  offset: vec2f, trail: vec2f, late: vec2f, turn: f32, density: f32
}
@group(0) @binding(0) var<uniform> f:Frame;
@group(0) @binding(1) var grain:texture_2d<f32>;
@group(0) @binding(2) var tex:sampler;
@group(0) @binding(3) var source:texture_2d<f32>;
@group(0) @binding(4) var halo:texture_2d<f32>;
@group(0) @binding(5) var linear:sampler;
struct Screen { @builtin(position) p:vec4f, @location(0) uv:vec2f }
@vertex fn field(@builtin(vertex_index) i:u32)->Screen {
  let p=vec2f(f32((i<<1u)&2u),f32(i&2u));
  var o:Screen;
  o.p=vec4f(p*vec2f(2.,-2.)+vec2f(-1.,1.),0.,1.);
  o.uv=p;
  return o;
}
fn blur(uv:vec2f,dir:vec2f)->vec4f {
  var sum=vec4f(0.);
  for(var i=-6;i<=6;i++){
    let d=f32(i);
    sum+=textureSampleLevel(source,linear,uv+d*dir,0.)*(.14*exp(-.057*d*d));
  }
  return sum;
}
@fragment fn across(o:Screen)->@location(0) vec4f {
  return blur(o.uv,vec2f(4.,0.)/vec2f(textureDimensions(source)));
}
@fragment fn down(o:Screen)->@location(0) vec4f {
  return blur(o.uv,vec2f(0.,1.65)/vec2f(textureDimensions(source)));
}
fn noise(p:vec2f)->vec4f {return textureSampleLevel(grain,tex,p,0.);}
fn marineSnow(uv:vec2f,scale:f32,size:f32,speed:f32)->f32{
  let t=f.t*speed;
  let cell=uv*scale+vec2f(.34*sin(uv.y*4.+t)+.2*t,.64*t);
  let data=textureLoad(grain,vec2u(floor(cell)+vec2f(121.,42.))%256u,0);
  let p=fract(cell)-.13-.74*data.xy;
  let d=dot(p,p)/(size*(.33+data.z*data.z));
  return (.25*exp(-.21*d)+exp(-3.*d))*pow(data.w,6.)*(.8+.2*sin(t+data.x*9.));
}
@fragment fn ocean(o:Screen)->@location(0) vec4f {
  let uv=o.uv;
  let m=f.portrait;
  let scene=textureSample(source,linear,uv);
  let glow=textureSample(halo,linear,uv).rgb;
  let aspect=f.size.x/f.size.y;
  let xy=uv*vec2f(aspect,1.);
  let t=f.t;
  let light=mix(vec2f(.79,-.12),vec2f(.77,-.04),m);
  let ray=(uv.x-light.x+.24*uv.y)/(.49+uv.y);
  let rays=noise(vec2f(ray*.137+t*.0019,.21+t*.003)).y;
  let volume=noise(xy*.36+t*.0026);
  let flakes=marineSnow(xy,52.,.0018,.44)+marineSnow(xy,18.,.001,.38)+.49*marineSnow(xy,8.,.0015,.25);
  let bg=vec3f(.001,.009,.037);
  let beam=exp(-2.26*abs(ray)-1.86*uv.y)*(.21+.94*rays+.32*volume.y);
  let bloom=exp(-2.61*length((uv-mix(vec2f(.72,.415),vec2f(.53,.29),m))*vec2f(1.,1.25)));
  let wash=exp(-3.6*length((uv-vec2f(1.,.64))*vec2f(1.25,1.)));
  var col=bg+beam*vec3f(.001,.435,.752)+bloom*vec3f(.015,.071,.269)+wash*vec3f(.141,.014,.267);
  col+=vec3f(.003,.018,.074)*volume.y*volume.z;
  col+=vec3f(.38,.69,.89)*(flakes*.82+.029*volume.x*volume.x*volume.x)*(.53+.61*bloom);
  col=col*(1.-scene.a*.86)+scene.rgb*.83+glow*.245+max(glow-.44,vec3f(0.))*.27;
  // Shoulder keeps the fine ribs readable in the brightest highlights.
  col=min(col,vec3f(.62))+.38*(1.-exp(-max(col-.62,vec3f(0.))*2.25));
  let grainValue=textureLoad(grain,vec2u(o.p.xy)%256u,0).w;
  col+=(grainValue-.5)*.022;
  return vec4f(col,1.);
}
`;
