import {connect,lang} from '../client.mjs';

const en=lang==='en';
const t=(zh,english)=>en?english:zh;
const $=s=>document.querySelector(s);
const translated=(attr,apply)=>document.querySelectorAll('['+attr+']').forEach(el=>apply(el,el.getAttribute(attr)));
if(en){
  translated('data-en',(el,text)=>el.textContent=text);
  translated('data-alt',(el,text)=>el.alt=text);
  translated('data-label',(el,text)=>el.setAttribute('aria-label',text));
  const title='Pelagic Aquarium | Jellyfish at Night';
  const description='Follow the jellies through three galleries at Pelagic Aquarium. Three one-hour sessions nightly. Explore the exhibition and try booking timed entry.';
  document.title=title;
  $('meta[name="description"]').content=description;
  $('meta[property="og:title"]').content=title;
  $('meta[property="og:description"]').content=description;
  $('meta[property="og:locale"]').content='en_US';
  $('meta[property="og:image:alt"]').content=$('picture img').alt;
  for(const key of ['url','image']){
    const tag=$('meta[property="og:'+key+'"]');
    tag.content=tag.content.replace('/zh-hant/','/en/');
  }
  $('link[rel="canonical"]').href=$('link[hreflang="en"]').href;
  document.querySelectorAll('[data-portfolio]').forEach(a=>a.href='/?lang=en');
  const link=$('.language');
  link.href='./';
  link.hreflang='zh-Hant';
  link.textContent='繁中';
  link.setAttribute('aria-label','繁體中文');
}
if(matchMedia('(pointer: coarse)').matches)$('[data-hint] span').textContent=t('輕觸引導水母','Tap to guide');

import {dates,times,quantity,price,limit,capacity,remaining,total,occupancy,code,expired,taipei} from './sessions.mjs';

