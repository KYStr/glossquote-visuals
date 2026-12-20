// Artwork for the individual die cuts. All print coordinates are in paper space.
const plates = ['firs','fir','oak','peaks','ferns','station','fox','train'];
export async function printShop() {
  const images = await Promise.all(plates.map(async name => {
    const image = new Image();
    image.src = new URL('./'+name+'.webp',import.meta.url);
    await image.decode();
    return [name,image];
  }));
  const cuts = [];
  for (const [name,image] of images) cuts.push({name,image,width:image.width,height:image.height});
  let seed = 716;
  const rand = () => ((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function cut(name,width,height,draw){
    const image=new OffscreenCanvas(width,height), c=image.getContext('2d');
    const line=(shape,color,weight,fill)=>{
      const p=new Path2D(shape);
      if(fill){c.fillStyle=fill;c.fill(p)}
      if(weight){c.lineWidth=weight;c.strokeStyle=color;c.stroke(p)}
    };
    const box=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    const dot=(x,y,r,color)=>{c.beginPath();c.arc(x,y,r,0,7);c.fillStyle=color;c.fill()};
    draw(c,line,box,dot);
    cuts.push({name,image,width,height});
  }
  const pine='#17493d', gold='#e8a244', cream='#fff3cb', ink='#493330', tan='#be7946';
  cut('white',12,12,(_,l,b)=>b(0,0,12,12,'white'));
  cut('shade',192,192,c=>{
    const g=c.createRadialGradient(96,96,1,96,96,96);
    g.addColorStop(0,'#451906c4');g.addColorStop(.53,'#6c2e0851');g.addColorStop(1,'#8c370000');
    c.fillStyle=g;c.fillRect(0,0,192,192);
  });
  cut('glow',192,192,c=>{
    const g=c.createRadialGradient(96,96,1,96,96,96);
    g.addColorStop(0,'#ffffc8');g.addColorStop(.2,'#ffdc73dc');g.addColorStop(.54,'#ff9b324b');g.addColorStop(1,'#ff8c0000');
    c.fillStyle=g;c.fillRect(0,0,192,192);
  });
  cut('page',1440,840,(c,l,b,d)=>{
    const grad=c.createLinearGradient(0,0,1440,0);
    for(const [k,v] of [[0,'#f3d596'],[.02,'#ffe6b7'],[.23,'#fff4cf'],[.44,'#fff1c9'],[.488,'#edce99'],[.5,'#b4804b'],[.51,'#f2d6a3'],[.58,'#fff2ce'],[.87,'#ffefc5'],[1,'#f1d39b']])grad.addColorStop(k,v);
    b(0,0,1440,840,grad);
    c.lineJoin='round';
    for(let i=0;i<9;i++){
      const x=140+rand()*1170,y=90+rand()*455;
      c.fillStyle=['#b7c780','#abcb8c','#dbdc97'][i%3];c.beginPath();c.ellipse(x,y,280,131,0,0,7);c.fill();
    }
    l('M1010 -10 C590 240 1770 260 1060 546 C730 688 1150 741 876 848 L608 848 C953 720 580 623 921 495 C1584 233 476 240 930 -10Z','#fff7d9',21,'#67b6b0');
    l('M991 -10 C570 230 1720 256 1036 518 C680 657 1119 685 852 840','#3e968e',7);
    for(let i=0;i<58;i++){
      const y=522+rand()*307,x=807+Math.sin((y-520)/90*Math.PI*.64+2.75)*55+rand()*190;
      b(x,y,rand()*39+7,2,'#fff6d989');
    }
    l('M250 287 Q759 442 900 617 Q1000 776 373 838 L76 838 Q603 756 658 667 Q739 580 229 336 Z','#d3aa69',6,'#f2d9a3');
    c.setLineDash([15,11]);l('M280 324 Q1095 637 623 757 Q355 804 215 837','#fff2c6',6);c.setLineDash([]);
    for (let i=0;i<550;i++){
      const x=rand()*1440,y=rand()*840;
      if(y>750 || (x>400&&x<1130))continue;
      if(rand()<.69){l('M'+x+' '+y+'l-5 -11m8 12l4 -9','#7b883b90',3)}
      else d(x,y,rand()*4+2,'#fdf7cc');
    }
    c.strokeStyle='#a9793d';c.lineWidth=2;c.strokeRect(25,24,1390,792);c.strokeRect(31,30,1378,780);
    for(let k=0;k<4;k++){
      c.save();c.translate(k%2?1408:32,k>1?810:30);c.scale(k%2?-1:1,k>1?-1:1);
      l('M0 80 Q22 20 80 0 M9 55 Q29 45 36 35 Q13 33 9 55 M10 10 L24 24','#ac7734',4);
      d(11,11,5,'#a9793d');c.restore();
    }
    for(let i=0;i<17500;i++)b(rand()*1440,rand()*840,rand()*3+.8,1.2,rand()<.5?'#5235181a':'#fff9e754');
  });
  cut('sun',392,392,(c,l,b,d)=>{
    c.translate(196,196);
    for(let i=0;i<24;i++){c.rotate(Math.PI/12);l('M-3 -137L-8 -180L6 -194L4 -138Z',null,0,'#e8912d')}
    d(0,1,119,'#c95623');d(0,-2,117,'#ffad27');
    c.beginPath();c.arc(0,0,105,0,7);c.lineWidth=2;c.strokeStyle='#ffda71';c.stroke();
  });
  cut('cloud',416,150,(c,l)=>{
    c.shadowColor='#b66a2c75';c.shadowBlur=8;c.shadowOffsetY=6;
    l('M20 124 Q8 86 72 87 C78 38 120 24 161 53 C192 -15 294 -12 302 74 Q368 36 378 95 Q419 95 405 124Z','#e2c998',2,'#fffdf0');
    l('M96 125 Q96 85 156 94 Q195 41 256 96 Q302 87 311 125Z',null,0,'#fff7db');
  });
  cut('bird',96,54,(c,l)=>l('M2 4Q27 0 51 29Q67 9 94 19Q65 23 48 50Q37 27 2 4',null,0,pine));
  cut('bridge',1280,212,(c,l,b,d)=>{
    b(0,16,1280,34,ink);b(0,18,1280,6,'#ffd28b');b(0,27,1280,8,'#b37041');
    for(let i=0;i<64;i++)b(i*20,1,13,16,ink);
    for(let i=0;i<5;i++){
      c.save();c.translate(256*i,0);
      l('M0 47H256V212H220V167 A92 94 0 0 0 36 167V212H0Z',null,0,'#7e442b');
      l('M0 47H256V212H231V167 A103 107 0 0 0 25 167V212H0Z',null,0,'#c35a37');
      c.save();c.clip(new Path2D('M0 49H256V212H231V167 A103 107 0 0 0 25 167V212H0Z'));
      for(let j=0;j<11;j++)for(let m=0;m<10;m++)b(m*32-j%2*14,52+j*14,30,12,rand()<.5?'#d57542':'#d16b41');
      c.restore();
      for(let j=0;j<13;j++){
        c.save();c.translate(128,166);c.rotate((j-6)*Math.PI/13);
        l('M-9 -93L-12 -113H12L9 -93Z',tan,2,j===6?'#ffdf9e':'#ebbd7d');c.restore();
      }
      b(5,52,14,160,'#f2c68c');b(236,52,15,160,'#f2c68c');b(0,187,23,21,tan);b(234,187,22,21,tan);
      d(128,42,6,gold);c.restore();
    }
  });
  cut('portal',812,526,(c,l,b,d)=>{
    l('M0 526V386 A406 385 0 0 1 812 386 V526H725V391 A319 298 0 0 0 87 391 V526Z',null,0,'#66352b');
    l('M0 526V386 A406 385 0 0 1 812 386 V526H746V391 A340 321 0 0 0 66 391 V526Z',null,0,pine);
    l('M32 526V386 A374 350 0 0 1 780 386 V526',gold,7);
    for(let i=-9;i<=9;i++){
      c.save();c.translate(406,386);c.scale(1,.95);c.rotate(i*Math.PI/20);
      l('M-23 -347L-28 -399L28 -399L23 -347Z','#603521',4,i%2?'#b24b2c':'#dd7840');
      d(0,-373,6,cream);c.restore();
    }
    for(const x of [0,725])for(let i=0;i<4;i++)b(x,386+i*34,87,28,i%2?'#be6239':'#db8b47');
    l('M350 9H462L438 99H374Z','#79401e',5,gold);d(406,48,23,pine);d(406,48,12,cream);
  });
  cut('post',178,328,(c,l,b,d)=>{
    b(70,90,31,238,ink);b(70,90,8,238,tan);b(40,312,90,15,pine);
    l('M7 178V86A81 81 0 0 1 170 86V178Z','#873428',5,'#b53220');
    l('M19 163V87A68 68 0 0 1 155 87V163Z',gold,3,'#d84d26');
    b(42,66,92,16,ink);b(42,81,92,4,cream);b(66,103,46,30,cream);
    l('M66 104L89 122L112 104','#bc4224',3);b(0,177,178,12,ink);b(0,177,178,4,gold);
  });
  cut('lamp',144,434,(c,l,b,d)=>{
    b(62,88,21,345,pine);b(62,88,5,345,gold);b(39,413,64,20,pine);
    l('M12 74L70 16L131 74L113 187H31Z',ink,6,'#f5911d');
    l('M0 73L71 12L143 73Z',ink,5,pine);b(20,183,104,15,pine);b(0,68,143,12,gold);
    b(64,78,12,105,ink);d(71,15,13,gold);
  });
  cut('star',100,100,(c,l)=>l('M49 0Q53 44 100 50Q53 54 51 100Q46 55 0 51Q45 43 49 0',null,0,'#ffce54'));
  cut('letter',162,106,(c,l,b,d)=>{
    l('M4 4H158V102H4Z','#ae6825',5,'#fff4ca');
    l('M4 102L81 44L158 102Z','#d3a256',3,'#ffebb1');
    l('M4 4L81 67L158 4Z','#ce9550',4,'#fff9db');
    d(81,62,15,'#ad3017');
    l('M81 50L84 58L93 58L86 64L89 73L81 68L73 73L76 64L69 58L78 58Z',null,0,'#ffda66');
  });
  // Pack with gutters for minification. One shared atlas for every hinge.
  const width=4096,height=2048, atlas=new OffscreenCanvas(width,height),ctx=atlas.getContext('2d');
  const rect={};let rows=[];
  for (const cut of cuts.sort((a,b)=>b.height-a.height)){
    const w=cut.width+10,h=cut.height+10;
    let row=rows.find(r=>r.x+w<=width&&h<=r.h);
    if(!row){const y=rows.reduce((a,r)=>a+r.h,0);row={y,x:0,h};rows.push(row)}
    if(row.y+h>height)throw Error('Atlas overflow at '+cut.name);
    const x=row.x+5,y=row.y+5;row.x+=w;
    ctx.drawImage(cut.image,x,y);
    rect[cut.name]=[x/width,y/height,cut.width/width,cut.height/height,cut.width/cut.height];
  }
  return {atlas,rect};
}
