import { model, finish as m, add, times, unit, TAU } from './model.mjs';

const oak=0xb47742,teak=0x83512f,ink=0x2c2822,stone=0xb4aba0;
export function courtyard() {
  const {rand,vary,box,beam,lathe,ball,leaf,rotate,mesh}=model();
  const wood=(p,size,color=oak,r=.008,angle=0)=>box(p,size,color,m.board,r,angle);
  const rod=(a,b,r,color=ink,kind=m.metal)=>beam(a,b,r,r,color,kind);
  const orb=(p,r,col,kind)=>ball(p,[r,r,r],col,kind);
  const panel=(x,y,z,w,h,col=oak)=>{
    const n=Math.ceil(w/.59);
    box([x,y,z-.049],[w,h,.095],0x412618);
    for(let i=0;i<n;i++)box([x-w/2+(i+.5)*w/n,y,z+.008],[w/n-.004,h,.024],vary(col,.93+.11*rand()),m.oak,.002);
  };
  // Room shell and the continuous oak portal to the dining room.
  box([0,-.12,.7],[8.1,.24,15.6],0xc7bca9,m.stone);
  box([0,3.65,.6],[8.02,.2,15.6],0xe2d8c7,m.plaster);
  box([-4.03,1.8,.4],[.22,3.7,15.7],stone,m.form);
  box([-2.88,1.79,-2.55],[2.16,3.6,.4],0xb8b1a6,m.form);
  panel(-1.6,1.78,-2.37,.4,3.56);
  panel(2.64,1.78,-2.37,2.58,3.56);
  panel(-.025,3.04,-2.37,2.75,1.04);
  box([-1.635,1.78,-2.83],[.46,3.56,.92],teak,m.oak);
  box([2.62,1.78,-2.83],[2.52,3.56,.9],teak,m.oak);
  wood([-.022,3.055,-2.84],[2.8,1.055,.94],teak);
  wood([0,2.505,-2.82],[2.8,.046,.92],0x663715);
  // Reveal, slatted vestibule and rear walls keep all 360° views enclosed.
  for(const sign of [-1,1]) {
    box([sign*2.82,1.77,5.12],[2.44,3.56,.32],0xc3b9a6,m.form);
    box([sign*1.57,1.52,5.12],[.14,3.06,.48],teak,m.oak,.01);
    for(let i=0;i<13;i++)box([sign*(1.67+i*.166),1.77,5.35],[.064,3.55,.18],oak,m.oak,.006);
    box([sign*3.79,1.8,6.9],[.3,3.6,3.4],stone,m.plaster);
  }
  box([0,3.28,5.12],[3.34,.55,.5],teak,m.board);
  panel(0,1.78,8.23,7.8,3.56,0x9d643e);
  box([0,1.8,8.42],[8.2,3.6,.4],teak,m.oak);
  wood([-.35,.41,7.65],[3.5,.15,.57],teak);
  for(const x of [-1.68,.98])wood([x,.17,7.65],[.17,.34,.45],teak);
  for(let i=0;i<9;i++)box([2.8,1.77,6.56+(i-4)*.23],[.065,3.56,.14],oak,m.oak,.008);
  // Stone sill, sliding glazing and transoms. Every mullion casts from its own mesh.
  box([3.93,1.76,-4.92],[.2,3.62,5.16],0xb9a78d,m.plaster);
  for(const y of [.024,2.87,3.51])box([3.89,y,1.31],[.13,.066,7.56],ink,m.metal,.006);
  for(let i=0;i<=5;i++)box([3.89,1.775,-2.43+i*1.5],[.107,3.55,.057],ink,m.metal,.004);
  box([3.896,1.775,1.32],[.006,3.52,7.46],0xbad0ce,m.glass);
  for(const z of [-.97,2.08]) {
    rod([3.77,.78,z],[3.77,1.42,z],.016);
    for(const y of [.84,1.36])rod([3.77,y,z],[3.89,y,z],.013);
  }
  // Floating shelf. Turned clay, leaves and the shadow gap under its lip.
  wood([-2.875,.43,-2.12],[2.07,.13,.49],0xc48b52);
  box([-2.86,.35,-2.31],[2.08,.035,.04],0xffc475,m.lamp);
  function vase(p,s,col=0x302c25) {
    lathe(p,[[0,0],[.14,0],[.21,.065],[.25,.18],[.245,.29],[.215,.36],[.107,.425],[.093,.449],[.098,.472],[.083,.474],[.081,.414],[0,.36]],col,m.ceramic,36,[s,s,s]);
  }
  function sprig(p,s,count) {
    for(let i=0;i<count;i++){
      let a=p;
      const angle=rand()*TAU, r=(.39+rand()*.68)*s;
      for(let j=0;j<6;j++){
        const b=add(a,[Math.cos(angle)*r/6+rand()*.1-.05,s*(.09+rand()*.18),Math.sin(angle)*r*.043]);
        beam(a,b,.007*s,.004*s,0x5c422b,m.bark,6);
        if(j>1)for(const dir of [-1,1]) {
          const c=add(b,[dir*(.08+rand()*.08)*s,.12*s,rand()*.072*s]);
          beam(b,c,.004*s,.001*s,0x483b27,m.bark,5);
          for(let k=0;k<5;k++) leaf(add(c,[(rand()-.5)*.14*s,(rand()-.5)*.07*s,(rand()-.5)*.1*s]),
            [dir*.05*s,(rand()-.28)*.05*s,0],[0,.017*s,.027*s],vary(0x748735,.62+rand()*.52));
        }
        a=b;
      }
    }
  }
  vase([-2.99,.495,-2.1],1.26);
  sprig([-2.99,1.048,-2.1],1.16,7);
  function books(p,angle=0) {
    for(let i=0;i<3;i++) {
      const a=angle+i*.075;
      box(add(p,[0,.019+i*.043,0]),[.352,.037,.262],[0x633e24,0xc8af85,0x3d473d][i],0,.003,a);
      box(add(p,[0,.019+i*.043,.003]),[.35,.029,.264],0xe6d7bd,0,.002,a);
    }
  }
  books([-2.24,.5,-2.04]);
  books([-1.1,.49,7.62],.25);
  vase([.87,.49,7.66],.88,0xc5b18a);

  // Low linen sectional, individual piped seat pads and down cushions.
  box([-1.22,.012,.85],[4.36,.024,3.55],0xb9aa90,m.rug,.012);
  for(const z of [-.89,2.59]) box([-1.22,.025,z],[4.31,.002,.017],0x836048,m.rug);
  box([-2.73,.1,.94],[.93,.18,3.47],0x412f21,m.board,.04);
  box([-2.74,.205,.94],[1.11,.15,3.6],0xb4a183,m.linen,.055);
  const cushion=(p,s,c,r,angle=0,tilt=0)=>box(p,s,c,m.linen,r,angle,tilt);
  for(let i=-1;i<2;i++) {
    const z=.94+i*1.155;
    cushion([-2.64,.379,z],[1.02,.236,1.154],0xe7dac3,.096);
    cushion([-2.64,.393,z],[1.026,.015,1.148],0xd1bea2,.007);
    cushion([-3.185,.525,z],[.29,.72,1.158],0xcebea4,.09);
    cushion([-2.992,.734,z],[1.115,.634,.265],vary(0xecdfc9,1+.025*i),.131,Math.PI*.5,-.2);
  }
  for(const z of [-.86,2.74])cushion([-2.76,.452,z],[1.17,.49,.22],0xe0cfb4,.092);
  cushion([-2.61,.705,-.4],[.55,.53,.222],0xb28354,.11,1.07,-.3);
  cushion([-2.695,.661,1.91],[.705,.422,.24],0x676e57,.114,1.83,-.35);
  // Walnut table and stoneware tea service, art books and a copper tray.
  wood([-1.09,.155,.61],[1.06,.26,1.06],0x473121,.015);
  wood([-1.09,.353,.61],[1.49,.141,1.55],0x68432d,.02);
  books([-.793,.425,1.018],-.21);
  function bowl(p,s,color) {
    lathe(p,[[0,0],[.06,0],[.063,.018],[.11,.036],[.18,.095],[.202,.15],[.19,.15],[.169,.096],[.12,.067],[0,.039]],color,m.ceramic,36,[s,s,s]);
  }
  bowl([-1.226,.426,.316],1.32,0x8a7254);
  function cup(p,s) {
    lathe(p,[[0,0],[.043,0],[.05,.02],[.055,.12],[.049,.12],[.044,.04],[0,.035]],0x2e312e,m.ceramic,24,[s,s,s]);
  }
  cup([-.626,.426,.515],1.15);
  cup([-.817,.426,.705],1);
  // Danish lounge chair, continuous timber frame and saddle leather.
  function chair(center,angle,lounge) {
    const P=(x,y,z)=>add(center,rotate([x,y,z],angle,0));
    const w=lounge?.398:.253, d=lounge?.355:.21, height=lounge?.339:.439;
    const col=lounge?0xb07037:0xc3894e;
    for(const side of [-1,1]){
      const x=side*w;
      beam(P(x*1.04,.01,d*1.18),P(x,.652,d*.68),.032,.024,col,m.oak);
      beam(P(x*1.04,.01,-d*1.15),P(x,.78,-d*.93),.034,.024,col,m.oak);
      beam(P(x,height+.018,d*.96),P(x,height-.05,-d),.033,.032,col,m.board);
      beam(P(x,.625,d*.89),P(x,.653,-d*.92),.032,.032,col,m.board);
      orb(P(x,.625,d*.89),.032,col,m.board);
    }
    for(const z of [-d*.78,d*.83])rod(P(-w,height-.05,z),P(w,height-.05,z),.032,col,m.board);
    if(lounge) {
      box(P(0,.369,0),[w*1.92,.147,.697],0x633825,m.leather,.07,angle,-.12);
      box(P(0,.638,-.293),[w*1.94,.662,.159],0x573122,m.leather,.076,angle,-.28);
      for(const x of [-.197,.197])orb(P(x,.651,-.21),.016,0x311b15,m.leather);
      rod(P(-w,.786,-d),P(w,.786,-d),.033,col,m.board);
    }else{
      box(P(0,height,0),[.48,.078,.45],0xba935d,m.rug,.036,angle);
      for(const side of [-1,1])rod(P(0,height,-.2),P(.117*side,.765,-.258),.019,col,m.oak);
      let a=P(-w,.632,.145);
      for(let i=1;i<=18;i++){
        const theta=Math.PI*i/18;
        const b=P(-w*Math.cos(theta),.632+.142*Math.sin(theta),.145-.419*Math.sin(theta));
        rod(a,b,.024,col,m.board);
        a=b;
      }
    }
  }
  chair([2.095,0,.309],-.844,true);
  beam([2.937,0,-.559],[2.937,.468,-.559],.185,.105,0x69442e,m.oak,28);
  beam([2.937,.456,-.559],[2.937,.495,-.559],.287,.287,0x6a4328,m.board,36);
  vase([2.923,.496,-.528],.377,0x9a7142);
  // Recessed dining room. Rear pocket of daylight and a ribbed paper lantern.
  box([0,1.8,-7.14],[8,3.6,.24],0x928471,m.plaster);
  box([-2.82,1.78,-5.18],[2.1,3.57,3.86],0x786754,m.plaster);
  panel(2.35,1.78,-6.88,3.03,3.55,0x774929);
  for(let i=0;i<15;i++)wood([0,3.44,-3.36-i*.256],[7.85,.173,.072],teak);
  box([-1.13,1.724,-6.905],[1.15,2.23,.054],0x989456,m.lamp);
  for(let i=0;i<16;i++)box([-1.685+i*.071,1.724,-6.834],[.022,2.23,.05],0x493723,m.oak);
  sprig([-1.35,.58,-6.729],1.36,6);
  for(const x of [-.68,-.1,.48,1.06,1.64,2.22,2.8])box([x,.474,-6.082],[.014,.725,.011],0x3e271c,m.oak);
  for(const x of [1.21,2.16]) {
    box([x,1.72,-6.83],[.817,1.162,.052],0x372720,m.oak);
    box([x,1.72,-6.796],[.774,1.12,.023],0xe4d4b8,m.plaster);
    box([x,1.72,-6.78],[.588,.916,.022],0x70533d,m.form);
    ball([x+.055,1.927,-6.764],[.195,.195,.02],x>2?0xd0ad73:0xac4826,m.plaster,32);
  }
  for(const x of [-1.707,-.57])box([x,1.724,-6.85],[.06,2.285,.078],ink);
  for(const y of [.606,2.84])box([-1.138,y,-6.85],[1.2,.052,.078],ink);
  wood([1.072,.428,-6.374],[3.78,.83,.571],0x67422b);
  vase([.426,.842,-6.353],.75,0xb09e83);
  sprig([.426,1.185,-6.353],.63,4);
  bowl([1.05,.845,-6.246],.93,0x34312b);
  wood([.154,.738,-4.872],[2.331,.091,1.04],0xb77b42,.017);
  for(const x of [-.824,1.13])for(const z of [-4.49,-5.244])beam([x,.01,z],[x,.715,z],.042,.065,oak,m.oak);
  for(const x of [-.43,.718]) {
    chair([x,0,-4.121],Math.PI,false);
    chair([x,0,-5.577],0,false);
  }
  chair([1.53,0,-4.846],-Math.PI*.5,false);
  bowl([0,.79,-4.755],.91,0x553420);
  rod([0,2.5,-4.84],[0,3.56,-4.84],.009);
  const lamp=[];
  for(let i=0;i<48;i++){
    const a=(i/47*.83+.085)*Math.PI;
    lamp.push([.579*Math.sin(a),-.521*Math.cos(a)]);
  }
  lathe([0,1.933,-4.84],lamp,0xffe1af,m.lamp,60);
  for(const y of [1.437,2.428])beam([0,y,-4.84],[0,y+.022,-4.84],.167,.167,0x66482a,m.board,32);
  // Entry wall textile and a recessed brass wall light.
  box([-.43,1.743,8.151],[1.878,1.578,.069],0x443225,m.oak,.013);
  box([-.43,1.743,8.109],[1.813,1.516,.02],0xf5e5cb,m.linen);
  box([-.43,1.743,8.093],[1.512,1.269,.019],0xbd9e77,m.plaster);
  ball([-.43,1.743,8.077],[.468,.468,.012],0xae4526,m.plaster,48);
  for(let i=0;i<8;i++)wood([-.57,1.476-i*.021,8.054],[.947,.008,.019],0x4c3828,.002);
  for(const x of [-2.105,1.54]){
    rod([x,1.245,8.09],[x,2.184,8.09],.023,0xf4c587,m.lamp);
    rod([x,1.704,8.09],[x,1.704,8.23],.064,0x906134,m.metal);
  }
  garden({rand,vary,box,beam,ball,leaf});
  return mesh();
}

