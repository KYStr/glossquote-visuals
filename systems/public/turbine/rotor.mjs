// Metres relative to the yaw bearing. Z points out to the spinner.
// Each swept ring carries its own profile, including pitch and prebend.
const {PI,sin,cos,hypot,sign,abs,pow}=Math
const tau=2*PI
const sub=(a,b)=>a.map((x,i)=>x-b[i])
function cross(a,b) {
  const n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const m=hypot(...n)||1
  return n.map(x=>x/m)
}
const round=x=>sign(x)*pow(abs(x),.42)
export function model(far=false){
  const vertices=[],indices=[]
  const smooth=far?10:56, fine=far?6:20
  let part=0
  // Material ids: ceramic enamel, rubber seal, safety yellow, steel, teal, beacon.
  function sweep(rows,n,point,paint,reverse=false){
    const base=vertices.length/8
    const rings=rows.map(row=>Array.from({length:n},(_,j)=>point(row,tau*j/n)))
    for(let i=0;i<rings.length;i++)for(let j=0;j<n;j++){
      const next=(j+1)%n
      const tangent=sub(rings[i][next],rings[i][(j+n-1)%n])
      const slope=sub(rings[Math.min(i+1,rings.length-1)][j],rings[Math.max(0,i-1)][j])
      const normal=reverse?cross(slope,tangent):cross(tangent,slope)
      vertices.push(...rings[i][j],...normal,paint,part)
      if(i){
        const a=base+i*n+j,b=base+i*n+next
        indices.push(a-n,b-n,b,a-n,b,a)
      }
    }
  }
  const upright=(rings,paint,x=0,z=0,n=smooth)=>sweep(rings,n,([y,r],t)=>[x+r*cos(t),y,z+r*sin(t)],paint,true)
  const axial=(rings,paint,x=0,y=0,n=smooth)=>sweep(rings,n,([z,r],t)=>[x+r*cos(t),y+r*sin(t),z],paint)
  const post=(x,z,y,h,r,col=2)=>upright([[y,r],[y+h,r]],col,x,z,8)
  const box=(x,y,z,w,h,d,col)=>{
    const v=[w,h,d],p=[x,y,z]
    for(let k=0;k<3;k++)for(const s of [-1,1]){
      const id=vertices.length/8
      for(const [a,b] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
        const f=[0,0,0];f[k]=s;f[(k+1)%3]=a;f[(k+2)%3]=b
        vertices.push(...p.map((q,i)=>q+v[i]*f[i]*.5),...v.map((_,i)=>i===k?s:0),col,part)
      }
      indices.push(id,id+1,id+2,id+2,id+3,id)
    }
  }
  upright([[-131,6.2],[-115,6.05]],2)
  upright([[-115,5.6],[-6,3.3],[-2,3.3]],0)
  upright([[-117,6.15],[-116,9.6],[-115,9.6],[-114.98,5.4]],2)
  upright([[-131.1,6.35],[-129,6.35]],1)
  if(!far){
    for(const y of [-106,-80,-54,-28,-8]){
      const r=3.3+(-6-y)*2.3/109
      upright([[y-.07,r+.03],[y+.07,r+.03]],3)
    }
    upright([[-6,3.4],[-5,3.4]],3)
    for(const y of [-113.35,-114])upright([[y,9.56],[y+.14,9.56]],2)
    for(let j=0;j<24;j++)post(9.48*cos(j*tau/24),9.48*sin(j*tau/24),-115,1.7,.09)
    // Offshore transfer pier, deck ribs, fenders, ladders and double rails
    box(17,-123.1,1,27,1.4,5,3)
    box(17,-122.3,1,27,.35,5.1,2)
    for(const z of [-1.4,3.4]){
      for(let x=7;x<31;x+=2.3)post(x,z,-122.1,1.6,.105)
      for(const y of [-121.3,-120.55])box(18,y,z,25,.13,.15,2)
      for(const x of [9,19,29]){
        post(x,z,-131,7.5,.66,1)
        post(x,z,-127,3.3,.69,2)
      }
    }
    for(const x of [6.9,8.6])post(x,3,-122.1,8.4,.15)
    for(let i=0;i<13;i++)box(7.75,i*.56-122,3,1.8,.14,.15,2)
    for(const x of [24,27])post(x,3.6,-130,8,.56,1)
    box(0,-111,5.66,2.4,5.8,.35,3)
    box(0,-111,5.88,2.1,5.5,.2,4)
  }
  part=1
  sweep([[-17,.05,.05],[-16.9,3.3,3.25],[-16,4.1,4.08],[-13,4.45,4.55],
    [-3,4.8,4.82],[3.5,4.68,4.58],[5,4.35,4.3],[5.7,3.6,3.65],[5.8,.2,.2]],smooth,
    ([z,w,h],t)=>[w*round(cos(t)),h*round(sin(t)),z],0)
  axial([[5.3,3.95],[6.7,3.95]],1)
  axial([[5.48,4.06],[6.27,4.06]],0)
  if(!far){
    box(0,4.9,-6.6,6.6,.6,10,3)
    for(let i=-11;i<=-3;i+=.62)box(0,5.23,i,6.6,.23,.15,0)
    for(const s of [-1,1]){
      for(let i=-14;i<=-10;i+=.5)box(s*(4.45+(i+13)*.04),.2,i,.13,2.55,.25,3)
      box(s*4.78,.3,-3,.14,2.55,2.55,4)
      box(s*4.88,.4,-3,.12,.44,1.55,2)
      post(2.7*s,-14,4.18,2.48,.12,3)
      post(2.7*s,-14,6.45,.47,.31,5)
      box(s*2.7,6.04,-14,.2,.15,2.65,3)
    }
    for(let i=0;i<36;i++)axial([[6.16,.112],[6.42,.112]],3,3.92*cos(i*tau/36),3.92*sin(i*tau/36),6)
  }
  part=2
  axial([[6.54,3.96],[6.73,4.5],[7.3,4.95],[10.6,5.28],[12.5,5.1],[13.5,4.86]],0)
  axial([[13.47,4.865],[13.62,4.825]],1)
  axial([[13.61,4.825],[14.32,4.54]],2)
  axial([[14.3,4.55],[15.6,3.94],[16.55,3.13],[17.15,2.32],[17.56,1.42],[17.75,.67],[17.79,.01]],0)
  // Radial station, half chord, half thickness, sweep, twist, axial offset.
  const stations=[
    [3.75,2.37,2.37,0,.72,0],[5.5,2.38,2.38,0,.72,0],[7,2.31,2.3,0,.72,0],
    [10,2.45,2.17,.04,.65,.1],[14,2.9,2.07,.23,.56,.29],[20,3.77,1.76,.81,.45,.58],
    [24,4.06,1.48,1.15,.41,.85],[30,4.02,1.18,1.19,.36,1.1],[44,3.38,.83,.76,.29,1.66],
    [62,2.62,.59,.45,.22,2.44],[82,2,.39,.33,.15,3.33],[98,1.53,.29,.71,.105,4.4],
    [104,1.21,.2,1.22,.086,4.97],[109,.62,.114,2.2,.064,5.85],[110,.12,.05,2.68,.06,6.13]]
  for(let i=0;i<3;i++){
    const a=i*tau/3
    function foil([x,w,h,d,tw,bend],t){
      const v=w*cos(t)
      const f=Math.min(1,Math.max(0,(x-7)/14))
      const z=h*(sin(t)*(1-.51*cos(t)*f)+.22*f*sin(t)**2)
      const y=d+cos(tw)*v-sin(tw)*z
      return [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),10.4+bend+sin(tw)*v+cos(tw)*z]
    }
    sweep(stations.slice(0,12),far?8:36,foil,0)
    sweep(stations.slice(11,13),far?8:36,foil,2)
    sweep(stations.slice(12),far?8:36,foil,0)
    if(!far)for(const [r,k,paint] of [[4.58,.55,3],[5.14,.18,1],[5.32,.45,0],[6.24,.105,3]]){
      sweep([[r,2.47,2.47,0,0,0],[r+k,2.47,2.47,0,0,0]],36,foil,paint)
    }
  }
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}
}
