// Dimensions are W × D × H in centimetres. All geometry below uses metres, +Y up.
const finish = (id, zh, en, tone) => ({ id, zh, en, tone })
export const products = [
  {id:'cove',zh:'抱月低椅',en:'Cove lounge',width:94,depth:88,height:73,price:38600,
    use:['深坐閱讀，弧背環抱至手肘。座高 38 cm，短絨布面、實木底座。','A deep reading chair with a wraparound back. 38 cm seat, velvet and solid wood.'],
    finishes:[finish('poppy','朱橘絨','Poppy velvet','#e64a1d'),finish('moss','苔綠絨','Moss velvet','#66704a'),finish('plum','桑紫絨','Plum velvet','#803e4e')]},
  {id:'tide',zh:'汐紋圓几',en:'Tide table',width:84,depth:84,height:36,price:21800,
    use:['適合低座客廳。圓邊厚桌面搭配車削溝紋桌腳，四周預留 45 cm 通道。','For low seating. A bullnose top on a fluted pedestal. Allow 45 cm around the table.'],
    finishes:[finish('ash','白梣木','White ash','#d9b88d'),finish('walnut','胡桃木','Walnut','#855134'),finish('ebony','燻黑梣木','Black ash','#413732')]},
  {id:'fold',zh:'疊嶼沙發',en:'Fold sofa',width:224,depth:96,height:76,price:72800,
    use:['兩座可拆分，適合開放客廳。座高 40 cm，亞麻混紡布套可拆洗。','Two separable modules for an open living room. 40 cm seat and removable linen-blend covers.'],
    finishes:[finish('oat','燕麥麻','Oat linen','#d6c3a7'),finish('olive','橄欖麻','Olive linen','#888563'),finish('ink','墨藍麻','Ink linen','#475868')]},
  {id:'arc',zh:'弧光立燈',en:'Arc lamp',width:150,depth:44,height:192,price:26900,
    use:['讓光線越過扶手，適合沙發旁。石座、金屬燈罩，暖白光 LED 2700 K。','A reading light that reaches over the armrest. Stone base, metal shade, 2700 K LED.'],
    finishes:[finish('bronze','黑青銅','Bronze','#48372c'),finish('brass','霧黃銅','Brass','#bc894a'),finish('chalk','陶白','Chalk','#e4dcca')]}
]
export const rgb = hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
const {sin,cos,PI,abs,pow} = Math, tau=2*PI
const sp = (x,e) => Math.sign(x)*pow(abs(x)<1e-12?0:abs(x),e)
const minus = (a,b)=>a.map((v,i)=>v-b[i])
const cross = ([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
const unit = a=>{const m=Math.hypot(...a)||1;return a.map(v=>v/m)}
export const tint=(a,t)=>a.map(v=>v*t)

// Indexed parametric patches. Normals are area-weighted, with the first and last
// longitudinal samples welded. Degenerate triangles at poles are omitted.
export function model() {
  const vertices=[], indices=[], materials=[]
  function skin(n,m,point,color,mat,reverse=false,closed=true) {
    const start=materials.length, normals=[]
    for(let j=0;j<=m;j++) for(let i=0;i<(closed?n:n+1);i++) {
      const u=i/n,v=j/m
      vertices.push(...point(u,v),0,0,0,...(typeof color==='function'?color(u,v):color))
      materials.push(mat)
      normals.push([0,0,0])
    }
    const at=(i,j)=>j*(closed?n:n+1)+(closed?i%n:i)
    function tri(a,b,c) {
      if(reverse)[b,c]=[c,b]
      const pos=i=>vertices.slice((start+i)*9,(start+i)*9+3)
      const p=pos(a), delta=cross(minus(pos(b),p),minus(pos(c),p))
      if(Math.hypot(...delta)<1e-13)return
      for(const k of [a,b,c]){
        indices.push(k+start)
        for(let i=0;i<3;i++)normals[k][i]+=delta[i]
      }
    }
    for(let j=0;j<m;j++) for(let i=0;i<n;i++){
      const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1)
      tri(a,b,c);tri(a,c,d)
    }
    normals.forEach((a,k)=>{
      const normal=unit(a)
      for(let i=0;i<3;i++) vertices[(start+k)*9+3+i]=normal[i]
    })
  }
  function lathe([x,y,z],path,color,mat,n=64,ripple=()=>0){
    skin(n,path.length-1,(u,v)=>{
      const [r,h]=path[Math.round(v*(path.length-1))],R=r+ripple(u,v,r)
      return [x+R*sin(tau*u),y+h,z+R*cos(tau*u)]
    },color,mat)
  }
  function cord(curve,r,color,mat,n=64,m=6,axis=[0,1,0]){
    skin(m,n,(u,v)=>{
      const t=unit(minus(curve(v+.0001),curve(v-.0001)))
      const a=unit(cross(t,axis)),b=cross(t,a)
      return curve(v).map((x,i)=>x+r*(a[i]*cos(tau*u)+b[i]*sin(tau*u)))
    },color,mat)
  }
  function pillow(center,size,color,mat,{e=.32,h=.45,tilt=0,roll=0,seam=false,n=48,m=24,puff=0}={}){
    function pt(t,l) {
      const a=sp(cos(l),h),x=.5*size[0]*a*sp(sin(t),e),z=.5*size[2]*a*sp(cos(t),e)
      const y=.5*size[1]*sp(sin(l),h)+puff*(1-a*a)*cos(12*x)
      const Y=y*cos(tilt)-z*sin(tilt)
      return [center[0]+x*cos(roll)-Y*sin(roll),center[1]+x*sin(roll)+Y*cos(roll),center[2]+z*cos(tilt)+y*sin(tilt)]
    }
    skin(n,m,(u,v)=>pt(tau*u,(v-.5)*PI),color,mat)
    if(seam)cord(t=>pt(t*tau,0),.0026,tint(color,.84),mat,n,6)
  }
  return {vertices,materials,indices,skin,lathe,cord,pillow}
}

function cove({lathe,skin,pillow,cord},c) {
  lathe([0,0,0],[[0,0],[.29,0],[.312,.012],[.312,.06],[.305,.067],[0,.067]],rgb('#39251d'),2)
  pillow([0,.147,0],[.886,.21,.836],tint(c,.85),1,{e:.83,h:.46,n:80,seam:true})
  // Swept horseshoe, rounded tips. Eight swelling panels and recessed joins.
  function point(t,a) {
    const s=Math.min(1,abs(t)), side=Math.sign(t)
    const angle=side*s*2.025, cap=Math.max(0,abs(t)-1)*PI/.4
    const ridge=pow(abs(cos(4.5*PI*t)),20)
    const bulge=cos(cap)*(1-.066*ridge)
    const radial=.113*sp(cos(a),.85)*bulge, d=.123*sin(cap)*side
    const top=.73-.205*s*s
    return [( .357+radial)*sin(angle)+d*cos(angle),
      (.084+top)/2+(.5*(top-.084)-.007*ridge)*sp(sin(a),.77)*sp(cos(cap),.78),
      -(.327+radial)*cos(angle)+d*sin(angle)]
  }
  skin(36,144,(u,v)=>point((v-.5)*2.4,tau*u),(u,v)=>{
    const t=abs(v-.5)*2.4
    return tint(c,1-.16*pow(abs(cos(4.5*PI*t)),40)-.08*Math.max(0,-sin(u*tau)))
  },1)
  for(const s of [-1,1])cord(t=>point(s,t*tau),.0022,tint(c,.78),1,48,6,[1,0,0])
  pillow([0,.298,.114],[.643,.17,.652],c,1,{e:.68,h:.6,n:80,m:32,puff:-.005})
  for(const y of [.264,.331])cord(t=>[.312*sp(sin(t*tau),.68),y,.114+.317*sp(cos(t*tau),.68)],.0025,tint(c,.86),1,80)
}
function tide({lathe},c){
  lathe([0,0,0],[[0,0],[.208,0],[.209,.014],[0,.014]],tint(c,.55),2,80)
  lathe([0,0,0],[[.219,.01],[.221,.02],[.204,.078],[.174,.153],[.164,.221],[.168,.258],[.194,.299],[.222,.314]],c,2,240,
    u=>.004*cos(tau*u*40))
  lathe([0,0,0],[[0,.303],[.369,.303],[.387,.307],[.414,.324],[.42,.332],[.42,.349],[.417,.356],[.41,.36],[0,.36]],c,2,112)
}
function fold({pillow,lathe},c){
  for(const side of [-1,1]){
    const x=.56*side
    for(const i of [-1,1])for(const z of [-.35,.35])
      lathe([x+.42*i,0,z],[[0,0],[.041,0],[.046,.088],[0,.088]],rgb('#392a22'),2,20)
    pillow([x,.159,0],[1.116,.196,.954],tint(c,.89),3,{h:.34,e:.21,seam:true})
    pillow([side*.452,.321,.105],[.901,.164,.747],c,3,{seam:true,puff:-.003})
    pillow([x,.444,-.34],[1.115,.59,.258],tint(c,.94),3,{seam:true,h:.29})
    pillow([side*.452,.549,-.147],[.9,.404,.247],c,3,{tilt:-.125,puff:-.009})
    pillow([side*1.006,.389,.102],[.226,.385,.753],c,3)
  }
  pillow([-.707,.554,.055],[.353,.363,.17],rgb('#9a653f'),3,{e:.54,h:.42,tilt:-.22,roll:.19,puff:.014})
}
function arc({lathe,cord},c){
  lathe([-.591,0,0],[[0,0],[.152,0],[.159,.006],[.159,.118],[.151,.126],[0,.126]],rgb('#c6b9a7'),5,72)
  const ring=(x,y,r,h,color=c)=>lathe([x,y,0],[[0,0],[r,0],[r,h],[0,h]],color,4,32)
  ring(-.591,.126,.044,.016);ring(-.591,.14,.014,1.052)
  ring(-.591,.8,.016,.055);ring(-.591,1.173,.016,.028)
  cord(t=>[-.0305-.5605*cos(PI*t),1.19+.72*sin(PI*t),0],.010,c,4,104,12,[0,0,1])
  ring(.53,1.12,.027,.106)
  lathe([.53,.953,0],Array.from({length:23},(_,i)=>[.22*cos(i/22*1.48),.208*sin(i/22*1.48)]),c,4,80)
  lathe([.53,.953,0],[[0,-.015],[.197,-.008],[.213,.007]],rgb('#fff7d9'),6,80)
  lathe([.53,.953,0],[[.213,.008],[.214,-.004],[.22,-.004],[.22,.006]],c,4,80)
}
export function build(sku,finish) {
  const item=products.find(p=>p.id===sku)
  if(!item)throw new RangeError('Unknown furniture')
  const geometry=model()
  ;({cove,tide,fold,arc})[sku](geometry,rgb((item.finishes.find(f=>f.id===finish)||item.finishes[0]).tone))
  return geometry
}
export function mesh(sku,finish){
  const {vertices,indices}=build(sku,finish), out=new Float32Array(indices.length*9)
  indices.forEach((i,k)=>{for(let j=0;j<9;j++)out[k*9+j]=vertices[i*9+j]})
  return out
}
