// PATCH P–01 • millimetre coordinates, x right, y towards the player, z up.
export const width=376, height=242
export const parts=['keys','drums','dial','echo']
export const finishes={lemon:[.976,.818,.095], mist:[.765,.82,.872], mint:[.48,.815,.684]}
const {min,max,sin,cos,PI}=Math, tau=2*PI
const paper=[.969,.965,.937], ink=[.085,.09,.085], slot=[.045,.044,.04], carbon=[.178,.182,.185], chalk=[.925,.916,.86], amber=[1,.322,.045]
const metal=[.67,.67,.641], light=[1,.99,.92], gum=[.117,.122,.118]
export const background=paper
export const group={keys:1,drums:2,dial:3,echo:4,grill:5,keyboard:6,pad:19,step:25,pointer:41,pixel:45,level:66,play:78,stop:79,knob:80,halo:84,flash:97}
const E=group
const sharps=[1,3,6,8,10], naturals=[0,2,4,5,7,9,11,12]
export const keycaps=Array.from({length:13},(_,i)=>{
  const sharp=sharps.includes(i)
  return {x:12+24.5*(.5+(sharp?(i+1-[1,3,6,8,10].indexOf(i))-1.5:naturals.indexOf(i))),y:sharp?108.4:125.2,z:sharp?36:29,w:sharp?13:23.45,d:sharp?39:78,sharp}
})
export const pads=Array.from({length:6},(_,i)=>({x:239+(i%2)*37,y:75+Math.floor(i/2)*35.5,z:29,w:32.5,d:31}))
export const dials=Array.from({length:4},(_,i)=>({x:92+32.6*i,y:39,z:41,w:26,d:26}))
export const transport=[{x:21,y:57,z:27,w:19,d:16},{x:43,y:57,z:27,w:16,d:16}]
const scale=(c,k)=>c.map(x=>x*k)
// A vector alphabet for the silkscreen, built from connected strokes on a 5×7 grid.
const face={
 A:'062046 1434',B:'06003041423303 3344453606',C:'4130100105163645',D:'06003041453606',E:'40000646 0333',F:'400006 0333',G:'41301001051636454323',H:'0006 4046 0343',I:'0040 2026 0646',J:'4045361605',K:'0006 400346',L:'000646',M:'0600234046',N:'06004640',O:'103041453616050110',P:'06003041423303',Q:'103041453616050110 2446',R:'06003041423303 2346',S:'413010010213334445361605',T:'0040 2026',U:'000516364540',V:'002640',W:'0006234640',X:'0046 0640',Y:'002340 2326',Z:'00400646',
 '0':'103041453616050110 0541','1':'112026 0646','2':'01103041420646','3':'003041423343453606 1333','4':'40300444 4046','5':'400003134344453606','6':'40100105163645443303','7':'004016','8':'103041423313020110 1304051636454433','9':'36454313020110304145',
 '-':'0343','+':'0343 2125','/':'0640','.':'2526','>':'014305'
}
export function model(){
  const vertices=[],indices=[],shades=[]
  let part=0
  function vertex(x,y,z,nx,ny,nz,rgb,kind,u=0,v=0){
    const i=vertices.length/13
    vertices.push(x,y,z,nx,ny,nz,...rgb,kind,part,u,v)
    return i
  }
  function quad(a,b,c,d,buffer=indices){buffer.push(a,b,c,c,d,a)}
  // kind: 0 matte resin, 1 enamel, 2 anodised metal, 3 ink, 4 luminous, 5 rubber ribs, 6 shadow.
  function solid(x,y,z,w,d,h,r,b,c,k=0,n=4){
    r=min(w/2,d/2,r);b=min(r,b,h*.49)
    const count=n===0?48:4*(n+1)
    const ring=(t,z0,ang,dim)=>{
      const rgb=scale(c,dim)
      for(let i=0;i<count;i++){
        const j=n===0?0:Math.floor(i/(n+1))
        const a=n===0?i*tau/count:(j+(i%(n+1))/n)*PI/2
        const dx=cos(a),dy=sin(a)
        vertex(x+(j===0||j===3?1:-1)*(w/2-r)+dx*(r-t),y+(j===0||j===1?1:-1)*(d/2-r)+dy*(r-t),z0,dx*cos(ang),dy*cos(ang),sin(ang),rgb,k,dx,dy)
      }
    }
    const base=vertices.length/13
    ring(b,z,-1.25,.60)
    ring(0,z+b,0,.82)
    ring(0,z+h-b,0,1)
    ring(b*.23,z+h-b*.35,.72,1)
    ring(b,z+h,PI/2,1)
    for(let i=0;i<count;i++){
      const j=(i+1)%count
      for(let f=0;f<4;f++){
        const q=base+count*f
        quad(q+i,q+j,q+j+count,q+i+count)
      }
      if(i>0&&j)indices.push(base+4*count,base+4*count+i,base+4*count+j)
    }
  }
  function disc(x,y,z,r,h,b,c,k=0){solid(x,y,z,r*2,r*2,h,r,b,c,k,0)}
  function shadow(x,y,z,w,d,r,blur,strength,drift=0){
    const a=w/2+3*blur,b=d/2+3*blur
    const point=(u,v)=>vertex(x+u+drift*.65,y+v+drift,z,w/2,d/2,r,[blur,strength,0],6,u,v)
    quad(point(-a,-b),point(a,-b),point(a,b),point(-a,b),shades)
  }
  function print(x,y,z,w,d,c=ink,a=0,k=3){
    const p=(u,v)=>vertex(x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),z,0,0,1,c,k)
    quad(p(-w/2,-d/2),p(w/2,-d/2),p(w/2,d/2),p(-w/2,d/2))
  }
  function line(x,y,z,xx,yy,t,c=ink,k=3){print((x+xx)/2,(y+yy)/2,z,Math.hypot(xx-x,yy-y)+t*.78,t,c,Math.atan2(yy-y,xx-x),k)}
  function text(str,x,y,z,size,c=ink,weight=.92,spacing=6,k=3){
    const s=size/6,base=x-(str.length*spacing-spacing+4)*s/2
    ;[...str].forEach((l,i)=>{
      for(const p of (face[l]||'').split(' ')){
        for(let j=2;j<p.length;j+=2){
          const px=h=>base+(i*spacing+Number(p[h]))*s,py=h=>y+(Number(p[h])-3)*s
          line(px(j-2),py(j-1),z,px(j),py(j+1),weight*s,c,k)
        }
      }
    })
  }
  function screw(x,y,z){
    disc(x,y,z,1.98,.26,.12,gum)
    disc(x,y,z+.18,1.59,.58,.26,metal,2)
    print(x,y,z+.78,2.35,.52,ink,-.59)
    print(x,y,z+.78,2.35,.52,ink,.98)
  }
  // Softbox shadows: broad penumbra, close occlusion and black rubber feet.
  shadow(155,89,0,304,169,11,9,.23,12)
  shadow(155,89,0,302,168,10,4,.28,5)
  shadow(155,89,0,302,170,9,1.7,.34,1.5)
  solid(155,89,1,304,172,7,9,2.3,gum)
  solid(155,89,3,310,178,6.5,10,2.35,[.88,.86,.78],1,10)
  solid(155,89,8.6,309,177,1.6,10,.42,ink,0,10)
  solid(155,89,9.9,310,178,9.1,10,2,[1,1,1],1,10)
  for(const x of [6.8,303.2])for(const y of [6.8,171.2])screw(x,y,19)
  // Rails, connector pins, recess, the anodised lower cassette and the painted face.
  const bays=[[110,124,201,88],[257.5,110.5,85,115],[141,37.5,137,58],[257.5,28,85,37]]
  bays.forEach(([x,y,w,d],i)=>{
    solid(x,y,18.8,w+1,d+1,.54,4,.2,[.27,.27,.25],2)
    solid(x,y,19.26,w,d,.32,3.6,.1,slot)
    for(let j of [-1,1]){
      solid(x,y+j*(d/2-5),19.59,w-5,4.8,1.15,1,.36,metal,2)
      print(x,y+j*(d/2-5),20.76,w-6,.7,gum)
    }
    for(let j=-4;j<5;j++)print(x+j*2.6,y,19.6,1.4,6.5,[.91,.69,.31])
    part=105+i
    shadow(x,y,19.08,w-2,d-2,4,3.1,.4,3.6)
    part=i+1
    solid(x,y,19.65,w-1.8,d-1.8,1.75,3.2,.55,carbon,2)
    solid(x,y,21,w-1.65,d-1.65,1.5,3,.62,i===0?gum:[1,1,1],i===0?0:1)
    part=0
  })
  // Logo, transport, seven-segment display, orange VU meter.
  for(let i=0;i<4;i++)print(13.1+i*2.55,16,19.04,1.98,8.8,ink,.30)
  text('PATCH',41.15,16,19.04,6.9,ink,1.34,6.53)
  text('01',64.6,14,19.04,2.8,ink,1)
  solid(38.8,34.5,18.92,55,19.8,1.6,2.55,.55,carbon)
  solid(38.8,34.5,20.38,53.4,18.1,.6,1.85,.29,[.048,.055,.05],2)
  for(let i=0;i<3;i++){
    for(let j=0;j<7;j++){
      part=E.pixel+i*7+j
      const dx=[0,3,3,0,-3,-3,0][j],dy=[-5.5,-2.8,2.8,5.5,2.8,-2.8,0][j]
      print(19+i*9.1+dx,34.5+dy,21.04,dx?1.18:5.5,dx?4.94:1.18,[1,.414,.12],0,4)
    }
  }
  part=0
  text('BPM',47.1,30.4,21.05,2.13,[1,.56,.24],1.2,6.5,4)
  for(let i=0;i<12;i++){
    part=E.level+i
    print(42+i*1.83,39.6,21.05,1.16,1.05,[1,.41,.087],0,4)
    for(let j=1;j<5;j++)print(42+i*1.83,39.6-j*1.55,21.05,1.16,1.02,[1,.43,.1],0,4)
  }
  part=0
  transport.forEach(({x,y,z,w,d},i)=>{
    solid(x,y,19,w+1.5,d+1.5,.8,3.6,.3,ink)
    shadow(x,y,19.05,w,d,2.5,1.4,.4,2.9)
    part=E.play+i
    solid(x,y,19.6,w,d,z-19.6,3,1.1,i?chalk:amber)
    if(i)print(x,y,z+.05,5,5)
    else for(let j=0;j<12;j++) print(x-2.25+j*.49,y,z+.05,.56,7-j*.56)
    part=0
  })
  for(let i=0;i<4;i++)solid(56.5+i*3.05,57,18.9,1.68,14,.45,.82,.2,gum)
  for(let i=0;i<16;i++){
    const x=18.4+i*12.2
    part=0
    solid(x,74.1,18.94,9.35,3.55,.75,1.12,.27,ink)
    part=E.step+i
    solid(x,74.1,19.6,7.95,2.36,.66,.82,.28,[1,.38,.048],4,2)
    part=0
    if(!(i%4))print(x-5.68,74.1,19.06,.62,5.8)
  }
  // Double-action keybed. The shorter keys sit above the long keys.
  keycaps.forEach(({x,y,w,d,z,sharp},i)=>{
    const j=naturals.indexOf(i)
    part=1
    if(!sharp)shadow(x,y,22.52,w,d,2.4,1.14,.65,1.8)
    part=E.keyboard+i
    solid(x,y,sharp?29:22.56,w,d,sharp?7:6.44,sharp?1.85:2.6,sharp?1.08:1.44,sharp?[.092,.096,.106]:carbon)
    if(!sharp){
      text('CDEFGABC'[j]+(j===7?'4':'3'),x,153,z+.04,3.4,chalk,.96)
      print(x,160,z+.04,7,.86,j===0?amber:metal)
      part=E.flash+j
      print(x,141,z+.05,4.9,1.38,[1,.41,.1],0,4)
    }else{
      print(x,120,z+.03,4.55,1,metal)
      part=1
      shadow(x,y,29.1,w,d,2,1.8,.65,3.6)
    }
  })
  part=2
  pads.forEach(({x,y,z,w,d},i)=>{
    const c=[chalk,chalk,carbon,carbon,amber,amber][i],label=i===2||i===3?chalk:ink
    part=2
    solid(x,y,22.36,w+2,d+2,1.11,5.4,.51,gum)
    shadow(x,y,22.58,w,d,4.8,1.36,.42,2.38)
    part=E.pad+i
    solid(x,y,23,w,d,6,4.7,1.8,c)
    text('0'+(i+1),x-8.2,y-8,z+.04,3.65,label,1.14)
    text(['HAT','RIM','SNARE','CLAP','KICK','TOM'][i],x,y+7,z+.04,3.16,label,1,6.7)
    print(x+8.2,y-8,z+.04,4.2,1.12,label)
  })
  // Ribbed dials and engraved tick marks.
  dials.forEach(({x,y,z},i)=>{
    part=3
    for(let j=-10;j<=10;j++){
      const a=j*.24
      print(x+13.93*sin(a),y-13.93*cos(a),22.54,j%5===0?1.01:.58,j%5===0?3.79:2.35,ink,a)
    }
    text(['TONE','DECAY','DRIVE','MIX'][i],x,58,22.54,3.25,ink,1.22,6.78)
    shadow(x,y,22.56,22,22,11,2.8,.47,6)
    shadow(x,y,22.56,23,23,11.5,1.17,.43,1.55)
    disc(x,y,22.51,11.9,1.5,.54,gum)
    disc(x,y,23.7,11.2,3.15,.7,metal,2)
    part=E.knob+i
    disc(x,y,25.5,11.18,15.5,1.4,i===3?amber:carbon,5)
    disc(x,y,40.99,8.67,.55,.27,i===3?amber:carbon)
    part=E.pointer+i
    print(x,y,41.6,1.31,8.33,i===3?ink:chalk)
  })
  // Delay insert replaces the passive vent.
  part=4
  solid(257.5,28,22.52,78,29,.88,2,.4,gum)
  for(let i=0;i<5;i++)print(229+i*6,28,23.44,3.62,18-i*3,[1,.422,.18],0,4)
  text('ECHO',277,28,23.46,6.25,chalk,1.24,6.85)
  part=5
  solid(257.5,28,19.6,83.5,35.5,2.5,3.6,.85,[1,1,1],1)
  for(let j=0;j<11;j++){
    const x=222.8+j*3.76
    solid(x,28,22.04,2.12,21,.48,1,.16,ink,0,2)
    print(x-.22,28,22.57,.76,19.8,slot)
  }
  text('P-01',280.6,25,22.13,6.2,ink,1.43,6.42)
  text('STEREO',280.6,33,22.13,2.74,ink,1.13,7.4)
  const opaque=indices.length
  indices.push(...shades)
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),opaque}
}

