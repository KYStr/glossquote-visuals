import {createGPU,palette} from './gpu.mjs';
import {keys} from './parts.mjs';

const $=q=>document.querySelector(q);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
const ease=t=>.5-.5*Math.cos(Math.PI*clamp(t));
const names={ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Escape:'Esc',Delete:'Del',CapsLock:'Caps',Control:'Ctrl',PageUp:'PgUp',PageDown:'PgDn'};

export function mount(t) {
  const canvas=$('[data-art]'),stage=canvas.parentElement;
  const motion=$('[data-motion]'),split=$('[data-split]'),turn=$('[data-turn]'),replay=$('[data-replay]');
  const pref=matchMedia('(prefers-reduced-motion: reduce)');
  const heights=new Float32Array(4*keys.length);
  const taps=new Map();
  let gpu,starting=false,failed=false,away=false,visible=false;
  let paused=pref.matches,raf=0,prev=0,elapsed=0,hit;
  let finish=palette(),config={},lift=0,open=false,alternate=false,auto=1;
  let yaw=0,pitch=0,dyaw=0,dpitch=0,gesture=null,manual=false;
  const drawable=()=>visible&&!away&&!document.hidden;
  const status=value=>{canvas.dataset.status=value;};
  function controls(){
    $('[data-pause]').hidden=paused;
    $('[data-play]').hidden=!paused;
    turn.hidden=failed||(!gpu&&paused);
    split.setAttribute('aria-pressed',String(open));
    split.querySelector('span').textContent=open?t('組裝','Assemble'):t('分解','Explode');
    turn.setAttribute('aria-pressed',String(alternate));
    turn.querySelector('span').textContent=alternate?t('歸位','Reset'):t('轉向','Angle');
    $('[data-tip]').textContent=failed?t('靜態預覽 · 可切換分解圖','Still preview · Explore the layers'):
      paused?t('動態已暫停','Motion paused'):t('拖曳旋轉 · 點按試鍵','Drag to rotate · Tap a key');
  }
  function still(){
    cancelAnimationFrame(raf);raf=0;prev=0;
  }
  function staticFrame(){
    const pic=stage.querySelector('picture');
    const {shell='graphite',caps='porcelain'}=config;
    const other=shell!=='graphite'||caps!=='porcelain';
    const shot=open?'./layers.webp':other?'./'+shell+'-'+caps+'.webp':'./k65.webp';
    pic.querySelector('source').srcset=open||other?shot:'./k65-m.webp';
    pic.querySelector('img').src=shot;
  }
  function fallback(){
    still();failed=true;starting=false;
    gpu?.destroy();gpu=null;
    stage.classList.remove('live');
    turn.hidden=motion.hidden=replay.hidden=true;
    staticFrame();
    status('fallback');controls();
  }
  function draw(dt){
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!gpu||!width||!height)return;
    const mobile=matchMedia('(max-width:760px)').matches;
    const phase=elapsed%12;
    auto=manual?auto*Math.exp(-9*dt):1;
    const intro=auto>.001&&phase<3.25;
    const crest=intro?Math.sin(Math.PI*phase/3.25)**2*auto:0;
    const speed=1-Math.exp(-dt*9);
    yaw+=(dyaw-yaw)*speed;
    pitch+=(dpitch-pitch)*speed;
    lift+=((open?1:0)-lift)*(1-Math.exp(-dt*6.5));
    const orbit=auto*.054*Math.sin(elapsed*1.07);
    const building=document.body.classList.contains('custom');
    const baseYaw=mobile&&!building?-.83:-.49;
    const basePitch=mobile&&!building?.68:.79;
    const camera={width,height,lift,
      yaw:baseYaw+yaw+orbit-.137*crest+lift*.13,
      pitch:clamp(basePitch+pitch+.193*crest+.31*lift+orbit*.55,.28,1.21),
      pad:(mobile&&!building?.967:.946)-crest*.065};
    if(!mobile&&!building){
      camera.inset=clamp((camera.yaw+.465)*3+lift*.64)*.132;
    }
    keys.forEach(({x,row,label},i)=>{
      const u=phase-.073*(x+7.5)-row*.121;
      let wave=0;
      if(intro&&u>=0){
        if(u<.43)wave=ease(u/.43)*1.76;
        else if(u<1.04)wave=(1-ease((u-.43)/.61))*1.76;
        else wave=-.09*Math.sin((u-1.04)*32)*Math.exp(-(u-1.04)*10);
      }
      let press=0;
      const age=elapsed-taps.get(i);
      if(age>=0){
        if(age<.09)press=ease(age/.09);
        else if(age<.44)press=Math.cos((age-.09)*23)*Math.exp(-(age-.09)*10);
        else taps.delete(i);
      }
      if(!manual&&phase>5&&phase<8.6){
        const word='KEYFORM';
        const step=word.indexOf(label);
        const beat=phase-5.1-.328*step;
        if(step>=0&&beat>0&&beat<.39)press=Math.max(press,Math.sin(beat/.39*Math.PI)**3);
      }
      heights[i*4]=lift*2.65+wave*auto-.17*press;
      heights[i*4+1]=-.15*press;
      heights[i*4+2]=Math.max(0,press);
    });
    hit=gpu.draw(camera,heights,finish,Math.min(1.5,Math.max(1.1,devicePixelRatio)));
    stage.classList.add('live');
  }
  function frame(now) {
    raf=0;
    if(!gpu||paused||!drawable())return;
    // Limit high-refresh monitors to at most one GPU submission per 16 ms.
    if(prev&&now-prev<16){raf=requestAnimationFrame(frame);return;}
    const dt=prev?clamp((now-prev)*.001,0,.066):0;
    elapsed+=dt;prev=now;
    try{draw(dt);}catch{return fallback();}
    raf=requestAnimationFrame(frame);
  }
  async function sync(){
    if(failed)return;
    if(!drawable()||paused){
      still();status(paused?'paused':'idle');return;
    }
    if(!gpu){
      if(starting)return;
      starting=true;
      try{
        const instance=await createGPU(canvas,fallback);
        if(away||failed){instance.destroy();starting=false;return;}
        gpu=instance;starting=false;controls();
        return sync();
      }catch{return fallback();}
    }
    if(!raf){prev=0;raf=requestAnimationFrame(frame);}
    status('active');
  }
  function play(){
    paused=false;
    controls();sync();
  }
  function stop(){
    paused=true;controls();sync();
  }
  function pose(value){
    manual=true;open=value;
    if(failed)return fallback();
    if(paused&&gpu){lift=open?1:0;draw(0);}
    else if(paused){lift=open?1:0;staticFrame();}
    controls();
  }
  motion.onclick=()=>paused?play():stop();
  split.onclick=()=>pose(!open);
  turn.onclick=()=>{
    alternate=!alternate;manual=true;
    dyaw=alternate?(matchMedia('(max-width:760px)').matches?1.54:.98):0;
    dpitch=alternate?-.23:0;
    if(paused&&gpu){yaw=dyaw;pitch=dpitch;draw(0);}
    else if(!gpu&&paused){alternate=false;dyaw=dpitch=0;staticFrame();}
    controls();
  };
  replay.onclick=()=>{
    elapsed=0;manual=alternate=open=false;
    yaw=pitch=dyaw=dpitch=lift=0;
    taps.clear();play();
  };
  function tap(index){
    if(index<0||paused||!gpu)return;
    taps.set(index,elapsed);
  }
  stage.addEventListener('pointerdown',e=>{
    if(paused||failed||!e.isPrimary)return;
    stage.setPointerCapture(e.pointerId);
    gesture={x:e.clientX,y:e.clientY,dyaw,dpitch,drag:false};
  });
  stage.addEventListener('pointermove',e=>{
    if(!gesture||!e.isPrimary)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(Math.hypot(dx,dy)>5)gesture.drag=true;
    if(!gesture.drag)return;
    manual=alternate=true;
    dyaw=gesture.dyaw+dx/stage.clientWidth*4.8;
    dpitch=clamp(gesture.dpitch+dy/stage.clientHeight*1.3,-.4,.39);
    controls();
  });
  stage.addEventListener('pointerup',e=>{
    if(!gesture||!e.isPrimary)return;
    const rect=stage.getBoundingClientRect();
    if(!gesture.drag&&hit)tap(hit(e.clientX-rect.left,e.clientY-rect.top,heights));
    gesture=null;
  });
  stage.addEventListener('lostpointercapture',()=>{gesture=null;});
  window.addEventListener('keydown',event=>{
    if(!event.repeat&&!event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.isComposing&&
      !event.target.closest('input,button,a,dialog,textarea,select,[contenteditable]')&&drawable()){
      const name=names[event.key]??(event.key.length===1?event.key.toUpperCase():event.key);
      tap(keys.findIndex(k=>k.label===name));
    }
  });
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();}).observe(canvas);
  document.addEventListener('visibilitychange',sync);
  pref.addEventListener('change',()=>{if(pref.matches)stop();});
  window.addEventListener('pagehide',()=>{
    away=true;still();
    if(!failed)status('idle');
    if(gpu){gpu.destroy();gpu=null;stage.classList.remove('live');}
  });
  window.addEventListener('pageshow',()=>{away=false;sync();});
  controls();
  return {
    update(next,showSwitch){
      config=next;finish=palette(config);
      if(showSwitch&&gpu)pose(true);
      else if(gpu&&paused&&drawable())draw(0);
      else if(failed||paused)staticFrame();
    }
  };
}
