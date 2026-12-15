import {lang} from '../client.mjs';
import {boxOffice} from './office.mjs';

const $=s=>document.querySelector(s), en=lang==='en';
const tr=(zh,english)=>en?english:zh;
if(en){
  for(const node of document.querySelectorAll('[data-en]')) node.textContent=node.dataset.en;
  for(const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label',node.dataset.label);
  for(const node of document.querySelectorAll('[data-alt]')) node.alt=node.dataset.alt;
  const link=$('[data-language]');
  link.href='./';link.textContent='繁中';
  $('[data-portfolio]').href='/?lang=en';
  const url=$('link[hreflang="en"]').href;
  $('link[rel="canonical"]').href=url;
  const meta=(name,value)=>$('meta[property="og:'+name+'"]').content=value;
  document.title='FOLDWOOD | Forest Post · Pop-up paper theatre';
  meta('title',document.title);meta('url',url);meta('locale','en_US');meta('image',url+'cover.webp');
  meta('description',$('meta[name=description]').content='Follow a fox through a paper forest. Book a weekend play and pop-up workshop in Taipei, then download your pass.');
  meta('image:alt','A paper fox and a forest train in a pop-up book');
}

const scenes=[
  [$('#title').textContent,$('.subtitle').textContent,$('.line').textContent,$('#still').alt],
  [tr('松林尋路','Pine Trail'),tr('A Trail of Pines','Through the paper pines'),
   tr('松樹一棵棵站了起來。風從林子那頭，送來一聲長長的汽笛。','The pines stand up one by one. A distant whistle echoes through the trees.'),
   tr('立起的松林包圍小狐狸，遠處一輛火車冒著白煙。','Pines unfold around the fox. A train puffs in the distance.')],
  [tr('穿過拱橋','The Arch'),tr('Under the Arch','A whistle and a wish'),
   tr('穿過紅磚拱橋，果然有一棵老松樹。樹下藏著一座小小的紅郵筒。','Past the red arch stands an old pine. A little red postbox hides beneath it.'),
   tr('狐狸跑過紅磚拱橋，列車駛向小站。','The fox runs under a brick arch as the train pulls into the station.')],
  [tr('星光小站','Star Mail'),tr('The Last Delivery','A letter finds its home'),
   tr('月台的燈亮了。金星從信封上閃了一下，信輕輕落進松樹下的郵筒。','The lamps glow. A gold star glints on the envelope as it slips into the postbox.'),
   tr('金色路燈點亮月台，信落進樹下的紅郵筒。','A letter lands in the red postbox beneath the glowing station lamps.')]
];
const stage=$('.scene'),canvas=$('canvas'),still=$('#still'),frame=$('figure');
const steps=Array.from(document.querySelectorAll('[data-chapter]'));
const play=$('[data-motion]'),preference=matchMedia('(prefers-reduced-motion: reduce)');
const staticLayout=matchMedia('(max-height:304px), (max-height:509px) and (max-width:539px)');
let act=-1,goal=0,t=0,position=0,x=0,y=0,pan=0,tilt=0;
let previous=0,id=0,device,press,loading=false,broken=!navigator.gpu,paused=preference.matches;
let visible=true,hidden=document.hidden;
document.documentElement.classList.add('js');
$('.steps').hidden=false;
let previousDusk=-1,previousDepth=-1;
function light(value){
  const depth=Math.max(0,Math.min(1,Math.round(value*50)/100));
  if(previousDepth!==depth){
    frame.style.setProperty('--depth',depth);
    previousDepth=depth;
  }
  const dusk=Math.max(0,Math.min(1,Math.round((value-2.15)*160)/100));
  if(previousDusk===dusk)return;
  previousDusk=dusk;
  stage.style.setProperty('--dusk',dusk);
  stage.classList.toggle('evening',dusk>=.61);
  stage.classList.toggle('twilight',dusk>=.25&&dusk<.61);
}
function poster(){
  light(act);
  const src='./act'+act+'.webp';
  if(still.getAttribute('src')!==src)still.src=src;
  frame.classList.remove('live');
}
function describe(){
  const chapter=Math.round(goal);
  if(act===chapter)return;
  act=chapter;
  stage.dataset.act=canvas.dataset.scene=String(act);
  const [title,subtitle,story,alt]=scenes[act];
  $('#title').textContent=title;
  $('.subtitle').textContent=subtitle;
  $('.line').textContent=story;
  still.alt=alt;
  $('#number').textContent='0'+(act+1)+' / 04';
  steps.forEach((b,i)=>i===act?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));
  $('#prev').disabled=act===0;
  $('#next').disabled=act===3;
  if(paused||broken){poster();position=goal}
}
function range(){return $('#storybook').offsetHeight-stage.offsetHeight}
function scroll(){
  if(staticLayout.matches)return;
  goal=Math.max(0,Math.min(3,3*(scrollY-$('#storybook').offsetTop)/Math.max(1,range())));
  describe();
}
function go(i){
  if(i<0||i>3)return;
  if(staticLayout.matches){goal=i;describe();return}
  window.scrollTo({top:$('#storybook').offsetTop+range()*i/3,behavior:'instant'});
  scroll();
}
steps.forEach((b,i)=>b.onclick=()=>go(i));
$('#prev').onclick=()=>go(act-1);
$('#next').onclick=()=>go(act+1);
$('.steps').addEventListener('keydown',ev=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
  ev.preventDefault();
  go(ev.key==='Home'?0:ev.key==='End'?3:act+(ev.key==='ArrowLeft'?-1:1));
  steps[act].focus({preventScroll:true});
});
window.addEventListener('scroll',scroll,{passive:true});
window.addEventListener('resize',scroll);
scroll();describe();
frame.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return;
  const rect=frame.getBoundingClientRect();
  x=2*(e.clientX-rect.left)/rect.width-1;
  y=2*(e.clientY-rect.top)/rect.height-1;
});
frame.addEventListener('pointerleave',()=>{x=y=0});

