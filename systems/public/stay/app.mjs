import {connect} from '../client.mjs';
import {day,plus,nights,types,roomView,occupant,conflict,reservations,validPeriod,lapsed,locks,returns} from './rooms.mjs';
import {t,h,mount,actions,states,names,roles,reasons,results,icon,art,badge,opt,date,stamp,span,guests,money} from './ui.mjs';
import {header,board,bookBtns} from './board.mjs';

const $=selector=>document.querySelector(selector);
const root=$('#app'),sheet=$('#sheet');
let s,actor,dialogState,submitting=false,timer;
const view={page:'rooms',d:day(),filter:'all',floor:'',status:'active',query:''};
const room=id=>s.rooms.find(r=>r.id===id);
const booking=id=>s.bookings.find(b=>b.id===id);
const roomRef=r=>({room:r.id,revision:r.revision});
const bookingRef=b=>({id:b.id,revision:b.revision});
const status=b=>lapsed(b)?'lapsed':b.status;
const duration=b=>t(nights(b.start,b.end)+' 晚',nights(b.start,b.end)+(nights(b.start,b.end)===1?' night':' nights'));
const info=b=>h`<b>${b.code}</b> · ${span(b)} · ${duration(b)} · ${guests(b.people)}`;
const closeBtn=()=>h`<button data-close aria-label="${t('關閉','Close')}" class="x">${icon('close')}</button>`;
const bookBtn=(r,d)=>h`<button data-new="book" data-for="${r.id}" data-arrive="${d}" class="outline">${icon('plus',16)}${actions.book}</button>`;
document.title=t('汀舍 STAY｜房況與旅宿管理','STAY · Front desk & housekeeping');

