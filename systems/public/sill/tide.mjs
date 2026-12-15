// Keelung. The study opens to the sea through three fixed lights.
import {model,finish as f,TAU,add,times,unit} from './model.mjs';

export function tide(){
  const {box,beam,ball,lathe,patch,rand,vary,rotate,leaf,mesh}=model(1.535);
  const chalk=0xe3eced, birch=0xd8b883, sand=0xf5efe4, blue=0x345d85, pewter=0xbebfbc;
  const frame=0xdadbd5, oak=0xbd925c, ink=0x323434;
  const books=[0xc2c7bf,0x436785,0xefe5da,0xe5c78d,0xab9d86,0xf6ebda,0x335472,0x858d86,0xdbb79a,0x6c574d,0x597986];
  const pick=()=>books[Math.floor(rand()*books.length)];
  box([0,-.076,1.2],[6.45,.152,8.69],0xe5d8c4,f.terrazzo);
  box([0,3.12,1.2],[6.45,.196,8.69],sand,f.plaster);
  box([0,1.53,5.516],[6.47,3.06,.202],chalk,f.plaster);
  for(const sign of [-1,1]) {
    box([sign*3.187,1.52,1.2],[.174,3.08,8.46],chalk,f.plaster);
    box([sign*3.088,.042,1.2],[.026,.084,8.46],sand,f.board);
  }
  box([0,.479,-2.907],[6.43,.96,.174],chalk,f.plaster);
  box([0,2.825,-2.907],[6.43,.463,.174],chalk,f.plaster);
  box([0,2.898,-2.541],[6.43,.287,.179],sand,f.plaster);
  for(const y of [.937,2.574]){
    box([0,y,-2.79],[6.24,.064,.189],frame,f.steel,.004);
    box([0,y+(y<1?.038:-.038),-2.80],[6.24,.011,.048],0x777d7b,f.metal);
  }
  for(const x of [-3.068,-1.029,1.029,3.068]){
    box([x,1.75,-2.8],[.046,1.621,.13],frame,f.steel,.004);
    for(const side of [-1,1])box([x+side*.025,1.75,-2.8],[.007,1.622,.066],0x626a6c,f.metal);
  }
  box([0,1.762,-2.828],[6.177,1.617,.004],0xafd4ea,f.glass);
  // A distant vista. This surface receives a ray-dependent ocean and sky, and cannot cast shadows.
  box([0,2.1,-18.45],[91,53,.12],0x729dbd,f.sea);
  for(const side of [-1,1]){
    patch(180,28,(u,v)=>[
      side*(3.096-u*(.627+.372*v)+.049*Math.sin(v*3.74+u*2.)),
      .741+1.971*v+.027*Math.cos(u*39.1)+.068*u*u,
      -2.559+.065*Math.sin(u*48.+.4*v*v)+.018*Math.cos(u*137.)+.049*Math.sin(v*3.974)
    ],0xf5f0db,f.veil);
  }
  // The sliding partition on its track. Bent aluminium corner with an inset pull.
  box([0,3.007,.408],[6.24,.026,.104],0xc7c7bc,f.steel,.003);
  box([2.378,.025,.408],[1.49,.05,.09],frame,f.steel,.004);
  box([1.657,1.369,.408],[.048,2.668,.084],frame,f.steel,.005);
  let last=[1.657,2.703,.408];
  for(let j=1;j<=22;j++){
    const a=Math.PI*.5*j/22,p=[1.937-.28*Math.cos(a),2.703+.28*Math.sin(a),.408];
    beam(last,p,.026,.026,frame,f.steel,12);last=p;
  }
  for(const x of [2.374,3.057])box([x,1.5,.408],[.038,2.971,.074],frame,f.steel,.004);
  patch(22,3,(u,v)=>[1.676+1.425*u,.049+v*(2.926-.28*(1-Math.sqrt(1-Math.pow(Math.max(0,1-u*5.184),2)))),.407],0xd2dcdb,f.reed);
  box([1.681,1.111,.453],[.047,.203,.026],0x717369,f.metal,.006);
  box([1.681,1.111,.469],[.018,.162,.008],ink,f.metal,.004);
  // The desk is continuous across the bookcases, with a shallow drawer at the knee hole.
  box([0,.733,-2.414],[6.188,.046,.807],birch,f.board,.005);
  box([.88,.653,-2.135],[1.58,.102,.19],birch,f.board,.003);
  box([.886,.695,-2.029],[.265,.011,.02],oak,f.board,.003);
  const cells=[-3.071,-2.292,-1.515,-.743,.076,1.697,2.385,3.073];
  for(const x of cells)box([x,.36,-2.404],[.031,.72,.783],birch,f.oak,.003);
  const book=(x,y,z,w,h,d,c,lean=0)=>{
    box([x,y+h/2,z],[w,h,d],c,f.paper,.0017,0,lean);
    const trim=c===0x335472||c===0x436785?0xe8d6ae:0x687475;
    if(!lean) {
      for(let i=0;i<2;i++)box([x,y+.031+i*.011,z+d*.5+.0005],[w*.809,.003,.002],trim);
      for(let i=0;i<7;i++)box([x,y+h-.026-.009*i,z+d*.5+.0006],[w*(.34+.34*rand()),.004,.002],trim);
    }
  };
  const stack=(x,y,z,count)=>{
    for(let k=0;k<count;k++){
      const w=.224+.069*rand(),d=.176+.051*rand(),h=.021+.023*rand(),a=.19*rand()-.095;
      const c=pick();
      box([x,y+h*.5,z],[w,h,d],c,f.paper,.002,a);
      box([x+.002,y+h*.5,z+.006],[w-.003,h-.006,d-.007],sand,f.paper,.001,a);
      y+=h;
    }
  };
  for(let j=1;j<cells.length;j++){
    if(j===5)continue;
    const a=cells[j-1],b=cells[j],width=b-a,x=(a+b)*.5;
    box([x,.356,-2.655],[width,.695,.042],oak,f.oak);
    for(const y of [.032,.341])box([x,y,-2.343],[width,.026,.617],birch,f.board,.002);
    if(j===4){
      box([x,.174,-2.304],[.56,.249,.406],0xc89456,f.linen,.015);
      box([x,.273,-2.108],[.111,.035,.031],oak,f.board,.005);
      ball([a+.149,.42,-2.245],[.117,.067,.08],sand,f.ceramic);
    }else if(j===3)stack(x,.045,-2.188,7);
    else box([x,.181,-2.39],[width-.042,.272,.672],birch,f.board,.004);
    let left=a+(j===4?.293:.028);
    while(left<b-.059) {
      const w=.022+rand()*.039,h=.227+.106*rand(),d=.173+.067*rand();
      if(left+w>b-.023)break;
      book(left+w*.5,.354,-2.083-d*.5-rand()*.03,w,h,d,pick(),rand()<.094?.075:0);
      left+=w+.004+rand()*.007;
    }
  }
  // A spindle chair with a curved, laminated back and woven seat.
  const seat=.887;
  for(const x of [-1,1])for(const z of [-1,1]){
    const a=[seat+x*.259,.007,-1.666+z*.253];
    beam(a,[seat+x*.222,z>0?.746:.419,-1.666+z*(z>0?.268:.22)],.018,.022,oak,f.oak,16);
    beam([seat+x*.23,.312,-1.666+z*.23],[seat-z*.23,.312,-1.666+x*.23],.014,.014,oak,f.oak,12);
  }
  box([seat,.388,-1.67],[.507,.052,.481],oak,f.board,.021);
  box([seat,.43,-1.67],[.473,.063,.468],0xdbba87,f.linen,.03);
  for(let k=0;k<13;k++){
    const a=k/12-.5;
    box([seat+.526*a,.722,-1.382-.148*a*a],[.059,.113-.139*a*a,.038],oak,f.board,.016,a*.524);
  }
  // A deep blue wool lounge. The wraparound back and arms rise along one continuous curve.
  const chair=[-1.747,0,.205],angle=2.307;
  const local=(x,y,z)=>add(chair,rotate([x,y,z],angle,0));
  const cloth=0xf5e2be;
  box(local(0,.108,0),[1.011,.189,.86],ink,f.linen,.091,angle);
  box(local(0,.238,.042),[1.192,.357,1.017],blue,f.linen,.17,angle);
  box(local(0,.39,.118),[.979,.201,.868],0x46759c,f.linen,.099,angle,-.061);
  const wrap=(u,v)=>{
    const a=(u-.5)*4.81,b=v*TAU;
    const radius=.512+.117*Math.cos(b)-.041*Math.cos(a);
    const h=.703+.287*Math.cos(a);
    const y=.102+(h-.099)*(.5+.5*Math.sin(b));
    const x=radius*Math.sin(a)*(1+.458*Math.pow(Math.abs(a)/2.405,6));
    return local(x,y,-radius*Math.cos(a)-.091*y);
  };
  patch(66,28,wrap,blue,f.linen,true);
  for(const sign of [-1,1]) {
    const end=local(sign*.527,.306,.337);
    ball(end,[.127,.205,.111],blue,f.linen,20);
  }
  // Woven throw and the fine tassels falling over the outer arm.
  const drape=(u,v)=>{
    const x=.201+.488*Math.sin(Math.min(1,v*1.87)*1.57);
    const y=.51+.185*Math.sin(Math.min(1,v*1.61)*Math.PI)-.319*Math.max(0,v-.587)*2+.012*Math.sin(u*34.);
    return local(x+.009*Math.sin(u*35.),y,-.013+.334*u+.028*Math.cos(v*5.));
  };
  patch(44,32,drape,cloth,f.linen);
  for(let i=0;i<27;i++) {
    const a=drape(i/26,1);
    beam(a,add(a,[rand()*.013,-.052-.033*rand(),rand()*.012]),.0029,.0022,cloth,f.linen,5);
  }
  const round=[-.775,.329,.97];
  for(let i=0;i<3;i++){
    const a=i*TAU/3,leg=add(round,[Math.sin(a)*.273,-.331,Math.cos(a)*.273]);
    beam(leg,add(leg,[0,.327,0]),.013,.013,pewter,f.steel);
  }
  lathe(round,[[0,-.024],[.292,-.024],[.3,-.019],[.301,.012],[.298,.016],[0,.016]],pewter,f.steel,48);
  stack(-.715,.345,.943,2);
  lathe([-.944,.345,1.02],[[0,0],[.031,0],[.038,.103],[.034,.103],[.028,.008],[0,.007]],0xe5eced,f.ceramic,24);
  function vase(x,y,z,r,h,color) {
    lathe([x,y,z],[[0,0],[.62,0],[.922,.166],[1,.44],[.894,.669],[.492,.839],[.479,.971],[.561,1],[.41,1],[.415,.915],[.81,.5],[0,.081]],color,f.ceramic,32,[r,h,r],.039);
  }
  // Painting tools, still life and an articulated reading light.
  box([-1.339,.768,-2.296],[.503,.024,.266],oak,f.board,.005,-.086);
  beam([-1.374,.781,-2.308],[-1.374,.931,-2.308],.058,.06,0xbba581,f.ceramic,24);
  for(let i=0;i<14;i++){
    const a=[-1.374+rand()*.046-.023,.91,-2.308+rand()*.044-.022];
    const d=[(rand()-.5)*.243,.175+.09*rand(),(rand()-.5)*.151];
    const tip=add(a,d);
    beam(a,tip,.0046,.0055,i%3?oak:blue,f.board,7);
    beam(tip,add(tip,times(d,.109)),.0061,.007,pewter,f.steel,7);
    beam(add(tip,times(d,.109)),add(tip,times(d,.24)),.0085,.001,ink,f.bark,9);
  }
  stack(-1.818,.756,-2.333,5);stack(-.322,.756,-2.275,2);
  box([-.773,.818,-2.337],[.208,.124,.083],ink,f.leather,.008);
  box([-.773,.886,-2.337],[.209,.025,.082],pewter,f.steel,.004);
  for(let i=0;i<3;i++)beam([-.744,.817,-2.306+i*.029],[-.744,.817,-2.248+i*.029],.047-i*.007,.047-i*.007,i===1?pewter:ink,f.metal,26);
  box([-.58,.901,-2.613],[.184,.272,.014],oak,f.board,.003,.124,-.094);
  box([-.579,.901,-2.601],[.168,.255,.008],blue,f.wash,0,.124,-.094);
  for(const sign of [-1,1]) {
    for(let k=0;k<5;k++){
      patch(20,2,(u,v)=>[.503+sign*u*.212,.762+k*.003+(.018+k*.003)*Math.sin(u*Math.PI),-2.358+.272*v],sand,f.paper,sign>0);
    }
  }
  vase(1.204,.756,-2.361,.074,.173,0xdfe7dd);
  beam([1.886,.756,-2.38],[1.886,.796,-2.38],.126,.126,sand,f.metal,32);
  beam([1.886,.786,-2.38],[1.886,1.199,-2.38],.009,.009,sand,f.steel,16);
  beam([1.886,1.199,-2.38],[1.483,1.323,-2.329],.011,.011,sand,f.steel,16);
  ball([1.886,1.199,-2.38],[.024,.024,.024],oak,f.metal);
  lathe([1.459,1.212,-2.329],[[.088,0],[.088,.029],[.08,.087],[.064,.111],[.029,.125],[0,.125]],sand,f.metal,32);
  beam([1.459,1.211,-2.329],[1.459,1.215,-2.329],.083,.083,0xffedb1,f.lamp,28);
  box([-3.065,1.726,-1.204],[.059,1.034,.785],oak,f.board,.005);
  box([-3.027,1.726,-1.204],[.021,.986,.741],sand);
  box([-3.012,1.726,-1.204],[.014,.858,.607],blue,f.wash);
  vase(-2.597,.756,-2.332,.121,.317,0xdfddcd);
  lathe([-2.187,.756,-2.261],[[0,0],[.049,0],[.124,.064],[.12,.068],[.083,.035],[0,.014]],sand,f.ceramic);
  for(let i=0;i<12;i++){
    const origin=[-2.597,1.013,-2.332],d=[rand()*.992-.416,.372+rand()*.471,.679*rand()-.212];
    let previous=origin;
    for(let j=1;j<=8;j++){
      const next=add(add(origin,times(d,j/8)),[.041*Math.sin(i+j*.7),.086*Math.sin(j/2.6),0]);
      beam(previous,next,.0061-j*.0005,.0056-j*.0005,0x62543b,f.bark,6);
      previous=next;
      if(j<4)continue;
      const end=add(next,[.193*rand()-.097,.074*rand()-.024,.116*rand()-.063]);
      beam(next,end,.002,.0014,oak,f.bark,5);
      for(let k=0;k<6;k++){
        const dir=unit([rand()-.5,rand()-.27,rand()-.5]);
        leaf(add(end,times(dir,.034)),times(dir,.032),[.013,.005,.006],vary(0x78914c,.635+rand()*.742));
      }
    }
  }
  // Return wall, drawers and a second seascape behind the entry.
  for(let j=0;j<4;j++){
    const z=3.062+j*.654;
    box([-2.914,1.353,z],[.427,2.704,.65],birch,f.oak,.004);
    box([-2.686,1.176,z+.268],[.031,.416,.028],pewter,f.steel,.004);
  }
  for(const side of [-1,1]){
    box([1.311*side,1.646,5.352],[1.386,1.081,.072],oak,f.board,.005);
    box([1.311*side,1.646,5.311],[1.344,1.037,.018],blue,f.wash);
  }
  return mesh();
}