function dispose(){
  press?.close();press=null;
  device?.destroy();device=null;
}
function fallback(){
  broken=true;sync();poster();dispose();
}
function loop(now){
  id=0;
  if(!press||broken||paused||hidden||!visible)return;
  const dt=previous?Math.min(.064,(now-previous)/1000):0;
  previous=now;
  t+=dt;
  const settle=1-Math.exp(-8*dt);
  pan+=(x-pan)*settle;tilt+=(y-tilt)*settle;
  position+=(goal-position)*settle;
  try{
    press.draw(t,position,pan,tilt);
    light(position);
    if(!frame.classList.contains('live'))frame.classList.add('live');
    if(canvas.dataset.status!=='active')canvas.dataset.status='active';
    id=requestAnimationFrame(loop);
  }catch{fallback()}
}
async function start(){
  if(loading||press)return;
  loading=true;
  try{
    const {makePress}=await import('./press.mjs');
    const adapter=await navigator.gpu.requestAdapter();
    if(!adapter)throw Error('No WebGPU');
    const current=device=await adapter.requestDevice();
    const renderer=await makePress(canvas,current);
    if(device!==current){renderer.close();return}
    press=renderer;
    current.lost.then(()=>{if(device===current)fallback()});
    current.addEventListener('uncapturederror',fallback,{once:true});
    sync();
  }catch{fallback()}
  finally{loading=false}
}
function sync(){
  play.hidden=broken;
  play.querySelector('[data-play]').hidden=!paused;
  play.querySelector('[data-pause]').hidden=paused;
  play.setAttribute('aria-label',paused?tr('播放動畫','Play animation'):tr('暫停動畫','Pause animation'));
  if(paused||broken||hidden||!visible){
    cancelAnimationFrame(id);id=previous=0;
    canvas.dataset.status=broken?'fallback':paused?'paused':'idle';
  }else if(!press)start();
  else if(!id)id=requestAnimationFrame(loop);
}
play.onclick=()=>{paused=!paused;sync()};
preference.addEventListener('change',e=>{paused=e.matches;sync()});
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas);
document.addEventListener('visibilitychange',()=>{hidden=document.hidden;sync()});
window.addEventListener('pagehide',e=>{hidden=true;sync();if(!e.persisted)dispose()});
window.addEventListener('pageshow',()=>{hidden=document.hidden;sync()});
sync();
boxOffice(tr,en);
