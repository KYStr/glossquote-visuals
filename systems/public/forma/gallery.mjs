import { products, model, build, tint, rgb } from './furniture.mjs'

export const stands = [
  [.52,.64,-.51],[-.52,-.047,.18],[-.55,-1.33,.105],[1.249,-1.227,Math.PI-.18]
]
const {cos,sin,PI}=Math
const tau=2*PI

// The building, joinery and objects are one indexed mesh. Ranges stay constant
// when switching finishes, so the light transport data is shared between them.
export function gallery(finishes={}) {
  const m=model(),{skin,lathe,cord,materials,vertices,indices}=m
  const objects=[]
  function place(o,k){
    const [x,z,b]=stands[k],offset=materials.length,start=indices.length
    const c=cos(b),s=sin(b)
    for(let i=0;i<o.vertices.length;i+=9){
      const [X,Y,Z,n,l,h,r,g,w]=o.vertices.slice(i,i+9)
      vertices.push(x+c*X+s*Z,Y,z+c*Z-s*X,c*n+s*h,l,c*h-s*n,r,g,w)
      materials.push(o.materials[i/9])
    }
    for(const j of o.indices)indices.push(j+offset)
    objects.push({start,count:indices.length-start,offset,size:o.materials.length})
  }
  products.forEach((item,i)=>place(build(item.id,finishes[item.id]),i))
  const plaster=rgb('#e8dcc7'),ash=rgb('#ac774a'),coal=rgb('#312b24'),stone=rgb('#c9b9a6')
  let seed=83
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function box(x,y,z,w,h,d,color=plaster,mat=7,yaw=0){
    const size=[w,h,d],src=[x,y,z],a=cos(yaw),b=sin(yaw)
    for(let k=0;k<3;k++) for(const s of [-1,1]){
      const i=(k+1)%3,j=(k+2)%3
      skin(1,1,(u,v)=>{
        const p=[0,0,0]
        p[k]=size[k]*s*.5;p[i]=size[i]*(u-.5)*s;p[j]=size[j]*(v-.5)
        return [src[0]+p[0]*a+p[2]*b,y+p[1],z+p[2]*a-p[0]*b]
      },color,mat,false,false)
    }
  }
  // Low-pile wool round, with bound selvedge and a concentric woven border.
  lathe([-.45,.001,-.527],[[0,0],[1.41,0],[1.414,.003],[1.408,.005],[0,.005]],rgb('#bd9a72'),10,132)
  for(let i=0;i<4;i++)cord(t=>[-.45+(1.37-i*.01)*cos(t*tau),.006,-.527+(1.37-i*.01)*sin(t*tau)],.0014,i===1?ash:coal,10,140,4)
  // Bookbinding, slipcases and turned earthenware.
  function book(x,y,z,w,h,d,a,col){
    box(x,y,z,w,h,d,rgb('#e6d4ac'),7,a)
    for(const l of [-1,1])box(x,y+l*h*.48,z,w+.005,.003,d+.004,col,11,a)
    box(x+sin(a)*d*.5,y,z+cos(a)*d*.5,w,h,.003,col,11,a)
    for(let i=0;i<4;i++){
      const l=-w*.35+i*.011
      box(x+cos(a)*l+sin(a)*(d*.5+.002),y,z-sin(a)*l+cos(a)*(d*.5+.002),.004,h*.48,.001,plaster,7,a)
    }
  }
  book(-.595,.38,.026,.305,.04,.225,-.18,coal)
  book(-.61,.414,.027,.261,.028,.193,-.08,rgb('#ac4323'))
  lathe([-.61,.429,.03],[[0,0],[.05,0],[.052,.008],[.088,.028],[.104,.046],[.11,.062],[.105,.062],[.099,.05],[.078,.03],[0,.014]],rgb('#684227'),4)
  function vase(x,y,z,h,c){
    lathe([x,y,z],[[0,0],[.196,0],[.26,.06],[.316,.24],[.324,.43],[.309,.55],[.268,.66],[.159,.78],[.11,.836],[.106,.965],[.128,.98],[.128,1],[.096,1],[.094,.87],[0,.68]].map(pt=>pt.map(a=>a*h)),c,5)
  }
  vase(-.343,.36,-.155,.213,rgb('#514233'))
  function branch(x,y,z,dx,dy,dz,n,r,base,scale){
    const phase=random()*tau
    const curve=t=>[x+dx*t+.039*sin(3*t),y+dy*t,z+dz*t+.052*sin(6*t)]
    cord(curve,r,base,2,10,5,[1,0,0])
    for(let i=0;i<n;i++){
      const pt=curve(.12+.87*i/n)
      const a=phase+i*2.38
      const s=scale*(.6+.65*random()),q=random()*1.18-.4
      const col=tint(rgb('#687340'),.54+.76*random())
      skin(2,5,(u,v)=>{
        const l=s*.24*(u-.5)*sin(v*PI),f=s*v
        return [pt[0]+f*cos(a)-l*sin(a),pt[1]+f*q+.041*sin(v*PI)-.22*Math.abs(l),pt[2]+f*sin(a)+l*cos(a)]
      },col,12,false,false)
    }
  }
  for(let j=0;j<4;j++)branch(-.343,.556,-.155,random()*.34-.17,.17+.16*random(),.06*random(),7,.0019,ash,.066)
  // An olive tree at the glazing. The leaf vertices move in both passes.
  const X=-2.12,Z=-1.62
  lathe([X,0,Z],[[0,0],[.205,0],[.242,.331],[.24,.405],[.229,.409],[.212,.409],[.21,.361]],stone,5)
  lathe([X,0,Z],[[.21,.366],[0,.366]],coal,5)
  for(let j=0;j<4;j++){
    const a=j*1.64,h=1+random()*.63,b=.33+.22*random(),dx=b*cos(a),dz=b*sin(a)
    branch(X,.35,Z,dx,h,dz,0,.021,coal,0)
    for(let i=0;i<11;i++){
      const s=.41+.58*random(),x=X+s*dx+.039*sin(3*s),z=Z+s*dz+.052*sin(6*s)
      const ax=cos(i*2.38)*.364,az=sin(i*2.38)*.34,ay=.2+random()*.45
      branch(x,.35+h*s,z,ax,ay,az,14,.005,ash,.139)
      branch(x+ax*.55+.039,.35+h*s+ay*.55,z+az*.55,-az*.56,ay*.55,ax*.56,11,.003,ash,.118)
    }
  }
  // Floating oak credenza in a deep plaster niche, close-set vertical reeds.
  box(2.68,.33,-2.04,1.82,.34,.455,ash,2)
  box(2.68,.518,-2.04,1.86,.035,.48,stone,5)
  for(let j=0;j<68;j++)box(1.784+j*.0266,.329,-1.804,.022,.333,.028,tint(ash,.68+random()*.25),2)
  vase(2.19,.536,-2,.433,coal);vase(2.413,.536,-1.97,.238,plaster)
  for(let j=0;j<5;j++)book(2.96,.559+.046*j,-2,.373,.046,.27,random()*.12,j%2===0?coal:ash)
  // A framed relief, raw pigment shapes evaluated in its own local plane.
  box(-.713,1.693,-2.502,1.492,1.308,.045,coal,2)
  box(-.713,1.693,-2.47,1.464,1.281,.025,plaster,13)
  // In the second room beyond the barrel-vaulted passage.
  box(.961,.244,-3.57,1.71,.096,.504,ash,2)
  for(const x of [.29,1.636])box(x,.098,-3.57,.11,.196,.48,ash,2)
  vase(1.347,.292,-3.57,.412,rgb('#a74a2c'))
  box(.04,1.852,-4.292,7.2,3.7,.11,stone,7)
  for(let j=0;j<40;j++)box(.02+j*.049,1.84,-4.202,.038,3.68,.066,tint(ash,.5+random()*.32),2)
  // Rear gallery + plaster barrel vault, ceiling aperture and reveals.
  const solid=indices.length
  box(0,-.055,.17,7.3,.11,9.1,stone,8)
  box(-1.536,1.85,-2.663,4.204,3.7,.23)
  box(2.643,1.85,-2.663,2.008,3.7,.23)
  const arch=(u,v)=>[1.103+.537*cos(u*PI),1.735+.537*sin(u*PI),-2.548-.23*v]
  skin(56,1,arch,plaster,7,true,false)
  for(const j of [0,1])skin(56,1,(u,v)=>{
    const [x,y,z]=arch(u,j)
    return [x,y+(3.7-y)*v,z]
  },plaster,7,!j,false)
  box(3.674,1.85,.205,.15,3.7,9.1)
  box(0,1.85,4.619,7.32,3.7,.15)
  box(-3.695,1.85,-3.372,.18,3.7,1.864)
  box(-3.695,1.85,3.704,.18,3.7,1.864)
  box(-3.695,3.412,.17,.18,.58,5.24)
  box(0,3.736,-3.287,7.3,.16,2.066)
  box(0,3.736,2.14,7.3,.16,5.27)
  box(-2.778,3.736,-1.38,1.76,.16,1.77)
  box(2.778,3.736,-1.38,1.76,.16,1.77)
  for(let i=-2;i<=2;i++)box(i*.9,3.747,-1.38,.072,.13,1.77)
  box(0,4.1,-1.38,4.3,.06,1.97,rgb('#fff8e1'),6)
  for(const z of [-2.443,-1.133,.177,1.487,2.797])box(-3.579,1.55,z,.134,3.13,.047,coal,4)
  for(const y of [.056,2.472,3.12])box(-3.579,y,.177,.134,.084,5.28,coal,4)
  for(let i=0;i<2;i++){
    skin(156,12,(u,v)=>[-3.29+.063*sin(24*PI*u+.19*sin(v*7)),.024+v*3.19,(i?1.697:-2.492)+u*1.12+.03*sin(v*3)],plaster,14,!!i,false)
  }
  // Exterior courtyard, sunlit leaf clusters beyond the sliding doors.
  const exterior=indices.length
  box(-5.68,1.6,.17,.2,6,8,rgb('#f8f5dc'),6)
  for(let j=0;j<36;j++)branch(-4.25-random(),-.25,random()*5.4-2.52,random()*.55,1+random()*1.33,.48,13,.009,ash,.29)
  const data=new Float32Array(materials.length*10)
  for(let i=0;i<materials.length;i++){
    for(let j=0;j<9;j++)data[i*10+j]=vertices[i*9+j]
    data[i*10+9]=materials[i]
  }
  return {data,tri:new Uint32Array(indices),objects,solid,exterior}
}
