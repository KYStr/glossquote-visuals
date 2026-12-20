// A Tainan shophouse. The guest aisle and the space behind the bar connect on the left.
import {model,finish as f,TAU,add,times,unit} from './model.mjs';

export function kiln(){
  const {box,beam,ball,lathe,leaf,rand,vary,mesh}=model(1.31);
  const clay=0xb05c39, elm=0x62412a, iron=0x362b24, copper=0xb3814c;
  const pot=[0x412922,0xb36937,0x6f422f,0x46342c,0xad8c65,0xc5905a,0x624331];
  box([0,-.08,2],[7.06,.16,9.08],0x877464,f.stone);
  box([0,3.48,2],[7.06,.16,9.08],0x5f4431,f.board);
  for(const x of [-3.4,-1.73,.05,1.89,3.4])box([x,3.28,2],[.18,.26,9.05],elm,f.oak,.007);
  box([3.51,1.69,2],[.18,3.42,9.05],clay,f.rust);
  box([0,1.69,6.56],[7,3.42,.15],clay,f.rust);
  box([-3.51,1.69,5.43],[.18,3.42,2.16],clay,f.rust);
  box([-3.51,1.69,-1.99],[.18,3.42,1.13],clay,f.rust);
  // Timber street screens, with a full-height opening and mortised crossing rails.
  function door(z,w) {
    box([-3.48,.23,z],[.078,.44,w],elm,f.board,.006);
    for(const s of [-1,1])box([-3.405,1.41,z+s*(w/2-.038)],[.14,2.82,.076],elm,f.oak,.004);
    for(const y of [.065,.42,.503,1.02,1.11,1.9,1.99,2.08,2.73])
      box([-3.411,y,z],[.107,y<.49||y>2.5?.079:.022,w],elm,f.board,.003);
    const n=Math.round(w/.093);
    for(let k=1;k<n;k++)box([-3.432,1.58,z+w*(k/n-.5)],[.052,2.3,.024],vary(elm,.74+.47*rand()),f.oak,.002);
    box([-3.485,1.6,z],[.007,2.34,w],0xeee9d7,f.glass);
  }
  door(-.965,.93);door(-.046,.91);door(2.28,1.38);door(3.66,1.38);
  for(const z of [-1.46,.41,1.59,4.38])box([-3.394,1.7,z],[.2,3.4,.135],elm,f.oak,.008);
  box([-3.42,3.11,1.46],[.134,.6,5.86],elm,f.board);
  box([-3.35,2.796,1.46],[.25,.12,5.86],elm,f.board,.006);
  box([-3.407,.015,1],[.245,.038,1.2],elm,f.board,.005);
  // Deep reveal with edge trim, a bronze back and the concealed points of light.
  box([0,.672,-2.25],[7,1.345,.48],clay,f.rust);
  box([0,2.575,-2.25],[7,1.66,.48],clay,f.rust);
  box([-2.84,1.545,-2.25],[1.32,.401,.48],clay,f.rust);
  box([3.19,1.545,-2.25],[.62,.401,.48],clay,f.rust);
  box([.35,1.545,-2.397],[5.06,.4,.062],0x916039,f.board);
  for(const y of [1.35,1.74])box([.35,y,-2.18],[5.087,.027,.401],iron,f.metal,.003);
  for(const x of [-2.177,2.877])box([x,1.543,-2.18],[.024,.408,.401],iron,f.metal,.003);
  for(let j=0;j<9;j++)beam([-1.902+j*.561,1.721,-2.071],[-1.902+j*.561,1.729,-2.071],.018,.018,0xffd484,f.lamp,12);
  function jar(origin,r,h,color) {
    lathe(origin,[[0,0],[.67,0],[.7,.04],[.91,.11],[1,.32],[.95,.74],[.84,.83],[.57,.88],[.57,.96],[.63,.985],[.60,1],[.53,.99],[.50,.93],[.8,.74],[.8,.3],[0,.07]],color,f.ceramic,28,[r,h,r],.032);
  }
  function handles(center,side,angle,scale,col,arch){
    const point=(x,y,z=0)=>add(center,times([Math.cos(angle)*x+Math.sin(angle)*z,y,-Math.sin(angle)*x+Math.cos(angle)*z],scale));
    let a=point(-side*.068,.06);
    for(let j=1;j<=7;j++){
      const u=j/7,b=point(-side*(.068+u*.087),.06+.058*u*u+.012*u);
      beam(a,b,scale*(.028-.00235*(j-1)),scale*(.028-.00235*j),col,f.ceramic,14);
      a=b;
    }
    beam(a,add(a,[0,.002,0]),.009*scale,.009*scale,0x281709,f.ceramic,12);
    for(let j=0;j<=20;j++){
      const w=j/20;
      const b=arch?point(.097*Math.cos(w*Math.PI),.114+.114*Math.sin(w*Math.PI)):
        point(side*(.079+.068*Math.sin(w*Math.PI)),.085+.046*Math.cos(w*Math.PI));
      if(j)beam(a,b,.008*scale,.008*scale,arch?copper:col,arch?f.metal:f.ceramic,9);
      a=b;
    }
  }
  function teapot(origin,s,col,sign=1,angle=0,arch=false) {
    lathe(origin,[[0,0],[.066,0],[.069,.007],[.087,.015],[.1,.046],[.105,.082],[.099,.101],[.087,.128],[.053,.145],[.055,.155],[0,.155]],col,f.ceramic,36,[s,s,s],.017);
    lathe(origin,[[.056,.156],[.06,.161],[.059,.168],[.037,.177],[0,.18]],col,f.ceramic,32,[s,s,s]);
    ball(add(origin,[0,.191*s,0]),times([.016,.015,.016],s),col,f.ceramic);
    handles(origin,sign,angle,s,col,arch);
  }
  const cup=(center,s,color)=>lathe(center,[[0,0],[.021,0],[.023,.007],[.038,.017],[.045,.044],[.046,.067],[.043,.067],[.04,.033],[.03,.016],[0,.013]],color,f.ceramic,24,[s,s,s],.02);
  for(let j=0;j<15;j++) {
    const x=-1.96+j*.33, o=[x,1.364,-2.16],color=pot[(j*3)%7];
    if(j%3===1)teapot(o,.91+rand()*.174,color,j%2?-1:1,(rand()-.5)*.94);
    else if(j===2||j===8||j===12)cup(o,1.57,color);
    else {
      const h=.163+.09*rand();
      jar(o,.083+rand()*.026,h,color);
      beam([x,1.364+h,-2.16],[x,1.384+h,-2.16],.062,.059,color,f.ceramic,24);
      ball([x,1.39+h,-2.16],[.014,.015,.014],copper,f.metal,12);
    }
  }
  // Individually fired and bevelled vermilion tiles, wrapped around both ends.
  box([.85,.484,.14],[4.793,.896,.888],0x512316,f.matte);
  box([.85,.05,.14],[4.72,.10,.814],iron,f.metal);
  const glazes=[0xaa3720,0x82281b,0x9b2a18,0x8d3025,0x842513,0xa43d22];
  for(let row=0;row<6;row++){
    for(let i=0;i<38;i++) {
      const y=.108+row*.15, r=.003+.002*rand(), color=vary(glazes[Math.floor(rand()*glazes.length)],.87+.31*rand());
      if(i<32)box([-1.475+i*.15,y,.595+rand()*.004],[.146,.147,.026],color,f.glaze,r);
      else box([-1.552-rand()*.005,y,-.235+(i-32)*.15],[.023,.147,.147],color,f.glaze,r);
    }
  }
  for(let j=0;j<4;j++){
    const x=-.919+j*1.176;
    box([x,.476,-.31],[1.17,.876,.016],elm,f.oak,.005);
    box([x,.832,-.338],[.28,.016,.046],copper,f.steel,.004);
  }
  box([.85,.947,.14],[4.887,.046,.997],iron,f.metal,.003);
  box([.85,.991,.14],[4.974,.062,1.034],0xb4ad9e,f.steel,.005);
  for(const x of [.07,.97,1.87]){
    const z=1.04;
    for(const i of [-1,1])for(const j of [-1,1]){
      beam([x+.164*i,.012,z+.164*j],[x+.121*i,.643,z+.121*j],.013,.017,iron,f.metal);
      beam([x+.164*i,0,z+.164*j],[x+.164*i,.032,z+.164*j],.015,.015,copper,f.metal);
      beam([x+.15*i,.205,z+.15*j],[x-.15*j,.205,z+.15*i],.009,.009,copper,f.metal);
    }
    lathe([x,.638,z],[[0,-.019],[.187,-.019],[.211,-.012],[.219,0],[.22,.036],[.21,.05],[.174,.057],[0,.051]],0x644330,f.leather,52);
    beam([x,.632,z],[x,.639,z],.221,.221,copper,f.metal,44);
  }
  for(const x of [-.88,.85,2.58]){
    beam([x,2.047,.102],[x,3.4,.102],.006,.006,iron,f.metal);
    lathe([x,1.931,.102],[[.163,-.005],[.163,.005],[.117,.036],[.064,.054],[.032,.061],[.023,.07],[.018,.116],[0,.116]],copper,f.metal,40);
    beam([x,1.922,.102],[x,1.929,.102],.152,.152,0xffd385,f.lamp,40);
  }
  const board=[.97,1.049,.17];
  box(board,[.509,.054,.36],0x654536,f.stone,.009,-.063);
  teapot([.974,1.077,.164],1.18,0x94552e,1,.17,true);
  for(let j=0;j<3;j++)cup([.265+.16*j,1.022,.207],1.16,0xe5c398);
  jar([-.787,1.022,.13],.087,.114,0x593729);
  jar([-1.055,1.022,.126],.139,.276,0xbda385);
  for(let j=0;j<6;j++){
    let a=[-1.055,1.26,.126];
    const dir=[-.14+.575*rand(),.254+.28*rand(),rand()*.36-.18];
    for(let i=0;i<7;i++){
      const b=add(a,add(times(dir,.143),[.008*i,.021-.008*i,0]));
      beam(a,b,.0033,.0023,0x945627,f.bark,6);
      if(i>1){
        const bud=add(b,[.074*rand()-.037,.04*rand()+.02,.096*rand()-.048]);
        beam(b,bud,.0016,.001,0xad7846,f.bark,5);
        for(let n=0;n<3;n++)ball(add(bud,[rand()*.021,rand()*.023,rand()*.021]),[.007,.009,.0045],vary(0xd9b578,.8+.45*rand()),f.ceramic,6);
      }
      a=b;
    }
  }
  // Cabinet and screen seen when the visitor turns back.
  for(let j=0;j<7;j++){
    const x=-2.85+j*.95;
    box([x,1.34,6.25],[.945,2.68,.16],elm,f.oak,.004);
    box([x+.373,1.28,6.15],[.016,.39,.055],copper,f.metal,.005);
  }
  for(let j=0;j<22;j++)box([3.38,1.68,1.5+j*.209],[.064,3.366,.065],elm,f.oak,.005);
  // A brick lane across the threshold and a canopy that also casts moving shadows.
  box([-6.7,-.112,1],[6.65,.16,16],0xbab4a5,f.stone);
  box([-8.32,1.3,1],[.32,2.66,19],0xc98b6a,f.rust);
  for(let i=0;i<8;i++){
    const z=-6+i*2.22;
    box([-8.086,1.09,z],[.179,2.22,1.25],0x735c42,f.board);
    for(let j=0;j<8;j++)box([-7.982,1.3,z-.511+j*.144],[.055,1.55,.038],0x46392e,f.oak);
  }
  box([-11,3.55,2],[.04,11.2,32],0xffedbb,f.sky);
  for(const z of [-.89,3.77]){
    const trunk=[-5.32,0,z];
    for(let i=0;i<17;i++){
      const end=[-5.5+rand()*2.1,1.82+rand()*2.21,z+rand()*3.2-1.6];
      const fork=add(trunk,[-.17+rand()*.24,1.61+rand()*.83,rand()*.31]);
      beam(trunk,fork,.087,.037,0x655039,f.bark,7);
      beam(fork,end,.029,.007,0x6a5030,f.bark,7);
      for(let j=0;j<99;j++){
        const a=add(end,[rand()-.5,rand()*.722-.32,rand()*1.23-.665]);
        const vec=unit([rand()-.62,rand()-.54,rand()-.5]);
        leaf(a,times(vec,.128),[.017,.052,rand()*.052],vary(0x91ab3d,.48+.97*rand()));
      }
    }
  }
  return mesh();
}