function garden({rand,vary,box,beam,ball,leaf}) {
  box([7.94,-.202,1.17],[8.32,.29,14.56],0x54602f,m.moss);
  box([9.78,1.134,1.17],[.24,2.42,14.56],0x9f9a83,m.form);
  for(const z of [-3.692,5.45])box([6.871,1.04,z],[6.01,2.325,.23],0x97957f,m.form);
  for(let i=0;i<57;i++){
    const x=4.39+rand()*4.75,z=-3.44+rand()*8.77,r=.13+rand()*.643;
    ball([x,-.1,z],[r,r*(.24+rand()*.52),r*.87],vary(i%3?0x66752c:0x656357,.63+rand()*.52),i%3?m.moss:m.form,10,.36);
  }
  function crown(p,r,color,n) {
    for(let i=0;i<n;i++) {
      const a=rand()*TAU,rad=Math.sqrt(rand())*r;
      const point=add(p,[Math.sin(a)*rad,(rand()-.42)*r*.47-rad*.2,Math.cos(a)*rad]);
      const b=rand()*TAU,l=.042+rand()*.072;
      leaf(point,[Math.cos(b)*l,(rand()-.5)*l,Math.sin(b)*l],
        [-Math.sin(b)*l*.46,(rand()-.5)*l*.72,Math.cos(b)*l*.46],vary(color,.62+rand()*.63));
    }
  }
  function branch(p,v,len,depth,color) {
    const b=add(p,times(unit(v),len));
    beam(p,b,.085*len,.051*len,0x4a3727,m.bark,depth<2?5:9);
    if(depth===0) {
      crown(b,.459+rand()*.282,color,84);
      return;
    }
    for(let i=0;i<(depth>2?3:2);i++) {
      const a=(i+rand()*.76)*TAU/2.4;
      const d=unit(add(times(v,.58),[Math.cos(a)*.77,.36+rand()*.41,Math.sin(a)*.77]));
      branch(b,d,len*(.66+rand()*.125),depth-1,vary(color,.83+rand()*.32));
    }
  }
  branch([5.289,-.05,-1.768],[-.16,1,.365],1.16,4,0xc97321);
  branch([5.318,-.03,-1.714],[.18,1,-.59],.814,4,0xb74518);
  branch([6.96,-.03,-2.191],[-.29,1,-.36],1.29,4,0x97ac3c);
  for(let i=0;i<52;i++)crown([7.2+rand()*3.61,1.9+rand()*2.166,-3.5+rand()*6.36],1.025,0x9b9e38,104);
  for(let i=0;i<1100;i++){
    const x=4.159+rand()*.916,z=-2.35+rand()*7.44,s=.035+rand()*.233;
    leaf([x,s*.41,z],[0,s*.64,rand()*.082-.041],[.018,.018,.018],vary(0xa0aa49,.42+rand()*.65));
  }
  branch([6.32,0,2.85],[.32,1,-.46],1.42,4,0x8a942d);
  branch([8.79,0,.08],[.12,1,-.31],1.387,4,0xb94d22);
  for(let i=0;i<26;i++)crown([4.4+rand()*5.07,.68+rand()*.79,-3+rand()*8],.668,0x72812e,75);
}
