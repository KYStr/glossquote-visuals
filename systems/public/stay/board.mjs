import { day, plus, types, roomView } from './rooms.mjs';
import { t, en, names, states, actions, roles, reasons, icon, art, badge, date, guests, h, opt } from './ui.mjs';

const tabs={rooms:['grid',t('房況看板','Room board')],bookings:['cal',t('訂房管理','Bookings')],log:['journal',t('交接紀錄','Shift log')]};
export function header(page,role) {
  return h`<header><div class="wrap mast">
    <button data-page="rooms" class="brand"><img src="./mark.svg" alt="" width="39" height="43"><b>汀舍</b><span>STAY</span></button>
    <nav aria-label="${t('主要功能','Main navigation')}">${Object.entries(tabs).map(([key,[i,label]])=>h`
      <button data-page="${key}" ${page===key?h`aria-current="page"`:''}>${icon(i)}${label}</button>`)}</nav>
    <div class="tools">
      <a href="${en?'/?lang=en':'/'}" data-portfolio>${icon('back',17)}${t('全部系統','All systems')}</a>
      <a href="${en?'./':'?lang=en'}" class="lang">${icon('globe',17)}${t('EN','繁中')}</a>
      <a class="user" href="/team/?system=stay${en?'&lang=en':''}"><span>${icon('profile',17)}</span>${roles[role]}</a>
    </div>
  </div></header>`;
}
export function calendar(d) {
  const today=day();
  return h`<div class="dates"><div class="date-field">
    <button data-day="-1" aria-label="${t('前一天','Previous day')}" ${d<=today?'disabled':''}>${icon('left',17)}</button>
    <label class="pick">${icon('cal',17)}${date(d,true)}
      <input id="day" type="date" value="${d}" min="${today}" max="${plus(today,364)}" aria-label="${t('選擇日期','Select date')}">
    </label>
    <button data-day="1" aria-label="${t('後一天','Next day')}" ${d>=plus(today,364)?'disabled':''}>${icon('right',17)}</button>
  </div><button class="today" data-day="0" aria-pressed="${d===today}">${t('今天','Today')}</button></div>`;
}
export const bookBtns=()=>h`<div class="booking-btns">
  <button class="outline lookup" aria-label="${t('查詢空房','Find rooms')}" data-new="find">${icon('search',18)}<span>${t('查詢空房','Find rooms')}</span></button>
  <button class="primary" data-new="book">${icon('plus')}${actions.book}</button>
</div>`;
export function tasks(s) {
  const today=day();
  return s.rooms.map(r=>{
    const {status,booking:b,next}=roomView(s,r,today,today);
    let [action,priority,desc,i]={
      occupied:b?.end<=today ? ['checkOut',0,t('11:00 退房','11:00 check-out'),'out']:[],
      inspect:['approve',2,t('等待驗收','Awaiting inspection'),'inspect'],
      dirty:['startClean',3,r.reason?reasons[r.reason]:t('退房後整房','Turnover'),'clean'],
      cleaning:['finishClean',4,t('清潔進行中','In progress'),'clean'],
      booked:['checkIn',5,t('15:00 入住','15:00 check-in'),'in']
    }[status]||[];
    if (!action) return null;
    const sameDay=next?.start<=today && action!=='checkIn';
    if (sameDay && priority>0) { priority=1; desc=t('15:00 前備房','Due by 15:00'); }
    const title=action==='approve'?t('驗收客房','Inspect room'):actions[action];
    return {r,status,action,priority,desc,i,title,sameDay};
  }).filter(Boolean).sort((a,b)=>a.priority-b.priority);
}
const priority=(task)=>task?h`<section class="priority">
  <div class="tag" aria-hidden="true"><b>${task.r.id}</b><span>STAY</span></div>
  <div class="priority-label">${icon('bell',21)}${t('優先處理','Up next')}</div>
  <h2>${task.r.id} <span>·</span> ${task.title}</h2>
  <p>${task.sameDay && task.action==='checkOut'?t('11:00 退房 · 15:00 再入住','11:00 out · 15:00 in'):task.desc}</p>
  <button data-room="${task.r.id}">${t('前往處理','Review room')}${icon('arrow')}</button>
</section>`:h`<section class="priority done">${icon('check',27)}<h2>${t('今日待辦已完成','All tasks complete')}</h2><button data-page="log">${t('查看交接紀錄','See shift log')}${icon('arrow')}</button></section>`;
export function queue(s) {
  const jobs=tasks(s);
  return h`<aside>${priority(jobs[0])}<section class="todo">
    <h2>${t('今日待辦','Today’s tasks')}<small>${jobs.length}</small></h2>
    ${jobs.map(({r,status,desc,title,i})=>h`<button class="line" data-room="${r.id}">
      <span class="task-icon ${status}">${icon(i,19)}</span>
      <span><b>${r.id} · ${title}</b><small>${desc}</small></span>${icon('right',16)}
    </button>`)}
    <button data-page="log" class="log-link">${icon('journal',17)}${t('交接紀錄','Shift log')}${icon('arrow',16)}</button>
  </section></aside>`;
}
function hint({status,booking:b,next,r},d) {
  const due=b?.end<=d;
  if (status==='occupied') return [due?'out':'cal',due?t('今日 11:00 退房','Check out 11:00'):t(date(b.end)+' 退房','Out '+date(b.end))];
  if (status==='booked') return ['in',b.start===d?t('15:00 入住','Check in 15:00'):t('預訂至 ','Until ')+date(b.end)];
  if (status==='locked') return ['lock',reasons[r.reason]];
  if (status==='dirty') return ['clean',r.reason?reasons[r.reason]:actions.startClean];
  if (status==='cleaning') return ['clean',actions.finishClean];
  if (status==='inspect') return ['inspect',t('進行驗收','Inspect room')];
  return next?['cal',t(date(next.start)+' 入住','In '+date(next.start))]:['plus',actions.book];
}
function card(view,d) {
  const {status,r}=view;
  const [i,label]=hint(view,d);
  return h`<button class="room ${status}" data-room="${r.id}">
    <span class="room-top"><strong>${r.id}</strong>${badge(status)}</span>
    <span class="room-body"><span class="room-label">${names[r.type]}<small>${icon('people',16)}${guests(types[r.type].capacity)}</small></span>${art(r.type)}</span>
    <span class="room-foot">${icon(i,17)}${label}${icon('right',16)}</span>
  </button>`;
}
export function board(s,{d,filter,floor}) {
  const today=day(),live=d===today;
  const rooms=s.rooms.filter(r=>r.id.startsWith(floor)).map(r=>({r,...roomView(s,r,d,today)}));
  const options=live?Object.keys(states).slice(0,8):['all','ready','occupied','booked','locked'];
  const shown=rooms.filter(r=>filter==='all'||r.status===filter);
  return h`<div class="headline"><h1 tabindex="-1">${live?t('今日房況','Rooms today'):t('預期房況','Room forecast')}</h1>${calendar(d)}${bookBtns()}</div>
    <div class="board">
      ${queue(s)}
      <section class="inventory" aria-label="${t('房間列表','Rooms')}">
        <div class="filters">
          <label class="floor">${icon('layers',18)}<select id="floor" aria-label="${t('樓層','Floor')}">${['','2','3','4'].map(n=>opt(n,n?n+'F':t('全部樓層','All floors'),floor))}</select>${icon('down',15)}</label>
          <div class="tabs">${options.map(k=>h`<button class="${k}" data-filter="${k}" aria-pressed="${k===filter}">${k==='all'?'':h`<i></i>`}${states[k]} <span>${rooms.filter(r=>k==='all'||r.status===k).length}</span></button>`)}</div>
        </div>
        ${live?'':h`<p class="info">${t('依訂房推算當晚空房。房務待辦與入住、退房操作以台北今天為準。','Forecast by reserved night. Tasks, arrivals and departures use today in Taipei.')}</p>`}
        <div class="room-grid">${shown.map(view=>card(view,d))}</div>
        ${shown.length?'':h`<div class="empty">${t('沒有符合的房間。','No rooms match.')}<button class="outline" data-clear>${t('顯示所有房間','Show all rooms')}</button></div>`}
      </section>
    </div>`;
}
