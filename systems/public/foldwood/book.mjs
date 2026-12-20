/* Mountain post • 12 x 7 two-leaf theatre. Cream laid stock, deep teal
   cloth, copper edges. The x=0 spine rotates both leaves. Inclination
   of every die cut is measured from its own printed foot, in radians.
   Camera sees +y up, +z front. A 4th stop brings the tungsten lamps up. */
const {sin,cos,PI}=Math;
const clamp=x=>Math.max(0,Math.min(x,1));
const ease=x=>(x=clamp(x),x*x*(3-2*x));
const pop=x=>x<=0?0:x>=1?1:1-Math.exp(-5.7*x)*(cos(x*9.5)+.6*sin(x*9.5))*(1-x*x);
const white=[1,1,1,1], bark=[.41,.24,.13,1], pewter=[.07,.28,.24,1], leaf=[.98,.87,.64,1];
const grey=(s,a=1)=>[s,s,s,a];
export function unfold(mesh,rect,t,act,pan,tilt,aspect){
  let count=0;
  function vertex(p,u,v,c){
    mesh[count++]=p[0];mesh[count++]=p[1];mesh[count++]=p[2];
    mesh[count++]=u;mesh[count++]=v;
    mesh[count++]=c[0];mesh[count++]=c[1];mesh[count++]=c[2];mesh[count++]=c[3];
  }
  function quad(name,a,b,c,d,color=white,start=0,end=1,top=0,bottom=1){
    const [u,v,w,h]=rect[name],l=u+w*start,r=u+w*end;
    const u0=v+h*top,u1=v+h*bottom;
    vertex(a,l,u0,color);vertex(b,r,u0,color);vertex(c,r,u1,color);
    vertex(a,l,u0,color);vertex(c,r,u1,color);vertex(d,l,u1,color);
  }
  const woods=ease(act), arch=ease(act-1), night=ease(act-2);
  const turn=1-pop(t/1.08);
  const angle=Math.max(.008,.163*turn+.022);
  const yaw=-.142+.21*woods-.135*arch+.14*night+pan*.092+.021*sin(.55*t);
  const pitch=.388-.081*woods-.07*arch+.065*night+.046*tilt+.008*sin(.64*t);
  const dist=18-2.9*woods-2.9*arch-.83*night;
  const frame=Math.max(15.83,10.15*aspect);
  const focal=36/frame;
  const view=new Float32Array([.42-.44*woods-.22*arch-1.12*night,1.34+.09*woods+.47*arch-.37*night,.0-.12*woods-.2*arch-.94*night,
    dist,cos(yaw),-sin(yaw),cos(pitch),-sin(pitch),focal,focal*aspect,night,0]);
  // Local-to-world transformation around the central binding.
  function book(x,y,z,side=Math.sign(x)){
    const r=angle*side;
    return [x*cos(r)-y*sin(r),x*sin(r)+y*cos(r),z];
  }
  function surface(x){return .086*sin(Math.abs(x)*.82)-.012*Math.cos(x*1.7)}
  function flat(name,x,z,w,h,y,color,side=0){
    const at=(i,j)=>book(x+i*w/2,y,z+j*h/2,side);
    quad(name,at(-1,-1),at(1,-1),at(1,1),at(-1,1),color);
  }
  quad('shade',[-9,-.6,-5.2],[9.2,-.6,-5.2],[9.2,-.6,5.95],[-9,-.6,5.95],grey(.67,.94));
  for(const s of [-1,1]){

    const leafEdge=(x,z,h)=>book(x*s,h,z,s);
    for(const [w,d,y,thick,color] of [[6.16,3.7,-.39,.125,pewter],[6.11,3.65,-.34,.045,[.81,.52,.19,1]],[6.1,3.64,-.29,.041,pewter]]){
      const p=(x,z,h)=>leafEdge(x,z,h);
      flat('white',s*w/2,0,w,2*d,y,color,s);
      quad('white',p(0,d,y),p(w,d,y),p(w,d,y-thick),p(0,d,y-thick),color);
      quad('white',p(w,-d,y),p(w,d,y),p(w,d,y-thick),p(w,-d,y-thick),color);
    }
    for(let i=0;i<20;i++){
      const a=i/20,b=(i+1)/20;
      function page(k,j,layer=0){
        const x=k*(5.94+layer*.012);
        return leafEdge(x,j*(3.5+layer*.011),surface(x)*(1-layer*.045)-layer*.047);
      }
      for(let j=5;j>=0;j--){
        const col=j===0?leaf:grey(.82-j*.04).map((v,i)=>i===3?1:v*leaf[i]);
        const lower=(k,d)=>{let p=page(k,d,j);p[1]-=.057;return p};
        quad('white',page(a,1,j),page(b,1,j),lower(b,1),lower(a,1),col);
        if(i===19)quad('white',page(b,-1,j),page(b,1,j),lower(b,1),lower(b,-1),col);
        if(j>0)quad('white',page(a,-1,j),page(b,-1,j),page(b,1,j),page(a,1,j),leaf);
      }
      quad('page',page(a,-1),page(b,-1),page(b,1),page(a,1),white,.5+s*a/2,.5+s*b/2);
    }
  }
  // Cloth bookmark and an inset gold stripe on a folded ribbon.
  for(const [z,y,end,dy] of [[3.51,.01,3.7,-.07],[3.7,-.07,4.06,-.48],[4.06,-.48,4.46,-.52]]){
    const a=(z-3.5)*.43-2.56,b=(end-3.5)*.43-2.56;
    for(const [x,w,color] of [[0,.39,[.71,.18,.08,1]],[.052,.019,leaf],[.32,.019,leaf]]){
      quad('white',book(a+x,y,z),book(a+x+w,y,z),book(b+x+w,dy,end),book(b+x,dy,end),color);
    }
  }
  // Project each shadow onto the curved leaves, not a flat plane that
  // would disappear through the page at the gutter or above a crease.
  function printShade(name,point,color,cols,rows){
    const project=(u,v)=>{
      const [x,z]=point(u-.5,1-v);
      const k=Math.min(5.92,Math.max(-5.92,x));
      return book(k,surface(k)+.014,Math.min(3.49,Math.max(-3.49,z)));
    };
    for(let j=0;j<rows;j++){
      const v=j/rows,b=(j+1)/rows;
      let p=project(0,v),q=project(0,b);
      for(let i=0;i<cols;i++){
        const u=i/cols,r=(i+1)/cols,pr=project(r,v),qr=project(r,b);
        quad(name,p,pr,qr,q,color,u,r,v,b);
        p=pr;q=qr;
      }
    }
  }
  const pieces=[];
  function card(name,x,z,h,base=0,open=1,options={}){
    if(open<=.001)return;
    const {w=h*rect[name][4],side=Math.sign(x),rot=0,spin=0,ink=white,ground=base===0,thick=.028,flip=false}=options;
    const fold=open*PI/2;
    const cy=cos(rot),sy=sin(rot),cs=cos(spin),ss=sin(spin);
    const y=base+(ground?surface(x):0);
    function pos(u,v,d){
      const i=u*w*.5,j=v*h,ax=i*cs-j*ss,up=i*ss+j*cs;
      const depth=-up*cos(fold)+d*sin(fold);
      return book(x+ax*cy+depth*sy,y+up*sin(fold)+d*cos(fold),z-ax*sy+depth*cy,side);
    }
    if(ground && w<7){
      printShade('shade',(u,v)=>[x+u*w*1.19,z+(.5-v)*Math.min(1.14,w*.68)],grey(.6,.9),8,1);
      if(h>.7&&z>-1.6&&x<4.3){
        printShade(name,(u,v)=>[x+u*w+v*h*.48,z-v*h*(.34+.45*cos(fold))-u*w*sy],[.26,.13,.05,.145],6,3);
      }
    }
    pieces.push({z,draw(){
      const layer=(d,c)=>quad(name,pos(-1,1,d),pos(1,1,d),pos(1,0,d),pos(-1,0,d),c,flip?1:0,flip?0:1);
      if(thick>0){layer(-thick,[.46,.31,.17,1]);layer(-thick*.47,[1,.88,.67,1])}
      layer(0,ink);
    }});
  }
  const rise=(offset,bias=0)=>1-.7*(1-bias)*(1-pop((t-offset)/1.04));
  const sky=rise(.12,.3);
  card('sun',.7,-3.21,2.74,(2.75-2.68*night)*sky,sky,{side:0,thick:.04});
  if(night<.999)for(const [i,x,y,w] of [[1,-3.95,4.15,2.36],[2,3.05,4.57,2.02],[3,-1.64,4.92,1.22]]){
    card('cloud',x+.22*sin(t*.4+i),-3.1,w/2.78,y*sky-.4*night,sky,{side:0,thick:night>.02?0:.04,ink:grey(1,1-night)});
  }
  if(night<.999)for(let j=0;j<3;j++)card('bird',-2.62+j*.52+.32*sin(t*.41+j),-2.89,.21+j*.032,(4.54+sin(t*.93-j)*.15+j*.31)*sky,sky,{spin:sin(t*2.5-j)*.14,side:0,thick:0,ink:grey(1,1-night)});
  card('peaks',0,-2.87,4.05,0,rise(.2,.35),{w:11.55,side:0});
  card('peaks',-.68,-2.58,2.96,0,rise(.31,.28),{w:9.7,flip:true,side:0,ink:[.81,.92,.86,1]});

  const tree=(name,x,z,h,i,rot=0,opening=1)=>{
    const o=rise(.19+(i%6)*.115,.18)*opening;
    const sway=sin(t*1.19+x*2)*.014;
    if(name==='fir')card(name,x,z,h*.98,0,o,{rot:rot+.99,spin:sway,ink:grey(.81),thick:.018});
    card(name,x,z,h,0,o,{rot,spin:sway,flip:i%2===0});
  };
  tree('firs',-3.12,-2.22,3,3,.22);
  tree('fir',2.31,-2.12,3.4,1,-.31);
  tree('oak',3.64,-1.84,3.04,2,-.18);
  tree('firs',-4.38,-1.73,4.33,0,.39);
  const rail=rise(.28,.23),stop=rise(.43,.18);
  const deck=1.08,trackY=deck*sin(rail*PI/2);
  for(const z of [-1.27,-.59]){
    card('bridge',0,z,deck,0,rail,{side:0,w:10.39,thick:.06});
  }
  flat('white',0,-.94,10.37,.62,trackY-.095,bark);
  card('station',-2.86,-1.48,2.53,trackY-.05,stop,{side:0,rot:.012,thick:.075});
  const engine=rise(.55,.16), roll=ease((t-.52)/1.34);
  const trainX=2.22+1.2*(1-roll)-1.35*woods-1.04*arch-.48*night;
  card('train',trainX,-.79,1.26,trackY-.026,engine,{side:0,thick:.072});
  const puffTime=Math.max(0,t-.93);
  for(let i=0;i<5;i++){
    const u=(puffTime*.33+.2*i)%1;
    if(puffTime>0 && puffTime*1.15>u)card('cloud',trainX-1.93+.98*u*u,-.82,.15+.18*u,
      trackY+1.27+u*1.48,1,{side:0,spin:-u*.21,ink:grey(1,(1-ease((u-.65)/.35))*ease(u*12)),thick:0});
  }
  tree('fir',-4.97,-.42,3.19,1,.39);
  tree('firs',4.59,-.28,4.43,2,-.36);
  tree('fir',3.92,.29,2.61,3,-.39);
  tree('oak',-4.29,.53,2.51,3,.22);
  tree('ferns',-2.63,.15,.61,0,.1);
  tree('ferns',2.75,.22,.49,1,-.07);
  tree('ferns',4.38,.52,.99,4,.23);
  tree('ferns',-4.17,.83,.91,0,-.24);
  const woodsRise=pop((act-.04)*1.26);
  tree('firs',-3.36,1.29,3.53,4,.22,woodsRise);
  tree('fir',2.79,1.32,3.74,5,-.35,woodsRise);
  tree('fir',-4.9,1.92,2.74,5,.14);
  tree('fir',4.59,1.67,2.91,4,.11);
  tree('ferns',-3.55,2.54,1.14,5,.2);
  tree('ferns',3.5,2.52,1.13,1,-.16);
  tree('ferns',-4.86,2.96,.67,2,.06);
  tree('ferns',4.86,2.98,.59,4,-.33);
  const mail=rise(.69,.14);
  card('post',-2.15,1.81,1.55,0,mail,{rot:.13});
  // Fox and arch sit on separate scores. The arch unfolds over the path
  // and past the lens as the postmaster walks in from the near leaf.
  const foxX=.05-.57*woods-.36*arch+.97*night;
  const foxZ=2.44-.41*woods-1.35*arch-.83*night;
  const pace=sin(act*PI*7.8)*.05;
  card('fox',foxX,foxZ,2.64,0,rise(.65,.21)+.009*sin(t*2.18),{
    side:0,rot:-.093,spin:.022*sin(t*2.36)+pace,thick:.064});
  const passage=pop((act-1)*1.34);
  if(passage>0){
    const zoom=1+night*.62;
    for(const z of [1.33,1.73])card('portal',-.47-night,z+night*5.8,4.05*zoom,0,passage,{side:0,w:7.63*zoom,thick:.09});
  }
  for(const [x,z,h] of [[-3.87,.63,2.57],[1.82,1.09,1.81]]){
    const open=pop((act-2)*1.34);
    card('lamp',x,z,h,0,open);
    if(night>.28)card('glow',x,z+.075,h*1.38,.03,1,{ink:[1,1,1.02,night],thick:0});
  }
  if(night>0){
    // A wax-sealed die cut lifts off the satchel, arcs toward the box,
    // and lands with its lower edge in the slot when the lamps come on.
    const post=ease((act-2.15)/.81), arc=sin(post*PI);
    const x=(foxX-.35)*(1-post)-2.115*post;
    const z=(foxZ+.09)*(1-post)+1.845*post;
    const y=.65+.666*post+1.7*arc;
    if(post>0){
      card('glow',x,z-.025,1.28,y-.5,1,{side:0,ink:[1,1,1.02,.56*night],thick:0});
      card('letter',x,z,.254+.225*arc,y,1,{side:0,spin:.32*arc*sin(5*post),rot:.13,ink:[1,1,1.02,1],thick:.024});
    }
    for(const [x,y,z,h] of [[-3.86,1.82,.74,2.38],[1.82,1.28,1.18,1.75],[trainX-2.17,1.91,-.69,1.65],[-2.9,2.22,-1.26,2.5]]){
      card('glow',x,z,h,y-h*.5,1,{ink:[1,1,1.02,night*.94],thick:0});
    }
    for(let i=0;i<27;i++)card('star',sin(i*91)*4-.62,.19+sin(i*73),.071+.071*(sin(t*2+i)+1),2.64+1.87*sin(i*71+t*.22),1,{thick:0,ink:[1,1,1.02,night]});
  }
  pieces.sort((a,b)=>a.z-b.z);
  for(const p of pieces)p.draw();
  return {count,view};
}