export const clamp=x=>max(0,min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const paths=[[-35,40,12],[50,9,14],[-5,-36,17],[39,-26,12]]
export const factory={finish:'lemon',keys:true,drums:true,dial:true,echo:false}
export const defaults=[.61,.39,.18,.74]
export function pose({kit=factory,time=3,intro=4,bpm=112,step=0,count=16,press=[],knobs=defaults,travel=[0,0,0,1],hover=-1,playing=false}={}){
  const u=new Float32Array(128*4)
  const zoom=1-.266*(1-ease((intro-.2)/1.72))
  const a=-.257+.017*sin(time*.83),b=.91+.015*sin(time*.74+.3)
  u.set([cos(a),sin(a),cos(b),sin(b),zoom,1.7*sin(time*.9),time,0,...finishes[kit.finish],0],112*4)
  function move(i,x=0,y=0,z=0,k=1){u.set([x,y,z,k],i*4)}
  function follow(i,root,z=0,k=1){
    move(i,u[root*4],u[root*4+1],u[root*4+2]+z,u[root*4+3]<0?-1:k)
  }
  move(0)
  paths.forEach(([x,y,z],i)=>{
    const p=1-ease((intro-[.17,.44,.7,.56][i])/.93)
    const s=travel[i]
    const offset=p+s*s*9.6, lift=ease(p*3.5)+ease(s*5)*1.6
    move(i+1,x*offset,y*offset,z*lift,s>=1?-1:1)
    move(105+i,x*offset,y*offset,0,s>=1?-1:1)
  })
  move(E.grill,0,0,0,travel[3]>.38?1:-1)
  const hit=i=>clamp(press[i]||0)
  keycaps.forEach(({sharp},i)=>{
    follow(E.keyboard+i,1,-(sharp?4.7:4.35)*hit(i),1+.44*hit(i)+(hover===i?.23:0))
  })
  naturals.forEach((n,i)=>follow(E.flash+i,1,-4.35*hit(n),.15+hit(n)*1.82))
  pads.forEach((_,i)=>follow(E.pad+i,2,-4.27*hit(i+13),1+.36*hit(i+13)+(hover===13+i?.15:0)))
  for(let i=0;i<16;i++)move(E.step+i,0,0,0,i===step?2.3:i>=count?.058:.19+.35*max(0,1-((step-i+count)%count)/3))
  dials.forEach((_,i)=>{
    follow(E.knob+i,3,0,hover===19+i?1.17:1)
    follow(E.pointer+i,3,0,.16+knobs[i]*4.8)
  })
  for(let i=0;i<3;i++){
    const bits=[63,6,91,79,102,109,125,7,127,111][String(bpm).padStart(3,'0')[i]]
    for(let j=0;j<7;j++)move(E.pixel+i*7+j,0,0,0,bits&(1<<j)?1.29:.082)
  }
  for(let i=0;i<12;i++){
    const k=.5+.24*sin(time*8+i*.55)+.24*cos(time*12+i*.51)
    move(E.level+i,0,0,0,.14+.88*k)
  }
  move(E.play,0,0,playing?-2.8:0,playing?1.18:1)
  move(E.stop)
  return u
}
export function screen(x,y,z,u){
  const [c,s,b,a,k,dy]=u.subarray(448)
  const xx=c*(x-155)-s*(y-89),yy=s*(x-155)+c*(y-89)
  return [width*.5+xx*k,height*.5+(a*yy-b*(z-14))*k+dy,(512-b*yy-a*z)/1024]
}
export function pick(x,y,u){
  const [c,s,b,a,k,dy]=u.subarray(448)
  function over(o,part){
    if(u[part*4+3]<0)return false
    const xx=(x-width*.5)/k,yy=((y-height*.5-dy)/k+b*(o.z+u[part*4+2]-14))/a
    const dx=c*xx+s*yy+155-u[part*4]-o.x,dd=-s*xx+c*yy+89-u[part*4+1]-o.y
    return Math.abs(dx)<=o.w*.5+1&&dd>=-o.d*.5-1&&dd<=o.d*.5+4
  }
  for(const [list,group,offset] of [[dials,E.knob,19],[transport,E.play,23],[pads,E.pad,13],[keycaps,E.keyboard,0]]){
    for(let i=0;i<list.length;i++)if((list!==keycaps||list[i].sharp)&&over(list[i],group+i))return offset+i
  }
  return keycaps.findIndex((o,i)=>over(o,E.keyboard+i))
}
