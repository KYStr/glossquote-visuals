// Units are switch pitches. The keyboard plane is XY, +Z is up.
export const keys = [];
const rows = [
  [['Esc'], ...'1234567890-=', ['Backspace',2],['Del']],
  [['Tab',1.5],...'QWERTYUIOP[]',['\\',1.5],['PgUp']],
  [['Caps',1.75],..."ASDFGHJKL;'",['Enter',2.25],['PgDn']],
  [['Shift',2.25],...'ZXCVBNM,./',['Shift',1.75],['↑'],['End']],
  [['Ctrl',1.25],['◆',1.25],['Alt',1.25],[' ',6.25],['Alt'],['Fn'],['Ctrl'],['←'],['↓'],['→']]
];
for (const [row, labels] of rows.entries()) {
  let left=-8;
  for (const entry of labels) {
    const [label,w=1]=typeof entry==='string'?[entry]:entry;
    const accent=['Esc','Enter','←','↓','→','↑'].includes(label);
    const modifier=Array.isArray(entry)&&![' ','\\'].includes(label);
    keys.push({x:left+w/2, y:row-2, w, label, row, material:accent?2:modifier?1:0});
    left+=w;
  }
}

// A texture sheet of pad-printed legends, with non-stretched industrial marks on long keys.
export function legends() {
  const surface=new OffscreenCanvas(2048,1152);
  const ctx=surface.getContext('2d');
  ctx.fillStyle='white';
  ctx.textBaseline='middle';
  ctx.lineJoin='round';
  ctx.lineCap='round';
  keys.forEach(({label,w,row},index)=>{
    ctx.save();
    ctx.translate((index%8)*256+12,Math.floor(index/8)*128+12);
    ctx.scale(232/(w-.27),104/.73);
    const arrow='←↑↓→'.indexOf(label);
    ctx.strokeStyle='white';
    if(arrow!==-1){
      ctx.translate(.365,.365);
      ctx.rotate(Math.PI*.5*[0,1,3,2][arrow]);
      ctx.lineWidth=.043;
      ctx.beginPath();
      ctx.moveTo(.159,0);ctx.lineTo(-.159,0);ctx.moveTo(-.034,-.122);
      ctx.lineTo(-.159,0);ctx.lineTo(-.034,.122);ctx.stroke();
    } else if(label===' '){
      ctx.translate(w-.89,.47);
      ctx.transform(.91,0,-.21,1,0,0);
      for(let j=0;j<3;j++)ctx.fillRect(.104*j,0,.067,.158);
    } else {
      const small=label.length>1;
      const fontSize=small?(w<1.1?.157:.174):.269;
      ctx.scale(.001,.001);
      ctx.font='bold '+fontSize*1000+'px Arial';
      const legend=label.length===1?label:label.toUpperCase();
      ctx.fillText(legend,117,small?217:229);
      if(row===0&&!small){
        ctx.font='bold 178px Arial';
        ctx.fillText('!@#$%^&*()_+'['1234567890-='.indexOf(label)],122,474);
      }
      if(label==='Enter'||label==='Backspace'){
        ctx.translate((w-.68)*1000,490);
        ctx.lineWidth=34;
        ctx.beginPath();ctx.moveTo(183,label==='Enter'?-113:0);
        ctx.lineTo(183,0);ctx.lineTo(-42,0);ctx.moveTo(34,-76);ctx.lineTo(-42,0);ctx.lineTo(34,76);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
  return surface;
}

const {sin,cos,PI}=Math;
// Rounded ring loft. The slope of each ring defines its machined edge normal.
export function buildMesh(detail=false) {
  const points=[],triangles=[];
  function loft(x,y,w,h,profile,mat,key=-1,part=0,steps=4,dish=0,engrave=false) {
    let lastStart;
    const n=4*(steps+1);
    for (const [z,inset,r,tilt,ao=1] of profile) {
      const start=points.length/12;
      const a=w/2-inset,b=h/2-inset;
      const rad=Math.max(.0003,Math.min(r,a,b));
      for(let j=0;j<n;j++) {
        const c=Math.floor(j/(steps+1)), angle=PI/2*(c+j%(steps+1)/steps);
        const u=cos(angle),v=sin(angle);
        const dx=(c===0||c===3?a-rad:rad-a)+u*rad, dy=(c<2?b-rad:rad-b)+v*rad;
        const s=sin(tilt), f=cos(tilt);
        points.push(x+dx,y+dy,z,u*s,v*s,f, mat,key,part,ao,
          engrave ? dx/(w-.218)+.5:-2, dy/(h-.218)+.5);
        if(lastStart!==undefined) {
          const m=(j+1)%n;
          triangles.push(lastStart+j,lastStart+m,start+j,start+j,lastStart+m,start+m);
        }
      }
      lastStart=start;
    }
    // A curved cap is subdivided into an inset grid between rounded corners.
    if(dish) {
      const [,inset]=profile.at(-1);
      const a=w/2-inset,b=h/2-inset;
      const base=points.length/12;
      for (let j=0;j<=8;j++) for(let i=0;i<=8;i++){
        const dx=(i/4-1)*a,dy=(j/4-1)*b;
        const u=dx/a,v=dy/b,fu=1-u*u,fv=1-v*v;
        points.push(x+dx,y+dy,profile.at(-1)[0]-dish*fu*fv,-dish*2*u*fv/a,-dish*2*v*fu/b,1,
          mat,key,part,1,dx/(w-.218)+.5,dy/(h-.218)+.5);
        if(i&&j){
          const p=base+j*9+i;
          triangles.push(p-10,p-9,p,p-10,p,p-1);
        }
      }
    } else {
      for(let j=1;j<n-1;j++)triangles.push(lastStart,lastStart+j,lastStart+j+1);
    }
  }
  function slab(x,y,w,h,z,t,r,b,mat,key=-1,part=0,steps=3,ao=1) {
    loft(x,y,w,h,[[z,0,r,1.57,ao*.67],[z+t-b,0,r,1.57,ao],[z+t-b*.23,b*.32,r-b*.32,.78,ao],
      [z+t,b,r-b,0,ao]],mat,key,part,steps);
  }
  if(!detail){
    // Lower case, gasket, sand-blasted surround and hot-swap plate.
    slab(0,0,16.41,5.44,.015,.145,.26,.033,6,-1,0,9);
    slab(0,0,16.49,5.52,.14,.14,.254,.026,3,-1,0,9);
    slab(0,0,16.47,5.50,.28,.055,.25,.011,6,-1,0,9);
    loft(0,0,16.55,5.59,[[.33,.064,.25,2.2,.66],[.388,0,.25,1.67,.87],
      [.65,0,.25,1.57],[.684,.008,.24,1.09],[.705,.032,.22,.49],[.71,.065,.191,0],
      [.71,.202,.14,0,.91],[.692,.231,.122,-.7,.71],[.654,.245,.111,-1.57,.54]],3,-1,0,10);
    slab(0,0,16.08,5.1,.654,.018,.14,.009,6,-1,0,6);
    slab(0,0,16.02,5.04,.668,.017,.09,.004,4,-1,2);
    for(const a of [-1,1])for(const b of [-1,1]){
      slab(a*8.127,b*2.641,.142,.142,.709,.012,.071,.01,6,-1,0,7);
      slab(a*8.127,b*2.641,.106,.106,.719,.012,.053,.008,4,-1,0,7);
      slab(a*8.127,b*2.641,.052,.052,.731,.002,.026,.001,6,-1,0,1);
    }
    // Milled front reveal, a long contrasting anodized badge and three bright status windows.
    slab(5.1,2.794,3.14,.022,.402,.196,.01,.006,6);
    slab(5.1,2.805,3.02,.02,.423,.153,.008,.004,2);
    for(let i=0;i<12;i++)slab(3.78+i*.075,2.818,.032,.012,.421,.156,.004,.002,6,-1,0,1);
    for(let i=0;i<3;i++)slab(-7.62+i*.285,2.797,.173,.018,.457,.057,.008,.006,9);
  }
  const list=detail?[{...keys[30],x:0,y:0,w:1,material:0,label:'K'}]:keys;
  for(const [index,{x,y,w,material,label}] of list.entries()){
    const id=detail?38:index;
    const capW=w-.052,capH=.948;
    loft(x,y,capW,capH,[
      [1.012,.015,.108,2.03,.42],[1.043,0,.11,1.64,.63],[1.097,.003,.112,1.48,.78],
      [1.398,.058,.143,1.356,.98],[1.458,.078,.142,1.12],
      [1.49,.10,.128,.666],[1.503,.124,.102,.351],
      [1.508,.143,.081,.14],[1.505,.177,.048,0],[1.505,.189,0,0]
    ],material,id,1,detail?14:5,.031,true);
    if(label==='F'||label==='J')slab(x,y+.222,.218,.036,1.479,.018,.017,.009,material,id,1);
    // Shadowed socket, contact leaf, switch core, and the two beams of a cruciform stem.
    slab(x,y,.831,.831,.686,.025,.082,.009,6,id,2,2);
    slab(x,y,.742,.742,.707,.131,.065,.034,8,id,3,2);
    slab(x,y,.571,.58,.824,.099,.043,.022,6,id,3,2);
    slab(x,y-.214,.267,.066,.879,.144,.025,.012,7,id,3,2);
    slab(x,y,.329,.329,.891,.15,.057,.025,5,id,4,2);
    slab(x,y,.258,.084,1.028,.125,.016,.01,5,id,4,1);
    slab(x,y,.084,.258,1.028,.125,.016,.01,5,id,4,1);
    if(w>1.9)for(const sign of [-1,1]){
      slab(x+sign*(w/2-.43),y,.31,.59,.692,.2,.04,.025,6,id,2,2);
      slab(x+sign*(w/2-.43),y,.214,.26,.88,.119,.03,.014,8,id,3,2);
    }
  }
  const solid=triangles.length;
  for(const [index,{x,y}] of list.entries()){
    const id=detail?38:index;
    loft(x,y,.753,.753,[[.793,0,.06,1.57],[.862,0,.06,1.45],[.893,.045,.05,1.1],
      [.989,.089,.039,.98],[1.014,.125,.04,.22],[1.013,.193,.04,0]],10,id,3,detail?8:3);
    for(const s of [-1,1])slab(x+s*.32,y,.106,.271,.788,.152,.025,.012,10,id,3,2);
  }
  return {vertices:new Float32Array(points),indices:new Uint32Array(triangles),solid};
}
