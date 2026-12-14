const $=id=>document.querySelector(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const walls=[
  [-4,-1.405,-3.29,-2.345],[1.35,4,-3.29,-2.345],[-4,-1.77,-7,-3.29],
  [-4,-1.6,4.95,5.35],[1.6,4,4.95,5.35],
  [-3.91,-1.836,-2.36,-1.824],[-3.38,-2.029,-1.01,2.9],
  [-1.855,-.339,-.173,1.402],[1.51,2.71,-.268,.915],[2.67,3.235,-.839,-.259],
  [-1.063,1.85,-5.92,-3.765],[-.83,2.97,-6.73,-6.069],
  [-2.167,1.42,7.285,8.2],[2.674,2.914,5.5,7.65]
];
function move(camera,offset) {
  const free=(x,z)=>x>=-3.646&&x<=3.56&&z>=-6.618&&z<=7.86&&
    !walls.some(([l,r,b,f])=>x>l-.216&&x<r+.216&&z>b-.216&&z<f+.216);
  const splits=Math.max(1,Math.ceil(Math.hypot(...offset)/.05));
  for(let k=0;k<splits;k++){
    const x=camera.x+offset[0]/splits,z=camera.z+offset[1]/splits;
    if(free(x,camera.z))camera.x=x;
    if(free(camera.x,z))camera.z=z;
  }
}
function approach(camera,u,portrait) {
  const ease=u*u*(3-2*u);
  const z=portrait?4.42:4.01;
  Object.assign(camera,{x:.03+.261*ease,y:1.525-.147*ease,z:7.12-(7.12-z)*ease,
    yaw:.076-.021*ease,pitch:-.025-.056*ease});
}
export function walk(t) {
  const canvas=$('[data-art]'),motion=$('[data-motion]'),panel=$('.walk-panel'),photo=$('#photo-mode');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const keys=new Set();
  const camera={};
  const portrait=()=>canvas.parentElement.clientWidth<620;
  const duration=2.83;
  let intro=0,clock=0,last=0,tour=null,starting=false,paused=reduce.matches,raf=0;
  let visible=false,away=false,failed=false,active=true,still=false,drag=null;
  let walkDir=0,step=0;
  approach(camera,0,portrait());
  function stop(){
    cancelAnimationFrame(raf);raf=0;last=0;
  }
  const showing=()=>active&&!still&&!failed;
  const ready=()=>showing()&&tour&&visible&&!document.hidden&&!away;
  function fallback(error) {
    if(error)console.warn('SILL',error);
    failed=true;stop();tour?.dispose();tour=null;
    display();
  }
  function display(){
    const canWalk=showing()&&!!tour;
    canvas.hidden=!canWalk;
    panel.hidden=!canWalk;
    motion.hidden=!showing()||(!tour&&!paused);
    motion.querySelector('[data-pause]').hidden=paused;
    motion.querySelector('[data-play]').hidden=!paused;
    photo.hidden=!active||!tour||failed;
    photo.firstElementChild.textContent=still?t('走入 3D','Enter 3D'):t('看照片','Photo');
    canvas.dataset.status=failed?'fallback':!active||still?'idle':paused?'paused':ready()?'active':'idle';
  }
  function draw(){
    try{tour.draw(camera,clock);}
    catch(error){fallback(error);}
  }
  function clearMotion(){keys.clear();walkDir=0;step=0;drag=null;}
  function refresh(redraw=false){
    stop();
    display();
    if (!ready()||paused)clearMotion();
    if (ready()&&!paused)raf=requestAnimationFrame(frame);
    else if(ready()&&redraw)draw();
  }
  async function start(){
    if(starting||tour||failed||paused||!active||away)return;
    if(!navigator.gpu)return fallback();
    starting=true;
    try{
      const {renderRoom}=await import('./render.mjs');
      const instance=await renderRoom(canvas,fallback);
      if(failed||away){instance.dispose();return;}
      tour=instance;
      refresh(true);
    }catch(error){fallback(error);}
    finally{starting=false;}
  }
  function advance(dx,dz) {
    const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
    move(camera,[c*dx+s*dz,s*dx-c*dz]);
  }
  function frame(now){
    raf=0;
    if(!ready()||paused)return;
    const dt=last?Math.min((now-last)*.001,.072):0;
    last=now;
    clock+=dt;
    if(intro<duration){
      intro=Math.min(duration,intro+dt);
      approach(camera,intro/duration,portrait());
    }else {
      const dx=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      const dz=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+walkDir;
      const speed=1.665*dt/Math.max(1,Math.hypot(dx,dz));
      const tick=Math.sign(step)*Math.min(Math.abs(step),dt*1.9);
      if(dx||dz||tick)advance(dx*speed,dz*speed+tick);
      step-=tick;
    }
    draw();
    if(!failed)raf=requestAnimationFrame(frame);
  }
  function control(){
    intro=duration;
    if(paused){paused=false;refresh();}
  }
  function toggle(){
    paused=!paused;
    refresh();
    if(!paused)start();
  }
  motion.addEventListener('click',toggle);
  photo.addEventListener('click',()=>{
    still=!still;
    refresh(true);
  });
  $('#home-room').onclick=()=>{
    clearMotion();intro=duration;
    approach(camera,1,portrait());refresh(true);
  };
  for(const [selector,sign] of [['#enter-room',1],['#back-room',-1]]){
    const button=$(selector);
    let down;
    button.onpointerdown=e=>{
      if(e.button!==0||!ready())return;
      control();button.setPointerCapture(e.pointerId);walkDir=sign;step=0;
      down=performance.now();
    };
    button.onpointerup=()=>{
      if(walkDir&&performance.now()-down<178)step=.64*sign;
      walkDir=0;
    };
    button.onlostpointercapture=button.onpointercancel=()=>{walkDir=0;};
    button.onclick=e=>{if(e.detail===0){control();step=sign*.65;}};
  }
  function canSteer(event) {
    return ready()&&!event.altKey&&!event.metaKey&&!event.ctrlKey&&!document.querySelector('dialog[open]')&&
      !event.target.closest?.('form,input,select,textarea,[contenteditable],gq-demo');
  }
  window.addEventListener('keydown',event=>{
    if(!canSteer(event))return;
    if(['KeyW','KeyS','KeyA','KeyD'].includes(event.code)){
      event.preventDefault();control();keys.add(event.code);
    } else if(event.target===canvas&&event.code.startsWith('Arrow')){
      event.preventDefault();control();
      camera.yaw+=(Number(event.code==='ArrowRight')-Number(event.code==='ArrowLeft'))*.095;
      camera.pitch=clamp(camera.pitch+(Number(event.code==='ArrowUp')-Number(event.code==='ArrowDown'))*.064,-1.06,1.03);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  window.addEventListener('blur',clearMotion);
  document.addEventListener('focusin',e=>{if(e.target.closest('form,dialog'))clearMotion();});
  canvas.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    control();
    canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,camera.yaw,camera.pitch];
  };
  canvas.onpointermove=e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
    camera.yaw=drag[2]-(e.clientX-drag[0])*2.46/canvas.clientWidth;
    camera.pitch=clamp(drag[3]+(e.clientY-drag[1])*1.46/canvas.clientHeight,-1.06,1.03);
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;};
  const intersection=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting&&entry.intersectionRatio>0;
    refresh(true);if(visible)start();
  },{threshold:[0,.001]});
  intersection.observe(canvas.parentElement);
  const resize=new ResizeObserver(()=>{if(ready()&&paused)draw();});
  resize.observe(canvas.parentElement);
  document.addEventListener('visibilitychange',()=>refresh(true));
  window.addEventListener('pagehide',e=>{
    away=true;refresh();
    if(!e.persisted){tour?.dispose();intersection.disconnect();resize.disconnect();}
  });
  window.addEventListener('pageshow',()=>{away=false;refresh(true);if(visible)start();});
  reduce.addEventListener('change',e=>{paused=e.matches;refresh();if(!paused)start();});
  if(!navigator.gpu)fallback();
  return {select(key){
    active=key==='light';
    refresh(true);
    if(visible)start();
  }};
}
