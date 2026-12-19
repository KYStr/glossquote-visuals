// Metres, Y up. Rounded solids, turned vessels, bent rails and individual leaves.
export const add = (a,b) => a.map((x,i) => x+b[i]);
export const times = (a,t) => a.map(x => x*t);
export const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
export const unit = a => times(a,1/(Math.hypot(...a)||1));
export const TAU = Math.PI*2;
export const finish = {
  matte:0, oak:1, board:2, form:3, stone:4, linen:5, lamp:6, foliage:7,
  ceramic:8, metal:9, plaster:10, rug:11, bark:12, moss:13, leather:14, glass:15,
  glaze:16, rust:17, steel:18, sea:19, sky:20, reed:21, terrazzo:22, paper:23, wash:24, veil:25,
};

export function model(density=1) {
  const data = [], triangles = [], windows = [], charts=[];
  let seed = 1846;
  function rand() {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  function vary(hex,f) {
    return [16,8,0].reduce((c,s) => (c<<8) | Math.min(255, Math.round((hex>>s&255)*f)),0);
  }
  // All geometry shares buffers. Each vertex uses 32 bytes.
  function vert(p,n,col,kind,variation=0) {
    data.push(...p,...n,col,kind + variation*.75);
  }
  function grid(first,s,t,out=triangles) {
    const opposite=(first+(s+1)*(t+1)-1)*8;
    if(out===triangles && (data[first*8]+data[opposite])*.5 < 3.94
      && (data[first*8]+data[opposite])*.5 > -4.01 && (data[first*8+1]+data[opposite+1])*.5 > -.01
      && (data[first*8+1]+data[opposite+1])*.5 < 3.6 && ![finish.lamp,finish.sea,finish.sky].includes(Math.floor(data[first*8+7]))) {
      const lengths=(idx,step,count)=>{
        const d=[0];
        for(let j=0;j<count;j++){
          const a=(idx+j*step)*8,b=a+step*8;
          d.push(d[j]+Math.hypot(data[b]-data[a],data[b+1]-data[a+1],data[b+2]-data[a+2]));
        }
        return d;
      };
      const u=lengths(first+Math.floor(t*.5)*(s+1),1,s),v=lengths(first+Math.floor(s*.5),s+1,t);
      if(u[s]*v[t]>.0035 && u[s]>.016 && v[t]>.016)charts.push({first,u,v});
    }
    for(let y=0;y<t;y++) for(let x=0;x<s;x++) {
      const a=first+x+y*(s+1), b=a+s+1;
      out.push(a,a+1,b,b,a+1,b+1);
    }
  }
  function rotate([x,y,z],angle,lean) {
    let c=Math.cos(lean),s=Math.sin(lean);
    const Y=y*c-z*s,Z=y*s+z*c;
    c=Math.cos(angle);s=Math.sin(angle);
    return [x*c+Z*s,Y,Z*c-x*s];
  }
  function box(center,size,col,kind=0,r=0,angle=0,lean=0) {
    const half=times(size,.5), h=Math.min(...half);
    r=Math.min(h*.98,r);
    const radius=r===0?0:r<.021?1:r<.05?2:4;
    const stops=half.map(m=>{
      const q=[];
      for(let i=0;i<=radius;i++) q.push(-m+r*i/(radius||1));
      return [...q,...q.map(v=>-v).reverse()];
    });
    const seed=rand();
    for(let a=0;a<3;a++) for(const sign of [-1,1]) {
      const first=data.length/8,u=(a+1)%3,v=(a+2)%3;
      for(const y of stops[v]) for(const x of stops[u]){
        const p=[];p[a]=sign*half[a];p[u]=x;p[v]=y;
        const core=p.map((c,i)=>Math.min(half[i]-r,Math.max(r-half[i],c)));
        const delta=add(p,times(core,-1));
        const n=r ? unit(delta) : [0,1,2].map(i=>i===a?sign:0);
        vert(add(center,rotate(add(core,times(n,r)),angle,lean)),rotate(n,angle,lean),col,kind,seed);
      }
      grid(first,stops[u].length-1,stops[v].length-1,[finish.glass,finish.reed,finish.veil].includes(kind)?windows:triangles);
    }
  }
  function beam(a,b,r,t,col,kind=0,count=10) {
    const first=data.length/8,axis=unit(add(b,times(a,-1)));
    const right=unit(cross(axis,Math.abs(axis[1])<.91?[0,1,0]:[1,0,0])),up=cross(right,axis);
    for(const [o,w] of [[a,r],[b,t]]) {
      for(let i=0;i<=count;i++){
        const theta=TAU*i/count,n=add(times(right,Math.cos(theta)),times(up,Math.sin(theta)));
        vert(add(o,times(n,w)),n,col,kind);
      }
    }
    grid(first,count,1);
    for(const [o,start,normal] of [[a,first,times(axis,-1)],[b,first+count+1,axis]]) {
      const c=data.length/8;
      vert(o,normal,col,kind);
      for(let i=0;i<count;i++) triangles.push(c,start+i,start+i+1);
    }
  }
  function lathe(center,profile,col,kind=0,count=32,scale=[1,1,1],rough=0) {
    const first=data.length/8;
    for(let j=0;j<profile.length;j++) {
      const [r,y]=profile[j], [r0,y0]=profile[Math.max(0,j-1)], [r1,y1]=profile[Math.min(profile.length-1,j+1)];
      for(let i=0;i<=count;i++) {
        const a=i/count*TAU,c=Math.cos(a),s=Math.sin(a);
        const f=1+rough*(.35*Math.cos(3*a+y*12)+.3*Math.sin(a*5+y*3)+.28*Math.sin(y*14+a));
        const p=[r*c*f,y,r*s*f].map((x,k)=>x*scale[k]);
        const n=unit([(y1-y0)*c,r0-r1,(y1-y0)*s].map((x,k)=>x/scale[k]));
        vert(add(center,p),n,col,kind);
      }
    }
    grid(first,count,profile.length-1);
  }
  function ball(center,size,col,kind=0,count=16,rough=0) {
    const profile=[];
    for(let i=0;i<=count/2;i++)profile.push([Math.sin(i*TAU/count),-Math.cos(i*TAU/count)]);
    lathe(center,profile,col,kind,count,size,rough);
  }
  function leaf(center,dx,dz,col) {
    const idx=data.length/8;
    const n=unit(cross(dz,dx));
    for(const p of [dx,dz,times(dx,-1),times(dz,-1)])vert(add(center,p),n,col,finish.foliage);
    triangles.push(idx,idx+1,idx+2,idx,idx+2,idx+3);
  }
  function patch(cols,rows,sample,col,kind=0,flip=false){
    const first=data.length/8,seed=rand();
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
      const a=x/cols,b=y/rows;
      const u=add(sample(Math.min(1,a+.001),b),times(sample(Math.max(0,a-.001),b),-1));
      const v=add(sample(a,Math.min(1,b+.001)),times(sample(a,Math.max(0,b-.001)),-1));
      vert(sample(a,b),unit(flip?cross(v,u):cross(u,v)),col,kind,seed);
    }
    grid(first,cols,rows,[finish.glass,finish.reed,finish.veil].includes(kind)?windows:triangles);
  }
  function mesh() {
    const vertices=new Float32Array(data),ints=new Uint32Array(vertices.buffer);
    for(let i=6;i<data.length;i+=8)ints[i]=data[i];
    const uv=new Float32Array(data.length/4);
    for(const c of charts) {
      const scale=density*(Math.max(c.u.at(-1),c.v.at(-1))>3?33:55);
      const span=axis=>Math.max(2,Math.floor(axis.at(-1)*scale+.501));
      c.w=span(c.u);c.h=span(c.v);
    }
    let x=2,y=2,line=0;
    for(const c of charts.sort((a,b)=>b.h-a.h)){
      if(x+c.w+3>2048){y+=line;line=0;x=2;}
      c.x=x;c.y=y;
      const {u,v}=c;
      let i=c.first*2;
      for(const b of v)for(const a of u){
        uv[i++]=(x+.5+c.w*a/u.at(-1))/2048;
        uv[i++]=(y+.5+c.h*b/v.at(-1))/2048;
      }
      x+=c.w+5;line=Math.max(line,c.h+5);
    }
    return { vertices,uv,charts,atlasHeight:y+line,indices:new Uint32Array(triangles.concat(windows)), opaque:triangles.length };
  }
  return {rand,vary,box,beam,lathe,ball,leaf,rotate,patch,mesh};
}
