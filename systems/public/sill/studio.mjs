// Light from the street and the sea. All surface coordinates are in metres.
export const studio=/* wgsl */`
// The coast is at infinity. Project the viewing ray on a virtual sea plane below
// the apartment so the nearest wave crests also show parallax as the eye moves.
fn coast(eye:vec3f)->vec3f {
  let u=-eye.x;
  let h=-eye.y+.008;
  let t=v.eye.w;
  let sky=mix(vec3f(.962,.968,.991),vec3f(.512,.767,.952),smoothstep(-.05,.48,h));
  let cloudField=cloud(vec2f(u*5.+t*.0013,h*21.))+.15*cloud(vec2f(u*62.,h*131.));
  var paint=mix(sky,vec3f(1.,.993,.984),smoothstep(.56,.718,cloudField)*exp(-abs(h-.092)*5.5));
  if(h<0.){
    let range=12./max(.001,-h);
    let water=v.eye.xz-eye.xz*range;
    let q=water*vec2f(.336,1.02);
    let swell=cloud(q*.048+vec2f(0.,t*.081));
    let ripple=noise(q+vec2f(-.127*t,.24*t)+swell*2.3);
    let wave=cloud(q*.376+vec2f(.19*t,-.143*t)+swell*1.7);
    let near=smoothstep(.0,.142,-h);
    let deep=mix(vec3f(.48,.696,.842),vec3f(.115,.553,.713),near);
    paint=deep+(.38*(wave-.5)+.36*(swell-.5)+.19*(ripple-.5))*near;
    let glint=exp(-6.*abs(u-.447));
    paint+=vec3f(.88,.784,.663)*glint*(.22+smoothstep(.651,.813,ripple*.58+wave*.42)*1.36);
    paint=mix(paint,vec3f(.845,.933,.972),exp(h*146.)*.56);
  }
  if(u< -.033){
    let land=cloud(vec2f(u*16.,.35))+noise(vec2f(u*81.,.125))*.35;
    let coastLine=-.044-.215*(u+.207)+.024*(land-.865)+.011*sin(u*26.);
    let shore=-.086+.121*(u+.218)+.011*(land-.632)+.007*sin(u*91.);
    let cliff=coastLine-smoothstep(-.232,-.101,u)*.047;
    if(h<cliff && h>shore-.004){
      let grass=cloud(vec2f(u,h)*vec2f(92.,126.));
      let inland=smoothstep(.0,.052,h-shore);
      let city=vec2f(u*85.,h*162.);
      var hills=mix(vec3f(.467,.501,.509),vec3f(.275,.375,.333),inland)+.342*(grass-.5);
      hills=mix(hills,vec3f(.477,.615,.686),smoothstep(-.5,-.146,u)*.65);
      if(inland<.82 && u< -.395 && noise(floor(city))>.53){
        hills=vec3f(.892,.846,.755)*(.669+.33*fract(city.x));
      }
      paint=mix(vec3f(.935,.976,.98),hills,smoothstep(-.004,.002,h-shore));
    }
  }
  return paint;
}
fn plaster(q:vec2f)->f32 {
  let d=cloud(q*.892);
  return .31*d+.21*cloud(q*3.77+d)+.19*cloud(q*12.3)+.121*noise(q*51.)+.083*noise(q*122.)+.095*noise(q*416.);
}
fn sheen(p:vec3f,r:vec3f,kiln:bool)->vec3f {
  if(kiln){
    let hit=p+r*(p.x+3.434)/max(-r.x,.001);
    let opening=smoothstep(-1.45,-1.27,hit.z)*(1.-smoothstep(4.26,4.44,hit.z))*
      smoothstep(.0,.22,hit.y)*(1.-smoothstep(2.59,2.87,hit.y))*smoothstep(.0,.302,-r.x);
    let grille=select(.48+.445*sin(hit.z*68.),1.,hit.z>.423 && hit.z<1.56);
    return vec3f(1.,.766,.527)*opening*(.5+.431*grille);
  }
  let hit=p+r*(p.z+2.788)/max(-r.z,.001);
  let opening=(1.-smoothstep(2.82,3.15,abs(hit.x)))*smoothstep(.476,1.013,hit.y)*
    (1.-smoothstep(2.35,2.77,hit.y))*smoothstep(.0,.285,-r.z);
  return vec3f(.85,.967,1.)*opening;
}
fn interior(i:Fragment,albedo:vec3f,illum:vec3f,q:vec2f,grainy:f32,fine:f32,texel:f32)->vec4f {
  let kiln=v.look.w<1.5;
  let kind=u32(i.prop);
  let p=i.p;
  let eye=normalize(v.eye.xyz-p);
  if(kind==19u){return vec4f(coast(eye),1.);}
  if(kind==20u || kind==6u){return vec4f(i.color,1.);}
  var base=albedo;
  var n=normalize(i.n);
  let seed=fract(i.prop);
  var contact=.872;
  var indirect=select(vec3f(.596,.639,.716),vec3f(.273,.194,.15),kiln);
  if(i.uv.x>.0001) {
    contact=clamp((illum.r-.009)*1.27,.086,1.);
    let exterior=illum.g*illum.g;
    let bounce=illum.b*illum.b;
    if(kiln){
      let amber=vec3f(.184,.117,.091)*(.93-.19*n.y);
      indirect=amber+vec3f(1.41,1.435,1.39)*exterior+vec3f(2.38,1.26,.653)*bounce;
    }else{
      let white=vec3f(.327,.361,.414)*(.94-.174*n.y);
      indirect=white+vec3f(1.28,1.47,1.58)*exterior+vec3f(1.28,1.13,.95)*bounce;
    }
    indirect*=mix(.525,1.,contact);
  }
  if(kiln){
    if(p.x< -3.553){indirect=vec3f(.986,.971,.845);contact=.91;}
    // Nine recessed lights. Fade the cone before the edge of the reveal.
    let shelf=1.-smoothstep(.179,.213,abs(p.y-1.542));
    if(shelf>.0 && p.z< -1.945 && p.x> -2.18 && p.x<2.88) {
      let cell=round((p.x+1.902)/.561);
      let toLamp=vec3f(-1.902+.561*cell,1.721,-2.071)-p;
      let diffuse=max(.0,dot(n,normalize(toLamp)));
      indirect+=shelf*vec3f(1.,.568,.229)*(.104+.653*diffuse)/
        (.295+11.*dot(toLamp.xz,toLamp.xz)+dot(toLamp,toLamp));
    }
    let cell=clamp(round((p.x+.88)/1.73),0.,2.);
    let toLamp=vec3f(-.88+cell*1.73,1.922,.102)-p;
    let cone=smoothstep(.425,.968,normalize(toLamp).y);
    indirect+=vec3f(1.,.599,.297)*cone*(.124+.511*max(.0,dot(n,normalize(toLamp))))/(.231+dot(toLamp,toLamp));
  }
  if(kind==17u){
    let d=plaster(q);
    let chip=smoothstep(.563,.673,d);
    base*=vec3f(.823,.913,.934)*(.524+.871*d+.086*grainy);
    base=mix(base,vec3f(.822,.656,.49),chip*.56);
    if(p.x< -6.){
      let bricks=boundary(q*vec2f(3.6,9.2)+vec2f(.5*(floor(q.y*9.2)%2.),0.));
      base*=.79+.227*smoothstep(.01,.076,min(bricks.x,bricks.y));
    }
  }else if(kind==16u){
    let robe=cloud(q*23.+seed*36.);
    base*=vec3f(.793,.937,.912)*(.709+.36*robe+.098*grainy);
    n=normalize(n+vec3f(robe-.5,noise(q*95.)-.5,cloud(q*29.)-.5)*.125);
  }else if(kind==18u){
    base*=.625+.107*noise(q*vec2f(2.4,755.))+.039*grainy;
  }else if(kind==4u && kiln){
    let joints=boundary(q/.775);
    base*=.594+.384*cloud(q*3.6)+.223*grainy;
    base*=.691+.309*smoothstep(.0008,.006+texel,min(joints.x,joints.y));
  }else if(kind==22u){
    let cell=q*39.+vec2f(cloud(q*14.),cloud(q.yx*17.));
    let stone=noise(floor(cell));
    let jitter=vec2f(stone,noise(floor(cell)+vec2f(47.,37.)));
    let distanceToChip=length(fract(cell)-vec2f(.201)-.58*jitter);
    let chips=(1.-smoothstep(.031,.125+min(texel*3.,.082),distanceToChip))*smoothstep(.117,.83,stone);
    base*=.947+.067*grainy+.045*noise(q*153.)-chips*(.135+.264*stone);
  }else if(kind==24u){
    let ink=cloud(q*6.)+.294*cloud(q*19.)+.084*grainy;
    let line=ink+.198*sin(q.y*8.+cloud(q*4.));
    base=mix(vec3f(.962,.945,.881),vec3f(.107,.323,.547),smoothstep(.432,.972,line));
  }else if(kind==23u){
    let field=boundary(q*vec2f(12.,237.)).y;
    base*=.954+.069*grainy-.12*fine*(1.-smoothstep(.01,.16,field));
  }else if(kind==10u){
    let field=plaster(q);
    base*=.863+.276*field;
  }else if(kind==8u){
    base*=.91+.182*cloud(q*24.)-.114*smoothstep(.856,.99,grainy);
  }
  if(kiln && p.y<.003 && p.x> -3.4) {
    let cell=clamp(round((p.x-.07)/.9),0.,2.);
    let fromSeat=abs(p.xz-vec2f(.07+.9*cell,1.04));
    let foot=fromSeat-vec2f(.164);
    contact*=1.-.451*exp(-dot(fromSeat,fromSeat)*12.)-.443*exp(-dot(foot,foot)*483.);
  }
  if(!kiln && p.y<.003){
    let foot=abs(p.xz-vec2f(.887,-1.666))-vec2f(.259,.253);
    let leg=length(foot);
    let lounge=length(p.xz-vec2f(-1.747,.205));
    contact*=1.-.51*exp(-leg*19.)-.49*exp(-lounge*lounge*2.19);
  }
  let direct=max(0.,dot(n,v.sun.xyz));
  var sun=0.;
  if(direct>0.){sun=lit(p,n)*direct;}
  if(!kiln && sun>0.){
    let curtain=p+v.sun.xyz*((-2.559-p.z)/v.sun.z);
    let fold=.56+.24*sin(39.*curtain.x+.423*sin(curtain.y*2.));
    sun*=1.-fold*smoothstep(2.34,2.53,abs(curtain.x)+.129*(curtain.y-.74));
  }
  let lampColor=select(vec3f(2.164,1.894,1.49),vec3f(4.65,3.16,1.754),kiln);
  var rgb=base*base*(indirect*contact+lampColor*sun*mix(.808,1.,contact));
  let r=reflect(-eye,n);
  let rim=pow(max(.0,1.-abs(dot(eye,n))),3.);
  let halfDir=normalize(eye+v.sun.xyz);
  let hot=pow(max(.0,dot(halfDir,n)),58.);
  if(kind==8u || kind==9u || kind==16u || kind==18u || kind==14u){
    let metal=kind==18u || kind==9u;
    let reflection=sheen(p,r,kiln);
    let fresnel=select(.097,.455,metal);
    let highlight=pow(max(0.,dot(n,normalize(eye+normalize(vec3f(-.95,.313,.285))))),24.);
    rgb+=fresnel*(reflection+lampColor*sun*hot+vec3f(1.,.746,.474)*highlight*.67)*contact;
    rgb+=select(.028,.113,metal)*rim;
    if(kiln){
      let lamp=vec3f(-.88+clamp(round((p.x+.88)/1.73),0.,2.)*1.73,1.922,.102)-p;
      let gleam=pow(max(0.,dot(r,normalize(lamp))),76.);
      rgb+=vec3f(1.,.635,.278)*gleam*.46/(.36+dot(lamp,lamp));
    }
    if(metal){
      let band=.118+.223*smoothstep(.26,.841,r.y)+.698*exp(-abs(r.y-.105)*17.);
      rgb+=base*band*contact;
      if(kind==18u && kiln){
        let stripe=1.-smoothstep(.019,.165,abs(1.18*r.x+.372));
        rgb+=vec3f(.376,.339,.267)*stripe*contact;
      }
    }
  }else if(kind==4u || kind==22u) {
    rgb+=sheen(p,r,kiln)*select(.077,.135,kiln)*contact*(.63+.405*grainy);
  }
  let corner=i.clip.xy*vec2f(v.east.w,v.sky.w)-vec2f(.5);
  let vignette=1.-select(.228,.472,kiln)*dot(corner,corner);
  let tint=select(vec3f(.998,1.01,1.037),vec3f(1.,.978,.948),kiln);
  return vec4f(grade(rgb*vignette)*tint+.011*(grainy-.5),1.);
}`;