const booking=$('#booking'),orders=$('#orders'),counter=$('#counter'),staff=$('#staff');
const money=n=>'NT$'+n.toLocaleString('en-US');
const adults=t('成人票','Adult'), concessions=t('優待票','Concession');
const titles={reserved:t('待報到','Reserved'),checked:t('已報到','Checked in'),cancelled:t('已取消','Cancelled')};
const label=o=>o.date+'  ·  '+o.time;
const counts=o=>adults+' × '+o.adult+'　'+concessions+' × '+o.concession;
const ref=({id,revision})=>({id,revision});
const ticket=({date,time,adult,concession})=>({date,time,adult,concession});
const e=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
function action(text,callback,cls){
  const node=e('button',text,cls);
  node.type='button';
  node.addEventListener('click',callback);
  return node;
}
function jump(node){
  if(!node.matches('button,a,select,input'))node.tabIndex=-1;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'start'});
}
let messageTimer;
function notify(text){
  clearTimeout(messageTimer);
  $('.feedback').textContent=text;
  messageTimer=setTimeout(()=>$('.feedback').replaceChildren(),4800);
}
function confirmAction(heading,detail,accept,callback){
  const dialog=$('dialog');
  dialog.querySelector('h3').textContent=heading;
  dialog.querySelector('p').textContent=detail;
  dialog.querySelector('[value=no]').textContent=t('返回','Back');
  dialog.querySelector('[value=yes]').textContent=accept;
  dialog.returnValue='no';
  dialog.onclose=()=>{if(dialog.returnValue==='yes')callback();};
  dialog.showModal();
}
function dayPicker(name,days,value,change){
  const label=e('label',name,'field');
  const select=e('select');
  if(!days.includes(value)){
    const original=new Option(value+t(' · 請另選日期',' · Pick a new date'),value,true,true);
    original.disabled=true;
    select.add(original);
  }
  for(const day of days){
    const weekday=new Intl.DateTimeFormat(en?'en-US':'zh-TW',{weekday:'short',timeZone:'UTC'}).format(new Date(day+'T00:00Z'));
    select.add(new Option(day+'  ·  '+weekday,day,false,day===value));
  }
  select.addEventListener('change',()=>change(select.value));
  label.append(select);
  return label;
}
let state,actor,used,draft,editing,requestId,working=false,tabDate,tabTime,filter='';
let own=[],crew=false;
function resetDraft(){
  const date=dates()[0];
  draft={date,time:times.find(time=>remaining(used,{date,time})>0)??times[0],adult:1,concession:0};
  requestId=crypto.randomUUID();
  editing=null;
}
const controls={};
function paintBooking(){
  const editingOld=editing&&!own.some(o=>o.id===editing.id&&o.revision===editing.revision&&o.status==='reserved');
  const max=remaining(used,draft,editing);
  const oldDate=!dates().includes(draft.date);
  for(const [i,time] of times.entries()){
    const button=controls.times[i];
    const left=remaining(used,{date:draft.date,time},editing);
    button.lastChild.textContent=left?t('餘 '+left+' 席',left+' left'):t('已額滿','Sold out');
    button.disabled=left===0||oldDate;
    button.setAttribute('aria-pressed',String(time===draft.time));
  }
  const n=quantity(draft);
  for(const k of ['adult','concession']){
    const {count,less,more}=controls[k];
    count.textContent=draft[k];
    less.disabled=draft[k]===0;
    more.disabled=n>=limit;
  }
  controls.summary.textContent=t(n+' 張票',n+(n===1?' ticket':' tickets'));
  controls.amount.textContent=money(total(draft));
  const same=editing&&Object.keys(draft).every(k=>draft[k]===editing[k]);
  controls.warning.textContent=editingOld?t('此單已更新，請返回我的票券重新查看。','This pass has changed. Return to My tickets.')
    :editing&&expired(editing)?t('原票已過期，無法修改。','Your pass has expired and cannot be changed.')
    :oldDate?t('原日期不在可預訂範圍，請另選日期。','The original date is outside the booking window. Choose a new date.')
    :n<1?t('至少選擇 1 張票。','Choose at least one ticket.')
    :n>max?t('餘額不足，請減少票數或更換場次。','Not enough places. Choose fewer tickets or another session.')
    :same?t('請先修改日期、場次或票數。','Change your date, session or ticket count.'):'';
  controls.save.disabled=working||!!controls.warning.textContent;
}
function makeBooking(){
  booking.replaceChildren();
  const header=e('h3',editing?t('修改票券','Change booking'):t('選擇場次','Choose a session'));
  booking.append(header);
  if(editing)booking.append(e('p',code(editing)+' · '+t('可用名額包含原有票數','Availability includes your current places.'),'fine'));
  const picker=dayPicker(t('參觀日期','Visit date'),dates(),draft.date,date=>{
    draft.date=date;
    if(!remaining(used,draft,editing))draft.time=times.find(time=>remaining(used,{date,time},editing))??times[0];
    paintBooking();
  });
  const sessions=e('fieldset');
  sessions.append(e('legend',t('入場時間','Entry time')));
  const options=e('div',undefined,'options');
  controls.times=times.map(time=>{
    const btn=action('',()=>{draft.time=time;paintBooking();});
    btn.append(e('b',time),e('small'));
    options.append(btn);
    return btn;
  });
  sessions.append(options);
  booking.append(picker,sessions);
  for(const [k,name] of [['adult',adults],['concession',concessions]]){
    const row=e('div',undefined,'ticket-row');
    const text=e('span',name);
    text.append(e('small',money(price[k])));
    const step=e('div',undefined,'step');
    const count=e('output');
    const less=action('−',()=>{draft[k]--;paintBooking();});
    const more=action('+',()=>{draft[k]++;paintBooking();});
    count.setAttribute('aria-label',name);
    less.setAttribute('aria-label',t('減少','Remove ')+name);
    more.setAttribute('aria-label',t('增加','Add ')+name);
    step.append(less,count,more);
    row.append(text,step);
    booking.append(row);
    controls[k]={less,more,count};
  }
  const sum=e('div',undefined,'summary');
  sum.setAttribute('aria-live','polite');
  controls.summary=e('span');
  controls.amount=e('strong');
  sum.append(controls.summary,controls.amount);
  controls.warning=e('p',undefined,'warning');
  controls.warning.setAttribute('role','alert');
  controls.save=action(editing?t('儲存修改','Save changes'):t('確認試訂','Reserve demo tickets'),submit,'primary');
  booking.append(sum,controls.warning,controls.save);
  if(editing)booking.append(action(t('放棄修改','Discard changes'),()=>{resetDraft();makeBooking();jump($('#passes'));},'discard'));
  paintBooking();
}
async function send(name,payload,success){
  if(working)return;
  working=true;
  if(!crew)paintBooking();
  try{
    const next=await api.send(name,payload);
    success(next);
  }catch(error){
    notify(error.message);
    if(!crew&&(name==='book'||name==='revise'))controls.warning.textContent=error.message;
  }finally{
    working=false;
    if(!crew)paintBooking();
  }
}
function submit(){
  const revise=!!editing;
  const payload={...ticket(draft),...(revise?ref(editing):{requestId})};
  send(revise?'revise':'book',payload,()=>{
    resetDraft();makeBooking();
    jump($('#passes'));
    notify(revise?t('票券已更新，請下載最新憑證。','Booking updated. Download the new pass.'):t('已保留示範名額，未收款。','Demo places reserved. No payment taken.'));
  });
}
function edit(o){
  editing=o;
  draft=ticket(o);
  makeBooking();
  jump(booking);
}
function cancel(o){
  confirmAction(t('取消這筆預訂？','Cancel this reservation?'),code(o)+'\n'+label(o)+'\n'+counts(o),
    t('確認取消','Cancel booking'),()=>send('cancel',ref(o),()=>{
      if(editing?.id===o.id){resetDraft();makeBooking();}
      jump($('#passes'));
      notify(t('已取消，名額已歸還。','Cancelled. Places released.'));
    }));
}
function download(o){
  // Build the pass as a standalone, printable SVG. Ticket fields are text nodes.
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  function add(tag,attributes,body){
    const node=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
    if(body!==undefined)node.textContent=body;
    svg.append(node);
  }
  svg.setAttribute('viewBox','0 0 800 520');
  svg.setAttribute('width','800');
  svg.setAttribute('height','520');
  add('rect',{width:800,height:520,rx:24,fill:'#061833'});
  add('circle',{cx:700,cy:98,r:49,stroke:'#ffa694',fill:'none','stroke-width':2});
  for(let i=0;i<8;i++)add('ellipse',{cx:700,cy:98,rx:6+i*5,ry:49,fill:'none',stroke:'#ffb8aa'});
  function line(y,text,size,color='#effaff'){
    add('text',{x:44,y,fill:color,'font-family':'Arial, Microsoft JhengHei, sans-serif','font-size':size},text);
  }
  line(58,'P E L A G I C    /    A Q U A R I U M',19,'#9be8f8');
  line(125,t('洄洋  夜間水母特展','Jellyfish at Night'),44);
  line(194,code(o)+'   ·   '+titles[o.status],25,'#ffb8aa');
  add('path',{d:'M44 224H756',stroke:'#558497','stroke-dasharray':'4 6'});
  line(280,label(o)+'   (UTC+8)',34);
  line(331,counts(o)+'   /   '+money(o.total),24);
  line(386,t('海洋館北門集合，請提前 10 分鐘抵達。','Arrive at the north entrance 10 minutes early.'),22);
  line(464,t('示範入場憑證  ·  不具入場效力，未收款。','DEMO PASS   /   Not valid for entry. No payment taken.'),20,'#9be8f8');
  const file=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'});
  const a=e('a');
  a.download='PELAGIC-'+code(o)+'.svg';
  a.href=URL.createObjectURL(file);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function orderCard(o,admin){
  const card=e('article',undefined,'pass');
  const info=e('div');
  const tag=e('div',code(o),'reference');
  const locked=expired(o);
  tag.append(e('strong',locked?t('已過期','Expired'):titles[o.status],o.status));
  const details=e('p',counts(o));
  if(!admin)details.append(e('b',money(o.total)));
  info.append(tag,e('h3',label(o)),details);
  const buttons=e('div',undefined,'actions');
  if(admin){
    if(o.status==='reserved'&&!locked){
      buttons.append(action(t('核對報到','Check in'),()=>checkIn(o),'secondary'));
    }
  }else{
    if(!locked&&o.status!=='cancelled')buttons.append(action(t('下載憑證','Download pass'),()=>download(o),'secondary'));
    if(!locked&&o.status==='reserved')buttons.append(action(t('修改','Change'),()=>edit(o)),action(t('取消預訂','Cancel booking'),()=>cancel(o)));
  }
  card.append(info,buttons);
  return card;
}
function showTickets(){
  orders.replaceChildren(...own.map(o=>orderCard(o,false)));
  if(!own.length){
    const link=e('a',t('還沒有票券，前往選場次 →','No tickets yet. Choose a session →'));
    link.href='#visit';
    orders.append(link);
  }
}
function checkIn(o){
  confirmAction(t('確認整筆報到？','Admit this whole group?'),code(o)+'\n'+label(o)+'\n'+counts(o)+'\n'+t('報到後票券無法更改。','No changes after check-in.'),
    t('確認報到','Confirm check-in'),()=>send('checkIn',ref(o),()=>notify(code(o)+' · '+titles.checked)));
}
function showStaff(){
  if(!state||actor.role==='guest')return;
  const active=document.activeElement;
  const cursor=active===counter.querySelector('input')?active.selectionStart:null;
  counter.replaceChildren();
  const top=e('div',undefined,'section-heading');
  top.append(e('h2',t('館員報到台','Admissions desk')));
  if(!crew)top.append(action(t('收合','Close desk'),()=>{counter.hidden=true;staff.setAttribute('aria-expanded','false');jump(staff);}));
  counter.append(top,e('p',t('核對完整票號、場次與人數後，整筆報到。示範模式可提前演練。','Compare the full pass code, session and group size before admission. Early check-in is enabled for this demo.')));
  const days=[...new Set([...dates(),...state.orders.map(o=>o.date)])].sort();
  if(!days.includes(tabDate))tabDate=dates()[0];
  tabTime??=times[0];
  const fields=e('div',undefined,'search');
  const picker=dayPicker(t('場次日期','Session date'),days,tabDate,day=>{tabDate=day;filter='';showStaff();counter.querySelector('select').focus();});
  const search=e('label',t('跨場次查票','Find a pass across sessions'),'field');
  const input=e('input');
  input.type='search';
  input.autocomplete='off';
  input.maxLength=32;
  input.value=filter;
  input.placeholder='PL-710402-1';
  search.append(input);
  fields.append(picker,search);
  counter.append(fields);
  const slots=e('div',undefined,'slots');
  for(const time of times){
    const group=state.orders.filter(o=>o.date===tabDate&&o.time===time&&o.status!=='cancelled');
    const people=group.reduce((n,o)=>n+quantity(o),0);
    const attended=group.reduce((n,o)=>n+(o.status==='checked'?quantity(o):0),0);
    const btn=action('',()=>{tabTime=time;filter='';showStaff();counter.querySelector('[aria-pressed=true]').focus();});
    btn.append(e('b',time),e('span',t('預訂 ','Booked ')+people+' / '+capacity),e('span',t('已報到 ','Admitted ')+attended+' / '+people));
    const progress=e('progress');progress.max=people||1;progress.value=attended;
    btn.append(progress);
    btn.setAttribute('aria-pressed',String(tabTime===time&&!filter.trim()));
    slots.append(btn);
  }
  counter.append(slots);
  const results=e('div',undefined,'results');
  function list(){
    const q=filter.trim().toUpperCase();
    const group=state.orders.filter(o=>q?code(o).includes(q):o.date===tabDate&&o.time===tabTime);
    [...slots.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(!q&&times[i]===tabTime)));
    results.replaceChildren(...group.map(o=>orderCard(o,true)));
    if(!group.length)results.append(e('p',t('查無符合的票券。','No matching tickets.')));
  }
  input.addEventListener('input',()=>{filter=input.value;list();});
  counter.append(results);
  list();
  if(cursor!==null){input.focus({preventScroll:true});input.setSelectionRange(cursor,cursor);}
}
staff.addEventListener('click',()=>{
  if(!actor||actor.role==='guest')return;
  counter.hidden=false;
  staff.setAttribute('aria-expanded','true');
  showStaff();jump(counter);
});
booking.append(e('p',t('正在查詢場次…','Loading sessions…')));
const api=connect('pelagic',(data,user={role:'demo',id:'demo'})=>{
  state=data;actor=user;
  crew=user.role==='staff';
  used=state.used||occupancy(state.orders);
  own=state.orders.filter(o=>user.role==='guest'||o.buyer===user.id);
  staff.hidden=crew||user.role==='guest';
  $('#passes').hidden=crew;
  $('.wallet').href=crew?'#counter':'#passes';
  if(crew){
    $('.wallet span').textContent=t('報到台','Staff desk');
    $('.headline .primary span').textContent=t('前往報到台','Open staff desk');
    $('.headline .primary').href='#counter';
    counter.hidden=false;
    const link=e('a',t('前往報到台','Open staff desk'),'primary');
    link.href='#counter';
    booking.replaceChildren(link);
  }else{
    if(!draft){resetDraft();makeBooking();}
    else paintBooking();
    showTickets();
  }
  if(!counter.hidden)showStaff();
});
api.ready.catch(()=>booking.replaceChildren(action(t('場次未載入，重新整理','Retry loading sessions'),()=>location.reload(),'secondary')));


// Keep open tabs in step with the Taipei booking window without discarding a draft.
let minute=taipei();
function refreshClock(){
  const now=taipei();
  if(!state||minute===now||document.hidden)return;
  const rollover=minute.slice(0,10)!==now.slice(0,10);
  const changed=state.orders.some(o=>expired(o,minute)!==expired(o,now));
  minute=now;
  if(!rollover&&!changed)return;
  if(!crew){
    if(rollover)makeBooking();
    else paintBooking();
    showTickets();
  }
  if(!counter.hidden)showStaff();
}
document.addEventListener('visibilitychange',refreshClock);
window.addEventListener('pageshow',refreshClock);
setInterval(refreshClock,1000);
