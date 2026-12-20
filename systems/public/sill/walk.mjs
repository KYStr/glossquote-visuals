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
const plans={
  light:{bounds:[-3.646,3.56,-6.618,7.86],walls},
  kiln:{bounds:[-3.048,3.085,-1.674,5.837],walls:[
    [-1.637,3.337,-.378,.658],... [.07,.97,1.87].map(x=>[x-.22,x+.22,.82,1.26])
  ]},
  tide:{bounds:[-2.83,2.83,-2.17,5.07],walls:[
    [-3.2,3.2,-2.92,-2.01],[.585,1.214,-1.962,-1.294],
    [-2.528,-.946,-.505,.906],[-1.097,-.453,.64,1.284],
    [1.633,3.1,.352,.466],[-3.15,-2.64,2.7,5.4]
  ]}
};
function move(key,camera,offset) {
  const {bounds:[left,right,back,front],walls}=plans[key];
  const free=(x,z)=>x>=left&&x<=right&&z>=back&&z<=front&&
    !walls.some(([l,r,b,f])=>x>l-.216&&x<r+.216&&z>b-.216&&z<f+.216);
  const splits=Math.max(1,Math.ceil(Math.hypot(...offset)/.05));
  for(let k=0;k<splits;k++){
    const x=camera.x+offset[0]/splits,z=camera.z+offset[1]/splits;
    if(free(x,camera.z))camera.x=x;
    if(free(camera.x,z))camera.z=z;
  }
}
function approach(key,camera,u,portrait) {
  const ease=u*u*(3-2*u);
  if(key==='kiln') {
    Object.assign(camera,{x:-2.82+.201*ease,y:1.493-.176*ease,z:5.744-(portrait?1.417:1.648)*ease,
      yaw:.122+.021*ease,pitch:-.045-.037*ease});
    return;
  }
  if(key==='tide') {
    Object.assign(camera,{x:.275-.21*ease,y:1.639-.115*ease,z:4.954-(portrait?1.446:1.574)*ease,
      yaw:-.049+.032*ease,pitch:-.088-.031*ease});
    return;
  }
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
  let visible=false,away=false,failed=false,active='light',still=false,drag=null;
  const loading=new Set();
  let destroyed=false;
  let walkDir=0,step=0;
  approach(active,camera,0,portrait());
  function stop(){
    cancelAnimationFrame(raf);raf=0;last=0;
  }
  const showing=()=>!still&&!failed;
  const inView=()=>visible&&!document.hidden&&!away;
  const ready=()=>showing()&&tour?.has(active)&&inView();
  function fallback(error) {
    if(error)console.warn('SILL',error);
    failed=true;stop();tour?.dispose();tour=null;
    display();
  }
  function display(){
    const canWalk=showing()&&!!tour?.has(active);
    canvas.hidden=!canWalk;
    canvas.setAttribute('aria-busy',String(showing()&&inView()&&!canWalk&&(!paused||!!tour)));
    panel.hidden=!canWalk;
    motion.hidden=!showing()||(!canWalk&&!paused);
    motion.querySelector('[data-pause]').hidden=paused;
    motion.querySelector('[data-play]').hidden=!paused;
    photo.hidden=failed||(!still&&!canWalk);
    photo.firstElementChild.textContent=still?t('走入 3D','Enter 3D'):t('看照片','Photo');
    canvas.dataset.status=failed?'fallback':!inView()||still?'idle':paused?'paused':ready()?'active':'idle';
  }
  function draw(){
    try{tour.draw(active,camera,clock);}
    catch(error){fallback(error);}
  }
  function clearMotion(){keys.clear();walkDir=0;step=0;drag=null;}
  function refresh(redraw=false){
    stop();
    display();
    if (!ready()||paused)clearMotion();
    if(ready()){
      if(redraw)draw();
      if(!failed&&!paused)raf=requestAnimationFrame(frame);
    }else if(inView()&&showing())start();
  }
  async function start(){
    if(starting||destroyed||failed||!inView()||!showing()||tour?.has(active)||(!tour&&paused))return;
    if(!navigator.gpu)return fallback();
    starting=true;
    try{
      if(!tour){
        const {renderRoom}=await import('./render.mjs');
        if(failed||!inView()||paused)return;
        const instance=await renderRoom(canvas,fallback);
        if(failed||destroyed){instance.dispose();return;}
        tour=instance;
      }
    }catch(error){return fallback(error);}
    finally{starting=false;}
    if(!tour||!inView()||loading.has(active))return;
    const key=active;
    loading.add(key);
    try{
      await tour.load(key);
      if(key===active&&!failed)refresh(true);
    }catch(error){if(key===active)fallback(error);}
    finally{loading.delete(key);}
  }
  function advance(dx,dz) {
    const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
    move(active,camera,[c*dx+s*dz,s*dx-c*dz]);
  }
  function frame(now){
    raf=0;
    if(!ready()||paused)return;
    const dt=last?Math.min((now-last)*.001,.072):0;
    last=now;
    clock+=dt;
    if(intro<duration){
      intro=Math.min(duration,intro+dt);
      approach(active,camera,intro/duration,portrait());
    }else {
      const dx=held('KeyD')-held('KeyA');
      const dz=held('KeyW')-held('KeyS')+walkDir;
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
  }
  // Chrome can omit the compatibility click when a tap immediately follows a pan.
  // Commit on touch release inside the button, leaving mouse and keyboard clicks intact.
  function activate(button,action){
    let touch=-Infinity;
    button.addEventListener('pointerup',event=>{
      if(event.pointerType!=='touch'||!event.isPrimary)return;
      const b=button.getBoundingClientRect();
      if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)return;
      touch=event.timeStamp;
      action();
    });
    button.addEventListener('click',event=>{
      if(event.detail!==0&&event.timeStamp-touch<500)return;
      action();
    });
  }
  activate(motion,toggle);
  activate(photo,()=>{
    still=!still;
    refresh(true);
  });
  activate($('#home-room'),()=>{
    clearMotion();intro=duration;
    approach(active,camera,1,portrait());refresh(true);
  });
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
    const arrow=arrows[event.code];
    if(arrow&&event.shiftKey){
      event.preventDefault();control();
      camera.yaw+=(Number(arrow==='KeyD')-Number(arrow==='KeyA'))*.095;
      camera.pitch=clamp(camera.pitch+(Number(arrow==='KeyW')-Number(arrow==='KeyS'))*.064,-1.06,1.03);
    }else if(arrow||['KeyW','KeyS','KeyA','KeyD'].includes(event.code)){
      event.preventDefault();control();
      if(!event.repeat&&!keys.has(event.code)){
        const code=arrow||event.code;
        advance((Number(code==='KeyD')-Number(code==='KeyA'))*.073,
          (Number(code==='KeyW')-Number(code==='KeyS'))*.073);
      }
      keys.add(event.code);
    }
  });
  const arrows={ArrowRight:'KeyD',ArrowLeft:'KeyA',ArrowUp:'KeyW',ArrowDown:'KeyS'};
  function held(key){return Number(keys.has(key)||[...keys].some(code=>arrows[code]===key));}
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
    refresh(true);
  },{threshold:[0,.001]});
  intersection.observe(canvas.parentElement);
  const resize=new ResizeObserver(()=>{if(ready()&&paused)draw();});
  resize.observe(canvas.parentElement);
  document.addEventListener('visibilitychange',()=>refresh(true));
  window.addEventListener('pagehide',e=>{
    away=true;refresh();
    if(!e.persisted){destroyed=true;tour?.dispose();intersection.disconnect();resize.disconnect();}
  });
  window.addEventListener('pageshow',()=>{away=false;refresh(true);});
  reduce.addEventListener('change',e=>{paused=e.matches;refresh();});
  if(!navigator.gpu)fallback();
  return {select(key,title){
    canvas.setAttribute('aria-label',t(title+'立體漫遊','Walk through '+title));
    if(key!==active){
      active=key;
      clearMotion();
      intro=paused?duration:0;clock=0;
      approach(active,camera,intro/duration,portrait());
    }
    refresh(true);
  }};
}