function tell(message){
  clearTimeout(timer);
  $('#notice').textContent=message;
  timer=setTimeout(()=>$('#notice').replaceChildren(),3400);
}
function render(){
  const active=document.activeElement;
  const focus=active?.dataset;
  const pos=active?.id==='query'?active.selectionStart:null;
  if(view.d<day()){view.d=day();view.filter='all';}
  const body=view.page==='rooms'?board(s,view):view.page==='bookings'?bookings():log();
  mount(root,h`${header(view.page,actor.role)}<main class="wrap">${body}
    <p class="bottom">${t('台北時間 · 虛構旅客代號 · 試用資料，無實際扣款','Taipei time · Fictional guest codes · Demo only, no payments')}</p></main>`);
  if(sheet.open)return;
  let el=active?.id && document.getElementById(active.id);
  if(!el && focus)for(const field of ['room','filter','day','booking']){
    if(focus[field])el=root.querySelector(`[data-${field}="${focus[field]}"]`);
  }
  if(el){el.focus({preventScroll:true});if(pos!==null)el.setSelectionRange(pos,pos);}
}
function go(page){
  view.page=page;
  render();
  $('h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function modal(title,content,mode,feedback=''){
  const fresh=!sheet.open;
  const opener=fresh?document.activeElement:dialogState?.opener;
  dialogState={...mode,opener};
  mount(sheet,h`<div class="sheet-title"><h2 id="sheet-title" tabindex="-1">${title}</h2>${closeBtn()}</div>
    ${feedback?h`<p class="success" role="status">${icon('check',18)}${feedback}</p>`:''}
    ${content}<div id="error" role="alert"></div>`);
  if(fresh)sheet.showModal();
  sheet.scrollTop=0;
  $('#sheet-title').focus({preventScroll:true});
}
function showError(msg){
  $('#error').textContent=msg;
  $('#error').scrollIntoView({block:'nearest'});
}
function close(){
  sheet.close();
  const opener=dialogState?.opener;
  if(opener?.isConnected)opener.focus({preventScroll:true});
  else {
    const id=opener?.dataset?.room || dialogState?.room;
    const target=id && root.querySelector(`.room[data-room="${id}"]`);
    (target || $('h1')).focus({preventScroll:true});
  }
}
function recordLine(b){
  const r=room(b.room);
  return h`<button class="record" data-booking="${b.id}">
    <span class="number">${b.room}</span>
    <span><b>${b.code} · ${names[r.type]}</b><small>${span(b)} · ${duration(b)} · ${guests(b.people)}</small></span>
    ${badge(status(b))}${icon('right',16)}
  </button>`;
}
function bookingRows(){
  const list=s.bookings.filter(b=>(view.status==='all'||(view.status==='active'?['booked','in'].includes(status(b)):status(b)===view.status))
    && (b.code+' '+b.id+' '+b.room).toLowerCase().includes(view.query.trim().toLowerCase()))
    .sort((a,b)=>a.start.localeCompare(b.start)||a.room.localeCompare(b.room));
  return list.length?list.map(recordLine):h`<p class="empty">${t('沒有符合的訂房。','No matching bookings.')}</p>`;
}
function bookings(){
  return h`<div class="headline"><h1 tabindex="-1">${t('訂房管理','Bookings')}</h1>${bookBtns()}</div>
    <div class="book-area">
    <section class="box">
      <div class="search">
        <label>${icon('search',18)}<input id="query" type="search" placeholder="${t('房號或旅客代號','Room or guest code')}" aria-label="${t('房號或旅客代號','Room or guest code')}" value="${view.query}" maxlength="32"></label>
        <select id="status" aria-label="${t('訂房狀態','Booking status')}">${['active','booked','in','out','cancelled','lapsed','all'].map(k=>opt(k,k==='active'?t('有效訂房','Active'):states[k],view.status))}</select>
      </div>
      <div id="results">${bookingRows()}</div>
    </section>
    <aside class="rates box"><h2>${t('每晚房價','Nightly rates')}</h2>${Object.entries(types).map(([key,x])=>h`<div class="rate">${art(key)}<div>${names[key]}<small>${guests(x.capacity)} · ${x.area} m²</small></div><b>${money(x.rate)}</b></div>`)}</aside>
    </div>`;
}
const eventDetails=e=>[e.code,e.start && span(e),e.reason && reasons[e.reason],e.from && t('原訂 ','Previously ')+(typeof e.from==='string'?e.from:e.from.room+' · '+span(e.from)+' · '+guests(e.from.people))].filter(Boolean).join(' · ');
function log(){
  return h`<div class="headline"><h1 tabindex="-1">${t('交接紀錄','Shift log')}</h1>
    <button class="outline" data-export>${icon('download')}${t('下載交接單','Download log')}</button></div>
    <section class="box timeline">${s.log.map(e=>h`<button data-room="${e.room}" class="event">
      <span>${day(e.at)===day()?t('今天','Today'):date(day(e.at))}<b>${stamp(e.at)}</b></span>
      <span class="number">${e.room}</span><span>${actions[e.action]}<small>${eventDetails(e)}</small></span>
      <small>${roles[e.role]}</small>${icon('right',17)}</button>`)}
    </section>`;
}
function download(){
  const rows=[[t('台北時間','Taipei time'),t('房號','Room'),t('動作','Action'),t('角色','Role'),t('備註','Details')],
    ...s.log.map(e=>[day(e.at)+' '+stamp(e.at),e.room,actions[e.action],roles[e.role],eventDetails(e)])];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',rows.map(row=>row.map(v=>'"'+v+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.download='STAY-'+day()+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}

function operation(action,css='primary'){
  return h`<button class="${css}" data-op="${action}">${actions[action]}${css==='primary'?icon('arrow',17):''}</button>`;
}
function showRoom(id,feedback=''){
  const r=room(id),today=day(),live=roomView(s,r,today);
  const b=live.booking;
  const next=reservations(s,id);
  const action={occupied:'checkOut',booked:'checkIn',dirty:'startClean',cleaning:'finishClean',inspect:'approve',locked:'unlock'}[live.status];
  const desc={
    dirty:t('清潔後送交櫃檯驗收。','Clean the room, then request inspection.'),
    cleaning:t('請確認床單、浴室、備品及地板。','Check linens, bathroom, amenities and floors.'),
    inspect:t('檢查床單、衛浴、備品和地板。驗收通過才能入住。','Check linens, bathroom, amenities and floors. Inspection is required for check-in.'),
    locked:t('解鎖後仍需驗收。','Inspection is required after repair.'),
    occupied:b?.end>today?t('還沒到退房日。提前退房將釋出剩餘房晚。','An early check-out releases the remaining nights.'):t('退房後會通知房務清潔。','Check-out adds this room to the cleaning queue.'),
    ready:t('今天可安排訂房。','Available for booking today.'),
    booked:t('請先核對旅客代號。','Verify the guest code before check-in.')
  }[live.status];
  const editable=r.condition!=='locked';
  const op=action?operation(action):bookBtn(r,today);
  const selected=view.page==='rooms'?view.d:today;
  const future=selected!==today?roomView(s,r,selected):null;
  modal(h`${r.id} · ${names[r.type]}`,h`
    ${future?h`<div class="info forecast">${date(selected,true)} · ${states[future.status]}
      ${future.status==='ready'?bookBtn(r,selected):''}</div>`:''}
    <div class="room-summary">
      <div><b>${t('今天','Today')}</b> ${badge(live.status)}
      <small>${guests(types[r.type].capacity)} · ${types[r.type].area} m² · ${money(types[r.type].rate)} / ${t('晚','night')}</small></div>${art(r.type)}
    </div>
    <div class="next-action">
      ${b?h`<p>${info(b)}</p>`:''}
      ${r.reason?h`<p class="reason">${reasons[r.reason]}</p>`:''}
      <p>${desc}</p>
      <div class="buttons">${op}${live.status==='inspect'?operation('returnClean','outline'):''}
      ${live.status==='ready'&&!next.length?operation('lock','outline'):''}</div>
    </div>
    ${editable?h`<div class="subhead"><h3>${t('待入住訂房','Reservations')} · ${next.length}</h3>
      ${action?bookBtn(r,selected):''}</div>
      ${next.map(recordLine)}`:''}`,
    {kind:'room',room:id,ref:roomRef(r),booking:b && bookingRef(b)},feedback);
}
function showBooking(id,feedback=''){
  const b=booking(id),r=room(b.room),pending=status(b)==='booked';
  const canIn=pending && b.start<=day() && !occupant(s,b.room) && r.condition==='ready';
  modal(h`${b.code} · ${t('訂房明細','Booking')}`,h`
    <div class="room-summary"><div><b>${b.room} · ${names[r.type]}</b><small>${guests(b.people)} · ${duration(b)}</small></div>${art(r.type)}</div>
    <div class="facts">
      <p>${t('入住','Arrival')}<b>${date(b.start,true)}</b></p><p>${t('退房','Departure')}<b>${date(b.end,true)}</b></p>
      <p>${t('預訂房費','Booked total')}<b>${money(b.total)}</b></p>
      <p>${t('狀態','Status')}${badge(status(b))}</p>
    </div>
    ${pending && b.start<=day() && !canIn?h`<p class="info">${t('先完成退房及房務驗收，才能辦理入住。','Complete check-out and housekeeping inspection before check-in.')}</p>`:''}
    <div class="buttons">
     ${canIn?operation('checkIn'):b.status==='in'?operation('checkOut'):''}
     ${pending?h`${operation('amend','outline')}${operation('cancel','ghost')}`:''}
    </div>
    <button class="log-link" data-room="${r.id}">${icon('bed')}${t('查看房況','View room')} ${r.id}${icon('arrow')}</button>`,
    {kind:'booking',room:r.id,booking:bookingRef(b)},feedback);
}
function confirmAction(action){
  const {room:id,booking:ref,ref:roomKey}=dialogState;
  const b=ref && booking(ref.id);
  if(ref && b?.revision!==ref.revision || roomKey && room(id).revision!==roomKey.revision)return showRoom(id,t('房況已更新，請重新確認。','Room updated. Review before continuing.'));
  if(action==='amend')return openBook('book',id,b.start,b);
  const options=action==='lock'?locks:action==='returnClean'?returns:null;
  if(!options && action!=='cancel' && !(action==='checkOut' && b.end>day())){
    return send(action,['checkIn','checkOut'].includes(action)?ref:roomKey);
  }
  modal(actions[action]+' · '+id,h`
    ${options?h`<label class="field">${t('原因','Reason')}<select id="reason">${options.map(k=>opt(k,reasons[k]))}</select></label>`:
      h`<p>${info(b)}</p><p class="info">${action==='cancel'?t('取消會立即釋出這段日期，無法復原。','Cancellation immediately releases these dates and cannot be undone.'):
        t('本次為提前退房，將釋出剩餘房晚。','Early departure releases the remaining nights.')}</p>`}
    <div class="buttons"><button class="outline" data-room="${id}">${t('返回','Back')}</button>
    <button class="danger" data-confirm>${actions[action]}</button></div>`,
    {kind:'confirm',room:id,action,payload:options?roomKey:ref});
}

function openBook(mode,id,arrive,b){
  const today=day(),start=arrive||view.d;
  const end=b?.end||plus(start,1);
  modal(b?actions.amend+' · '+b.code:mode==='find'?t('查詢空房','Find rooms'):actions.book,h`
    <form id="reservation">
      <div class="inputs">
        <label class="field">${t('入住日期','Check-in')}<input required type="date" id="start" min="${today}" max="${plus(today,364)}" value="${start}"></label>
        <label class="field">${t('退房日期','Check-out')}<input required type="date" id="end" min="${plus(today,1)}" max="${plus(today,365)}" value="${end}"></label>
        <label class="field">${t('人數','Guests')}<select id="people">${[1,2,3,4].map(n=>opt(n,guests(n),b?.people||2))}</select></label>
      </div>
      <div id="available"></div>
      <p class="fine">${t('最多 30 晚，一年內退房。旅客代號由系統產生，不需個資。','Up to 30 nights, departing within a year. Guest codes are generated automatically.')}</p>
      <div class="book-total"><div id="estimate" aria-live="polite"></div>
      <button type="submit" class="primary">${b?t('儲存調整','Save changes'):t('確認訂房','Book room')}</button></div>
    </form>`,
    {kind:'form',room:id,booking:b && bookingRef(b),selected:id,mode});
  availableRooms();
}
const requested=()=>({start:$('#start').value,end:$('#end').value,people:Number($('#people').value)});
function availableRooms(){
  const {start,end,people}=requested();
  const d=dialogState,today=day();
  const valid=validPeriod(start,end,today);
  const options=valid?s.rooms.filter(r=>r.condition!=='locked' && types[r.type].capacity>=people && !conflict(s,r.id,start,end,d.booking?.id)):[];
  if(!options.some(x=>x.id===d.selected))d.selected=null;
  d.keys=new Map(options.map(r=>[r.id,r.revision]));
  mount($('#available'),h`<h3>${t('可預訂房間','Available rooms')} · ${options.length}</h3>
    ${!valid?h`<p class="info">${t('請選擇今天起 1 至 30 晚，一年內退房。','Choose 1–30 nights from today, ending within a year.')}</p>`:
    options.length?h`<div class="options">${options.map(r=>h`<button type="button" data-choice="${r.id}" aria-pressed="${d.selected===r.id}">
      <span class="number">${r.id}</span><span>${names[r.type]}<small>${money(types[r.type].rate*nights(start,end))} · ${duration({start,end})}</small>
      ${start===today && (r.condition!=='ready' || occupant(s,r.id))?h`<small class="reason">${t('尚待整房','Turnover pending')}</small>`:''}</span>
      ${icon('check',17)}</button>`)}</div>`:h`<p class="info">${t('沒有符合的房間，請調整日期或人數。','No matches. Change dates or party size.')}</p>`}`);
  estimate();
}
function estimate(){
  const r=room(dialogState.selected),{start,end}=requested();
  $('#reservation [type=submit]').disabled=!r;
  mount($('#estimate'),r?h`${r.id} · ${duration({start,end})}<b>${money(nights(start,end)*types[r.type].rate)}</b>`:t('請選房間','Select a room'));
}
async function send(action,payload){
  if(submitting)return;
  submitting=true;
  const id=dialogState.room || payload.room;
  const submit=sheet.querySelector('button:focus')||sheet.querySelector('[type=submit]');
  if(submit)submit.disabled=true;
  try{
    const saved=await api.send(action,payload);
    if(action==='book'||action==='amend'||action==='cancel'){
      showBooking(action==='book'?saved.bookings.at(-1).id:payload.id,results[action]);
    }else showRoom(id,results[action]);
  }catch(e){
    if(submit)submit.disabled=false;
    if(dialogState.kind==='form')availableRooms();
    showError(e.message);
  }finally{submitting=false;}
}
sheet.addEventListener('submit',e=>{
  e.preventDefault();
  const {selected,booking,keys}=dialogState;
  if(!selected || !keys.has(selected))return;
  send(booking?'amend':'book',{...requested(),room:selected,...(booking||{revision:keys.get(selected)})});
});
sheet.addEventListener('cancel',e=>{e.preventDefault();if(!submitting)close();});
root.addEventListener('input',e=>{
  if(e.target.id==='query'){view.query=e.target.value;mount($('#results'),bookingRows());}
});
document.addEventListener('change',e=>{
  const {id,value}=e.target;
  if(id==='floor'){view.floor=value;view.filter='all';render();}
  if(id==='status'){view.status=value;render();}
  if(id==='day'){
    if(value && e.target.validity.valid){view.d=value;view.filter='all';}
    render();
  }
  if(['start','end','people'].includes(id)){
    if(id==='start' && value && e.target.validity.valid && ($('#end').value<=value || nights(value,$('#end').value)>30))$('#end').value=plus(value,1);
    availableRooms();
  }
});
document.addEventListener('click',e=>{
  const target=e.target.closest('button');
  if(!target || submitting)return;
  const d=target.dataset;
  if(d.page)return go(d.page);
  if(d.room)return showRoom(d.room);
  if(d.booking)return showBooking(d.booking);
  if(d.new)return openBook(d.new,d.for,d.arrive);
  if(d.op)return confirmAction(d.op);
  if('confirm' in d)return send(dialogState.action,{...dialogState.payload,...($('#reason')?{reason:$('#reason').value}:{})});
  if('close' in d)return close();
  if('export' in d)return download();
  if(d.choice){
    dialogState.selected=d.choice;
    for(const button of sheet.querySelectorAll('[data-choice]'))button.setAttribute('aria-pressed',button===target);
    return estimate();
  }
  if(d.filter){view.filter=d.filter;render();}
  if('day' in d){view.d=Number(d.day)?plus(view.d,Number(d.day)):day();view.filter='all';render();}
  if('clear' in d){view.floor='';view.filter='all';render();}
});
const api=connect('stay',(state,a={role:'demo',id:'demo'})=>{
  s=state;actor=a;render();
  if(!sheet.open || submitting)return;
  const d=dialogState;
  if(d.kind==='form'){
    availableRooms();
    showError(t('房況已更新，請核對選房及日期。','Room availability changed. Review room and dates.'));
  }else if(d.kind==='room')showRoom(d.room);
  else if(d.kind==='booking' && booking(d.booking.id)?.revision===d.booking.revision)showBooking(d.booking.id);
  else showRoom(d.room,t('資料已更新，請重新核對。','Details changed. Please review.'));
});
