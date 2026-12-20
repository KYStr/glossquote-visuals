// Millimetre ratios in a common 2-unit cell. All pieces, toppings and
// paper folds are indexed meshes. The stamp on the lid is solid brass.
const {PI,cos,sin,abs,max,min,pow,sqrt}=Math, turn=2*PI
const circle=(a,r,z)=>[r*cos(a),r*sin(a),z]
const cn=(x,k)=>Math.sign(x)*pow(abs(x),k)
const tint=(rgb,m)=>[...rgb.match(/../g).map(v=>parseInt(v,16)/255),m]
const delta=(a,b)=>a.map((x,i)=>x-b[i])
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
function norm(n){
  const len=Math.hypot(...n)
  return len>1e-9?n.map(x=>x/len):[0,0,1]
}
const gold=tint('ecb84c',2), berry=tint('d62767',1),blush=tint('ff99b2',1),cacao=tint('471920',1)
const shell=[
  tint('cc0c39',10),tint('472027',11),tint('ffe0a9',12),
  tint('a6552d',13),tint('ff719e',14),tint('482025',15)
]
const nut=tint('cd7438',21), pistachio=tint('a1b43c',22), dark=tint('491a16',20)
export function moulds(){
  let vertices=[],indices=[],parts={},seed=814
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function part(key,build){
    const first=indices.length
    build()
    parts[key]={first,count:indices.length-first}
  }
  function vertex(p,n,m){
    const id=vertices.length/10
    vertices.push(...p,...n,...m)
    return id
  }
  function face(a,b,c,d,m){
    const n=norm(cross(delta(b,a),delta(c,a)))
    const start=vertex(a,n,m)
    vertex(b,n,m);vertex(c,n,m);vertex(d,n,m)
    indices.push(start,start+1,start+2,start,start+2,start+3)
  }
  function surface(fn,nu,nv,m,reverse=false){
    const e=.0001
    for(let v=0;v<=nv;v++)for(let u=0;u<=nu;u++){
      const s=u/nu,t=v/nv
      const du=delta(fn(s+e,t),fn(s-e,t)),dv=delta(fn(s,t+e),fn(s,t-e))
      const i=vertex(fn(s,t),norm(reverse?cross(dv,du):cross(du,dv)),m)
      if(u&&v)indices.push(i-nu-2,i-nu-1,i,i,i-1,i-nu-2)
    }
  }
  // Roundover profile of a rectangular carton, including its foil keylines.
  function block(x,y,z,w,h,d,r,m){
    const path=[]
    for(let c=0;c<4;c++){
      const a=c*PI/2,cx=x+Math.sign(cos(a+.5))*(w/2-r),cy=y+Math.sign(sin(a+.5))*(h/2-r)
      for(let i=0;i<=5;i++){
        const f=a+i*PI/10
        path.push((l,b)=>[cx+(r-b)*cos(f),cy+(r-b)*sin(f),l])
      }
    }
    const b=min(.018,r*.7,d*.32)
    for(let i=0;i<path.length;i++){
      const v=path[i],u=path[(i+1)%path.length]
      face(v(z,b),u(z,b),u(z+b,0),v(z+b,0),m)
      face(v(z+b,0),u(z+b,0),u(z+d-b,0),v(z+d-b,0),m)
      face(v(z+d-b,0),u(z+d-b,0),u(z+d,b),v(z+d,b),m)
      face(v(z+d,b),u(z+d,b),[x,y,z+d],[x,y,z+d],m)
      face(u(z,b),v(z,b),[x,y,z],[x,y,z],m)
    }
  }
  function oval(x,y,z,a,b,c,mat,ang=0,graze=0,sides=18){
    surface((s,t)=>{
      const q=(t-.5)*PI,rad=cos(q)
      const u=a*cos(turn*s)*rad*(1+graze*sin(q)),v=b*sin(turn*s)*rad
      return [x+cos(ang)*u-sin(ang)*v,y+cos(ang)*v+sin(ang)*u,z+c*sin(q)]
    },sides,sides/2,mat)
  }
  function ganache(kind){
    // The first ring is the cut plane. Hemispheres, a heart, a spiral,
    // a soft square and a fluted truffle share the same pivot, not a silhouette.
    const dome=kind===0||kind===5,heart=kind===4,flower=kind===2
    const fn=(s,t)=>{
      const a=s*turn
      let r,z
      if(dome){
        const f=t*(PI/2+.28)-.28
        r=.827*cos(f)*(1+(kind===5?.034*cos(a*15+f*1.6):0))
        z=.945*(sin(f)+.276)
      }else {
        const f=t*(PI/2+.189)-.189
        const k=heart?.69:flower?.58:.41
        r=.8*cn(cos(f),k)
        z=(heart?.86:.845)*(cn(sin(f),k)+pow(sin(.189),k))
      }
      if(flower){
        r*=1+.098*cos(a*11+t*6)
        z+=.054*cos(a*11+t*6)*r
        return circle(a,r,z)
      }
      if(heart){
        const h=-a
        return [-r*pow(sin(h),3)*1.09,-r*(13*cos(h)-5*cos(2*h)-2*cos(3*h)-cos(4*h)+2.5)/14.6,z]
      }
      if(!dome){
        const k=kind===1?.34:.51
        return [cn(cos(a),k)*r*.978,cn(sin(a),k)*r*.978,z]
      }
      return circle(a,r,z)
    }
    const steps=kind===2||kind===5?132:96
    surface(fn,steps,21,shell[kind])
    for(let i=0;i<steps;i++){
      const a=fn(i/steps,0),b=fn((i+1)/steps,0),o=[0,0,a[2]]
      // Barycentric uv for the concentric filling is supplied by the first channel.
      const j=vertex(b,[0,0,-1],[1,0,0,30+kind])
      vertex(a,[0,0,-1],[1,0,0,30+kind]);vertex(o,[0,0,-1],[0,0,0,30+kind])
      indices.push(j,j+1,j+2)
    }
    if(kind===2){
      const top=fn(.4,1)[2]
      oval(0,0,top,.33,.33,.064,tint('739230',22))
      for(let i=0;i<33;i++){
        const r=sqrt(random())*.31,a=i*2.4
        oval(r*cos(a),r*sin(a),top+.09-.15*r,.05+.067*random(),.037+.039*random(),.04+.04*random(),i%3?pistachio:tint('cadd53',22),random()*PI,.38,8)
      }
    }
    if(kind===3){
      const top=fn(.4,1)[2]
      for(let i=-2;i<=2;i++){
        // Domed dark couverture strings follow the edge down the mould.
        surface((s,t)=>{
          const f=(t-.5)*2.73,x=.14*i+.247*sin(f)
          const r=.782*pow(abs(sin(f)),.41),y=Math.sign(f)*r*pow(max(0,1-abs(x/.782)**3.92),1/3.92)
          return [x+.031*cos(s*turn),y+.033*sin(f)*sin(s*turn),top+.845*(pow(cos(f),.41)-1)+.038*cos(f)*sin(s*turn)]
        },10,29,dark,true)
      }
      oval(.014,-.01,top+.135,.301,.265,.217,nut,.2,.23,32)
      for(let j=0;j<15;j++){
        const f=random()*turn,r=.32+random()*.19
        oval(r*cos(f),r*sin(f),top+.015,.05,.035,.049,j%2?nut:tint('ffbd74',21),f,.28,8)
      }
    }
    if(kind===5){
      for(let j=0;j<11;j++){
        const u=.1+random()*.16,v=.6+random()*.26,w=random()*.071
        const pt=(a,b)=>fn(a,b).map((p,i)=>i===2?p+.016:p)
        face(pt(u,v),pt(u+.052,v+.011),pt(u+.04,v+w),pt(u-.01,v+.046),gold)
      }
    }
  }
  function casework(){
    block(0,0,0,6.44,4.44,.135,.10,berry)
    block(0,0,.135,6.45,4.45,.052,.09,gold)
    block(0,0,.187,6.42,4.42,.056,.09,tint('3c1416',4))
    for(const dir of [-1,1]){
      const wall=(z,d,mat,w,t,offset=0)=>{
        block(0,dir*(2.127+offset),z,6.43+w,.17+w,d,.035,mat)
        block(dir*(3.126+offset),0,z,.17+w,4.115+t,d,.032,mat)
      }
      wall(.182,.687,tint('ff87ab',6),0,0)
      wall(.869,.045,gold,.007,0)
      wall(.914,.064,berry,0,0)
      wall(.978,.034,gold,-.014,0)
      wall(1.012,.006,blush,-.065,0)
    }
    for(const x of [-1,1]){
      block(x,0,.24,.065,4.08,.558,.02,cacao)
      block(x,0,.798,.057,4.08,.024,.018,gold)
    }
    for(const x of [-2,0,2]){
      block(x,0,.24,1.95,.06,.56,.018,cacao)
      block(x,0,.8,1.95,.06,.023,.015,gold)
      for(const y of [-1,1]){
        // The liner alternates inward and outward pleats with exposed cut edges.
        const n=88
        function corner(i,up){
          const a=turn*i/n
          const r=(up?.989:.736)-(i%2?.065:0)
          const f=r/pow(pow(abs(cos(a)),5)+pow(abs(sin(a)),5),.2)
          return [x+cos(a)*f,y+sin(a)*f,up?.777+.026*cos(a*8)+.018*(i%2):.25]
        }
        for(let i=0;i<n;i++){
          const a=corner(i,false),b=corner(i+1,false),c=corner(i+1,true),d=corner(i,true)
          face(b,a,d,c,tint(i%2?'b57840':'804423',3))
          const f=p=>[p[0]*.981+x*.019,p[1]*.981+y*.019,p[2]+.009]
          face(d,c,f(c),f(d),tint('ffdb92',3))
        }
      }
    }
  }
  function lid(){
    block(0,0,0,6.58,4.58,.087,.135,berry)
    block(0,0,.087,6.59,4.59,.048,.13,gold)
    block(0,0,.135,6.58,4.58,.24,.135,tint('fa81aa',6))
    block(0,0,.375,6.575,4.575,.055,.135,gold)
    block(0,0,.43,6.53,4.53,.04,.124,tint('f65789',7))
    // Scalloped cream label on the candy-striped sleeve.
    for(let i=0;i<42;i++){
      const a=i/42*turn
      oval(1.86*cos(a),.88*sin(a),.475,.154,.154,.018,gold,0,0,12)
    }
    oval(0,0,.48,1.959,.973,.022,blush,0,0,72)
    for(const x of [-1.35,1.35]){
      oval(x,0,.567,.134,.036,.026,gold)
      oval(x,0,.567,.046,.226,.026,gold)
    }
    oval(0,0,.485,1.896,.925,.022,tint('fff2d4',1),0,0,72)
    for(const x of [-.85,.128]){
      block(x+.036,0,.515,.247,1.27,.046,.04,cacao)
      for(const s of [-1,1]){
        block(x+.043,s*.56,.515,.459,.143,.046,.055,cacao)
        surface((u,v)=>{
          const a=u*turn,f=v*turn,r=.254+.116*cos(f)
          return [x+.278+cos(a)*r*(1.01+s*.073),s*.257+sin(a)*r*.916,.542+.048*sin(f)]
        },40,8,cacao)
        block(x-.015,s*.511,.564,.019,.14,.009,.007,gold)
      }
    }
  }
  part('ground',()=>face([-10,-10,-.005],[10,-10,-.005],[10,10,-.005],[-10,10,-.005],tint('000000',5)))
  part('case',casework)
  part('lid',lid)
  for(let i=0;i<6;i++)part(i,()=>ganache(i))
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),parts}
}
