// The surface, elevation engraving, travelling light and mist share one depth pass.
// Palette is graded for a non-sRGB swap-chain view.
export const shader=/* wgsl */`
struct View {
  orbit: vec4f,
  lens: vec4f,
  clock: vec4f,
}
@group(0) @binding(0) var<uniform> scene: View;
@group(0) @binding(1) var trail: texture_2d<f32>;
@group(0) @binding(2) var field: texture_2d<f32>;
@group(0) @binding(3) var linear: sampler;

struct Vertex {
  @builtin(position) clip: vec4f,
  @location(0) point: vec3f,
  @location(1) slope: vec2f,
  @location(2) horizon: vec3f,
}
@vertex fn vertex(@location(0) p:vec3f, @location(1) slope:vec2f, @location(2) horizon:vec3f)->Vertex {
  let o=scene.orbit;
  let f=scene.lens;
  let x=p.x*o.x-p.z*o.y;
  let y=p.y-1.;
  let z=p.z*o.x+p.x*o.y;
  let depth=scene.clock.x+z*o.z-y*o.w;
  let position=vec2f(x/f.w,y*o.z+z*o.w)*f.z*2.+vec2f(f.x*2.-1.,1.-2.*f.y)*depth;
  return Vertex(vec4f(position,depth*1.001-.15,depth),p,slope,horizon);
}

fn clouds(p:vec2f)->f32 {
  return textureSampleLevel(field,linear,p,0.).r;
}
fn grain(p:vec2f)->vec2f {
  return textureSample(field,linear,p).gb-vec2f(.5);
}
fn contour(alt:f32,thick:f32)->f32{
  let slope=max(.0001,fwidth(alt));
  let line=abs(fract(alt+.5)-.5)/slope;
  return (1.-smoothstep(.0,thick,line))*(1.-smoothstep(.32,.65,slope));
}

@fragment fn fragment(v:Vertex)->@location(0) vec4f {
  let p=v.point;
  let o=scene.orbit;
  let view=scene.clock;
  let night=view.z;
  let t=view.y;
  let eye=vec3f(-o.y*o.z,o.w,-o.x*o.z)*view.x+vec3f(0.,1.,0.);
  let ray=p-eye;
  let dist=length(ray);
  let facing=normalize(ray);
  let uv=p.xz;
  let rock=clouds(uv*.39+vec2f(.02,p.y*.23))-.5;
  let sediment=clouds(uv*.091+vec2f(rock*.018))-.5;
  let pebble=grain(uv*.37+vec2f(p.y*.075));
  let dust=grain(uv*1.09+vec2f(p.y*.1));
  let granite=smoothstep(1.39,1.88,p.y+rock*.33+sediment*.55+.47*length(v.slope));
  let snow=smoothstep(1.98,2.35,p.y+rock*.43+sediment*.35-.1*length(v.slope));
  let bark=pebble.x+.86*dust.y+.6*rock;
  let micro=pebble*.67+dust*.44+grain(uv*.139)*.45;
  let normal=normalize(vec3f(v.slope.x+micro.x,1.,v.slope.y+micro.y));
  let sun=normalize(mix(vec3f(-1.,.566,.58),vec3f(1.,.354,.58),night));
  let dayCone=1.-smoothstep(.415,.568,v.horizon.x);
  let nightCone=1.-smoothstep(.253,.396,v.horizon.y);
  let reach=mix(dayCone,nightCone,night);
  let incidence=clamp(dot(normal,sun)*.92+.08,0.,1.);
  let light=reach*pow(incidence,.85);
  let shadow=clamp(.54+.25*normal.y-.42*v.horizon.z+.15*rock+.14*bark,.24,1.13);
  let sky=mix(vec3f(.119,.27,.337),vec3f(.113,.15,.307),night);
  let moss=mix(vec3f(.177,.34,.218),vec3f(.54,.55,.332),smoothstep(.42,1.72,p.y+sediment*.88+rock*.31));
  let stone=mix(vec3f(.46,.426,.364),vec3f(.86,.815,.697),snow);
  let surface=mix(moss,stone,granite)*clamp(.93+.42*rock+.28*bark+.21*sediment,.41,1.37);
  let reflected=vec3f(.016,.056,.05)*(1.-granite);
  let ambient=(sky*(.64*surface+vec3f(.37))+reflected)*shadow*(1.14-.31*night);
  let ember=mix(vec3f(1.39,.99,.55),vec3f(1.5,.62,.318),night);
  let edge=pow(max(0.,1.-abs(dot(normal,facing))),4.);
  let direct=ember*light*(surface+vec3f(.094+.14*edge));
  var col=ambient+direct;
  let major=contour((p.y+1.)*4.,1.38);
  let minor=contour((p.y+1.)*20.,1.05);
  let topo=(major*.32+minor*.235)*(1.-smoothstep(8.5,13.,dist));
  col=mix(col,mix(vec3f(.78,.883,.766),vec3f(1.,.931,.686),light),topo);
  // Distance to the curve in texels, converted to pixel coverage via the
  // local projected metric. Fading sides follow the slope under perspective.
  let ink=textureSampleLevel(trail,linear,clamp((uv+vec2f(3.,3.75))/6.,vec2f(0.),vec2f(1.)),0.).rg;
  let meter=max(.4,(length(dpdx(uv))+length(dpdy(uv)))*85.33);
  let local=min(meter*1.75,max(meter*.72,length(vec2f(dpdx(ink.x),dpdy(ink.x)))*12.75));
  let gap=ink.x*12.75/local;
  let width=clamp(1680./view.w,1.45,3.25)*clamp(7.2/dist,.78,1.25);
  let shape=(1.-smoothstep(width*.83,width*1.36+.56,gap))*(1.-step(.996,ink.x));
  let progress=fract(.04+t*.34);
  let pulse=exp(-abs(progress-ink.y)*50.);
  let fire=vec3f(1.,.312,.04)+vec3f(.42,.67,.57)*pulse;
  let halo=exp(-gap*.31)*(1.-ink.x);
  col=col*(1.-.47*halo)+(vec3f(.66,.114,.021)+pulse*vec3f(1.,.51,.13))*halo;
  col=mix(col,fire+vec3f(.32,.27,.064)*exp(-gap*.86),shape);
  // Integrate only the portion of each viewing ray between the eye and the rock.
  // A turbulent cloud deck drifts through the lower saddles, below the upper trail.
  let sunward=pow(clamp(.56+dot(facing,sun)*.5,0.,1.),3.);
  let drift=vec2f(-t*.008,t*.0014);
  var mist=0.;
  var gold=0.;
  for(var i=0;i<5;i++){
    let level=.26+.196*f32(i);
    let factor=(eye.y-level)/max(.001,eye.y-p.y);
    let samplePoint=eye.xz+ray.xz*min(factor,1.);
    let billow=clouds(samplePoint*.119+drift+vec2f(level*.035));
    let rim=clouds(samplePoint*.38+drift*2.71+vec2f(billow*.12));
    let density=smoothstep(.15,.57,billow+.31*rim-.39*abs(level-.56)-.385*level);
    let hit=density*smoothstep(-.12,.17,level-p.y);
    mist+=hit;
    gold+=hit*rim*level;
  }
  let veil=(1.-exp(-mist*.61));
  let cloudColor=mix(vec3f(.392,.517,.569),vec3f(.434,.387,.559),night)+
    vec3f(.38,.29,.22)*(sunward+gold*.46);
  col=mix(col,cloudColor,veil);
  let air=1.-exp(-max(0.,dist-4.9)*(.031+.183*smoothstep(8.1,18.,dist)));
  let horizon=mix(vec3f(.467,.614,.727),vec3f(.59,.46,.58),night)+
    sunward*mix(vec3f(.52,.29,.077),vec3f(.585,.165,.058),night);
  col=mix(col,horizon,air);
  let scatter=vec3f(1.,.655,.26)*sunward*clamp(.7+facing.y,0.,.8)*.33;
  col+=scatter;
  col=col*(1.09+.04*night)-vec3f(.024);
  let streak=clouds(facing.xy*vec2f(1.2,7.)+drift*.43);
  let high=mix(vec3f(.28,.585,.699),vec3f(.17,.15,.328),night);
  let low=mix(vec3f(1.,.891,.688),vec3f(.982,.479,.314),night);
  let dome=smoothstep(-.055,.23,facing.y+.062*(.47-streak));
  let horizonLight=mix(low,high,dome)+vec3f(1.,.69,.45)*(sunward*.31+.1*streak);
  col=mix(col,horizonLight,smoothstep(16.,33.,dist));
  return vec4f(col,1.);
}
`
