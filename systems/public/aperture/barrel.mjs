// Turned profiles, in units of the maximum barrel radius. Positive Z points at the scene.
const TAU = 2 * Math.PI
export function barrel() {
  const vertices=[], faces=[], glass=[]
  const n=224
  // Two circles per facet keep the shoulders sharp. Smooth bend between supplied normals.
  function lathe(layer, material, path, band=0, start=0, end=1, collection=faces) {
    for(let j=1;j<path.length;j++){
      const [r0,z0,a0]=path[j-1], [r1,z1,a1]=path[j]
      const angle=Math.atan2(r0-r1,z1-z0)
      const base=vertices.length/12
      for(let k=0;k<=n;k++){
        const u=k/n, c=Math.cos(u*TAU), s=Math.sin(u*TAU)
        for (const [r,z,a] of [[r0,z0,a0??angle],[r1,z1,a1??angle]]) {
          vertices.push(r*c,r*s,z, c*Math.cos(a),s*Math.cos(a),Math.sin(a),
            u,band? (band-1+(end-z)/(end-start))/4:0, layer,material,band,0)
        }
        if (k<n){
          const l=base+2*k
          collection.push(l,l+2,l+1,l+1,l+2,l+3)
        }
      }
    }
  }
  const ring=(layer,mat,r,b,t,d=.009,hole=.71,band=0)=>{
    lathe(layer,mat,[[hole,b],[r-d,b],[r,b+d],[r,t-d],[r-d,t],[hole,t]],band,b+d,t-d)
  }
  // Back flange, bayonet rails, aperture collar and index.
  ring(-2.55,4,.76,-.945,-.855,.012,.51)
  ring(-2.55,7,.784,-.867,-.812,.006,.52)
  ring(-2.55,4,.86,-.812,-.746,.009,.52)
  ring(-2.55,0,.846,-.746,-.704,.009,.52)
  ring(-2.55,4,.855,-.704,-.685,.004,.52)
  ring(-2.55,0,.87,-.685,-.639,.006,.52)
  ring(-2.55,8,.902,-.64,-.615,.004,.52)
  ring(-2.55,2,.925,-.612,-.477,.012,.52)
  ring(-2.55,0,.925,-.477,-.316,.007,.52,1)
  ring(-2.55,7,.893,-.32,-.302,.002,.52)
  ring(0,0,.925,-.302,-.111,.007,.59,2)
  ring(0,4,.929,-.112,-.1,.002,.59)
  ring(0,7,.89,-.10,-.085,.003,.59)
  ring(0,0,.955,-.083,.144,.012,.59,3)
  ring(0,0,.94,.142,.16,.004,.59)
  ring(0,0,.975,.159,.193,.006,.59)
  ring(0,1,1,.193,.508,.012,.59)
  ring(0,0,.986,.507,.532,.004,.59)
  ring(0,0,.964,.53,.577,.004,.59)
  ring(0,7,.93,.577,.59,.003,.59)
  // Recessed front retaining ring, bevel and thread.
  ring(2.62,0,.955,.59,.798,.01,.72,4)
  ring(2.62,7,.963,.798,.81,.003,.72)
  ring(2.62,0,.97,.81,.863,.007,.72)
  ring(2.62,0,.971,.861,.889,.005,.916)
  lathe(2.62,0,[[.971,.887],[.965,.9],[.953,.907],[.918,.907],[.907,.891],[.907,.858]])
  lathe(2.62,3,[[.907,.872],[.732,.872]])
  lathe(2.62,7,[[.732,.873],[.722,.862],[.704,.798],[.68,.798],[.677,.774]])
  for(let j=0;j<5;j++) {
    let r=.724-j*.007, z=.855-j*.012
    lathe(2.62,0,[[r+.007,z],[r,z],[r,z-.007]])
  }
  lathe(2.62,0,[[.72,.61],[.68,.63],[.665,.735],[.68,.787]])
  // The smoked inner tube is revealed under the front elements.
  lathe(0,7,[[.598,.577],[.564,.53],[.556,.46],[.54,.445],[.54,.34],[.51,.34]])
  for(let i=0;i<6;i++){
    const z=.525-i*.013, r=.565-i*.003
    lathe(0,0,[[r+.005,z],[r-.003,z-.004],[r-.003,z-.01]])
  }
  lathe(0,5,[[.54,.344],[0,.344]])
  ring(0,7,.61,.26,.34,.01,.51)
  function optic(layer,z,r,bulge,id) {
    const path=[]
    for(let i=12;i>=0;i--){
      const f=i/12
      path.push([f*r,z+bulge*(1-f*f),Math.atan2(r,2*f*bulge)])
    }
    lathe(layer,6,path,id,0,1,glass)
    lathe(layer,9,[[r-.025,z-.072],[r,z-.062],[r,z-.012],[r-.01,z],[r-.021,z+.003]])
    lathe(layer,7,[[r+.006,z-.063],[r+.006,z-.048]])
  }
  optic(-1.85,-.59,.488,.093,1)
  optic(-1.21,-.36,.528,.091,2)
  optic(-.6,-.105,.542,.085,3)
  optic(.68,.431,.526,.048,3)
  optic(1.28,.534,.568,.061,2)
  optic(1.92,.634,.644,.067,1)
  optic(2.62,.737,.681,.10,4)
  // A domed, machined brass alignment stud set into the fixed collar.
  for(const [a,z,R,type] of [[Math.PI+.14,-.218,.042,8],[Math.PI+.14,.687,.022,10]]){
    let base=vertices.length/12
    for(let i=0;i<=10;i++) for(let j=0;j<=32;j++){
      let phi=j/32*TAU,th=i*.05*Math.PI
      let x=Math.cos(th), y=Math.sin(th)*Math.cos(phi), h=Math.sin(th)*Math.sin(phi)
      let c=Math.cos(a),s=Math.sin(a),r=(z<0?.924:.955)+x*R*.54
      vertices.push(c*r-s*R*y,s*r+c*R*y,z+h*R,c*x-s*y,s*x+c*y,h,0,0,z<0?0:2.62,type,0,0)
      if(i<10&&j<32){
        let l=base+i*33+j
        faces.push(l,l+33,l+1,l+1,l+33,l+34)
      }
    }
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(faces.concat(glass)),solid:faces.length,glass:glass.length}
}

// Decals are printed in local coordinates, then sampled through the same transform as the metal.
export function engravings(){
  const paper=new OffscreenCanvas(4096,2048), g=paper.getContext('2d')
  const white='#fff', ink='#ff5934', yellow='#ffcd70'
  g.textAlign='center';g.textBaseline='middle'
  function print(x,y,size,s,color=white){
    g.font='bold '+size+'px Arial, sans-serif'
    g.fillStyle=color;g.fillText(s,x,y)
  }
  for(let i=0;i<32;i++){
    let x=i*128+92
    print(x,72,62,['1.4','2','2.8','4','5.6','8','11','16'][i%8],i%8===0?ink:white)
    g.fillRect(x-2,124,4,28)
    for (let j=1;j<=2;j++)g.fillRect(x+j*42.66-1,136,3,16)
  }
  for(let k=-1;k<3;k++){
    let x=2140+k*2048
    g.fillStyle=ink; g.fillRect(x-5,277,10,180)
    for(const sign of [-1,1]){
      for(let i=0;i<4;i++) {
        let offset=[41,85,149,227][i]*sign
        g.fillStyle=white;g.fillRect(x+offset-2,280,4,56)
        print(x+offset,372,35,['4','8','11','16'][i])
      }
    }
    print(x-449,357,59,'A P E R T U R E')
    print(x+483,358,59,'ASPH.   35')
    for(let i=-8;i<8;i++){
      const dx=x+128*i
      const metric=['0.3','0.35','0.4','0.5','0.7','1','1.5','2','3','5','10','∞','m','0.25','0.26','0.28']
      const feet=['1','1.1','1.3','1.6','2.3','3.3','5','7','10','16','33','∞','ft','0.82','0.85','0.92']
      print(dx,575,45,feet[i+8],yellow)
      print(dx,654,66,metric[i+8])
      g.fillRect(dx-2,704,4,46)
      for(let p=1;p<8;p++)g.fillRect(dx+16*p-1,750-(p===4?28:17),2,p===4?28:17)
    }
    print(x-304,897,85,'35',ink)
    print(x+338,899,57,'1 : 1 . 4    /    3 5    A S P H .')
    print(x-796,899,48,'N º   0 0 3 5 1 4')
  }
  g.translate(512,1536)
  function arc(s,angle,step,sz,color=white){
    for(let j=0;j<s.length;j++){
      g.save();g.rotate(angle+(j-(s.length-1)*.5)*step)
      print(0,-417,sz,s[j],color);g.restore()
    }
  }
  arc('APERTURE',-.08,.122,56)
  arc('1:1.4 / 35',1.41,.10,48)
  arc('ASPH.   Ø58',Math.PI,.092,44)
  arc('Nº 003514',4.68,.094,43)
  for(const angle of [.66,2.31,3.94,5.39])arc('•',angle,0,50,angle===.66?ink:yellow)
  return paper
}
