import { t, en, local, status, html, icon, avatar, dateLabel, taipei, amount, range } from './ui.mjs';

import { ledger } from './service.mjs';

export const roles = {
  desk: [t('客服派工', 'Dispatch'), 'grid'], field: [t('技師出勤', 'Field'), 'route'], office: [t('主管核帳', 'Billing'), 'bill'],
};
export const district = (data, job) => local(data.areas[job.area]) + t('區', '');
export const device = (data, job) => local(data.devices[job.device]);
export const nameOf = (data, job) => job.tech ? local(data.crew[job.tech]) : status.pending;
export const bySlot = (a,b) => (a.date + a.slot).localeCompare(b.date + b.slot);
export const dayJobs = (data, date, tech) => data.jobs.filter(job => job.date === date && job.tech === tech).sort(bySlot);
export const statusTag = job => html`<span class="status ${job.status}">${status[job.status]}</span>`;
export const urgentTag = job => job.urgent ? html`<span class="urgent">${icon('bolt',14)}${t('急件','Urgent')}</span>` : '';
export const fault = (data, job) => html`<span class="fault">${device(data, job)}<span> · </span>${local(job.issue)}</span>`;
export const jobIcon = job => html`<span class="device">${icon(job.device,28)}</span>`;
const review = data => data.jobs.filter(job => job.status === 'review');
const jobLabel = (data, job) => [job.id, job.date, range(job.slot), district(data,job), device(data,job), local(job.issue), nameOf(data,job), status[job.status]].join(' · ');

export function header(data, { role, manager, actor }) {
  const count = review(data).length;
  return html`<div class="wrap mast-inner">
    <div class="brand"><img src="./mark.svg" width="40" height="40" alt=""><strong>巡修</strong><b>RELAY</b></div>
    <nav aria-label="${t('切換工作台','Workspaces')}">${Object.entries(roles).filter(([key])=>manager || key !== 'office').map(([key,[label,symbol]]) =>
      html`<button data-role="${key}" aria-current="${role === key ? 'page' : 'false'}">${icon(symbol)}${label}
      ${key === 'office' && count ? html`<b>${count}</b>` : ''}</button>`)}
    </nav>
    <div class="links"><span>${actor.role === 'staff' ? t('同事','Staff') : actor.role === 'owner' ? t('負責人','Owner') : t('試用版','Demo')}</span><a href="${en ? '/?lang=en' : '/'}">${icon('back',16)}${t('作品集','Portfolio')}</a></div>
  </div>`;
}

function calendar(date) {
  return html`<div class="calendar">
    <button data-move="-1" aria-label="${t('前一天','Previous day')}">${icon('prev',16)}</button>
    <label>${icon('calendar',17)}${dateLabel(date)}<input type="date" aria-label="${t('查看日期','View date')}" id="day" value="${date}"></label>
    <button data-move="1" aria-label="${t('後一天','Next day')}">${icon('next',16)}</button>
  </div>
  ${date !== taipei() ? html`<button class="today" data-today>${t('今天','Today')}</button>` : ''}`;
}

function board(data, date) {
  const assigned = data.jobs.filter(job => job.date === date && job.tech);
  const title = date === taipei() ? t('今日路線','Today’s routes') : t('當日路線','Daily routes');
  return html`<section class="board sheet">
    <div class="board-head">
      <div><h2>${title}</h2><p>${t('台北市','Taipei')}<i></i>${assigned.length} ${t('站','stops')}<i></i>${Object.keys(data.crew).length} ${t('位技師','techs')}</p></div>
      <img src="./route.svg" alt="">
    </div>
    <div class="board-grid">
      <div class="gridline times">
        <span>${t('技師負載','Workload')}</span>
        ${data.slots.map(slot => html`<span>${slot}<small>–${range(slot).slice(-5)}</small></span>`)}
      </div>
      ${Object.entries(data.crew).map(([tech, alias]) => {
        const jobs = dayJobs(data, date, tech);
        return html`<div class="gridline lane">
          <button class="who" data-field="${tech}" aria-label="${local(alias)} · ${jobs.length} / ${data.slots.length} · ${roles.field[0]}">
            ${avatar(tech)}<span><b>${local(alias)}</b><small><span class="load">${data.slots.map((_,i) => html`<i class="${i < jobs.length ? 'taken' : ''}"></i>`)}</span>${jobs.length}/${data.slots.length}</small></span>
          </button>
          ${data.slots.map(slot => {
            const job = jobs.find(row => row.slot === slot);
            if (!job) return html`<div class="stop open">
              ${date >= taipei() ? html`<button data-new="${tech}" data-slot="${slot}" title="${t('新增工單','New order')} · ${local(alias)} · ${range(slot)}">${icon('plus',16)}<span class="narrow">${slot}</span></button>` : ''}
            </div>`;
            return html`<div class="stop"><button data-job="${job.id}" class="stop-box ${job.status}" title="${jobLabel(data,job)}" aria-label="${jobLabel(data,job)}">
              <span class="narrow">${slot}</span>
              <strong>${local(data.areas[job.area])}${job.status === 'closed' ? icon('tick',15) : ''}</strong>
              <span>${icon(job.device,15)}${device(data,job)}</span>
            </button></div>`;
          })}
        </div>`;
      })}
    </div>
    <div class="legend">${['assigned','accepted','onsite','review','closed'].map(key => html`<span><i class="${key}"></i>${status[key]}</span>`)}</div>
  </section>`;
}

function queue(data) {
  const jobs = data.jobs.filter(job => !job.tech).sort((a,b) => Number(b.urgent) - Number(a.urgent) || bySlot(a,b));
  return html`<section class="queue sheet">
    <div class="queue-head"><h2>${icon('queue',23)}${t('待派工單','Unassigned')}<b>${jobs.length}</b></h2>
      <span>${t('急件優先','Urgent first')}</span>
    </div>
    <div class="tickets">
      ${jobs.map(job => {
        const free = Object.keys(data.crew).length - data.jobs.filter(other => other.tech && other.date === job.date && other.slot === job.slot).length;
        return html`<article class="ticket">
          <div>${jobIcon(job)}<div><small>${job.id} ${urgentTag(job)}</small>
            <h3>${fault(data,job)}</h3></div></div>
          <p>${icon('pin',16)}${district(data,job)}<i></i>${icon('clock',16)}${job.date === taipei() ? t('今天','Today') : job.date.slice(5).replace('-','/')} ${range(job.slot)}</p>
          <div class="ticket-foot"><span class="${free ? '' : 'full'}">${free ? t(free+' 位技師可接案',free+' available') : t('滿班，請改時段','Full · reschedule')}</span>
          <button class="assign" data-job="${job.id}">${t('指派','Assign')}${icon('arrow',17)}</button></div>
        </article>`;
      })}
      ${jobs.length ? '' : html`<div class="empty">${icon('tick',28)}${t('所有工單都已安排。','All orders assigned.')}</div>`}
    </div>
  </section>`;
}

export function rows(data, view) {
  const term = view.query.trim().toLowerCase();
  const jobs = data.jobs.filter(job => {
    if (view.role === 'office' && !job.items) return false;
    if (view.role === 'field' && view.tech !== job.tech) return false;
    if (view.filter && view.filter !== job.status) return false;
    return [jobLabel(data,job), local(job.customer), local(job.address), job.invoice].join(' ').toLowerCase().includes(term);
  });
  if (view.role === 'office') jobs.sort((a,b) => b.history.at(-1).at - a.history.at(-1).at);
  if (!jobs.length) return html`<p class="empty">${t('沒有符合的工單。','No matching orders.')}</p>`;
  return jobs.map(job => html`<button class="entry" data-job="${job.id}">
    <span class="entry-name"><small>${job.id} ${urgentTag(job)}</small>${fault(data,job)}</span>
    <span class="entry-address">${local(job.customer)}<small>${district(data,job)}</small></span>
    <span class="entry-time">${range(job.slot)}<small>${job.date}</small></span>
    <span class="entry-tech">${nameOf(data,job)}</span>
    ${statusTag(job)}
    ${view.manager ? html`<span class="entry-amount">${job.total ? amount(job.total) : '—'}</span>` : ''}${icon('next',17)}
  </button>`);
}

function history(data, view) {
  const available = Object.keys(status).filter(key => view.role === 'office' ? ['review','closed'].includes(key) : view.role !== 'field' || key !== 'pending');
  return html`<section class="records sheet">
    <div class="section-bar"><h2>${icon('list',23)}${view.role === 'office' ? t('核帳紀錄','Billing history') : t('工單紀錄','Order history')}</h2>
    <div class="filter"><label>${icon('search',17)}<input id="query" type="search" placeholder="${t('搜尋單號、客戶、區域','Order, customer, area')}" aria-label="${t('搜尋工單','Find order')}" value="${view.query}"></label>
      <select id="filter" aria-label="${t('篩選狀態','Filter status')}"><option value="">${t('全部狀態','All statuses')}</option>
        ${available.map(key => html`<option value="${key}" ${view.filter === key ? 'selected' : ''}>${status[key]}</option>`)}</select>
    </div></div>
    <div class="entry headings">${[t('工單 / 故障說明','Order / Fault'),t('客戶','Customer'),t('到府時段','Appointment'),t('技師','Tech'),t('狀態','Status'),...(view.manager ? [t('總額','Total')] : [])].map(text => html`<span>${text}</span>`)}</div>
    <div id="rows">${rows(data,view)}</div>
  </section>`;
}

export const progress = {
  assigned: ['accept', t('確認接案','Accept job')], accepted: ['arrive', t('確認到場','Check in')],
  onsite: ['report', t('填寫工料與完工摘要','Complete report')],
};
export function fieldButton(job, className = 'primary') {
  const [action, label] = progress[job.status];
  return html`<button class="${className}" data-action="${action}" data-id="${job.id}">${label}${icon('arrow')}</button>`;
}

function shortcuts() {
  return html`<div class="shortcuts">
    <button data-map>${icon('route',17)}${t('區域路線圖','Route map')}</button>
    <button data-directory>${icon('person',17)}${t('客戶歷程','Customers')}</button>
  </div>`;
}

function field(data, view) {
  const { tech, date } = view;
  const jobs = dayJobs(data,date,tech);
  const current = data.jobs.find(job => job.tech === tech && job.status === 'onsite');
  const next = current || jobs.find(job => progress[job.status]);
  return html`<div class="page-title"><h1>${t('技師出勤','Field service')}</h1>
    ${shortcuts()}<label class="picker">${avatar(tech)}<select id="tech" aria-label="${t('出勤技師','Technician')}">
      ${Object.entries(data.crew).map(([key,name]) => html`<option value="${key}" ${key === tech ? 'selected' : ''}>${local(name)}</option>`)}
    </select></label>
  </div>
  <div class="field-grid">
    <section class="next sheet">
      <div class="board-head"><div><h2>${current ? status.onsite : t('下一站','Next stop')}</h2>
        <p>${next?.id || date} ${next && !current ? statusTag(next) : ''}</p></div><img src="./route.svg" alt=""></div>
      ${next ? html`<div class="next-content">
        <p>${icon('clock',21)}${next.date !== taipei() ? next.date : t('今天','Today')} <strong>${range(next.slot)}</strong></p>
        <h3>${fault(data,next)}</h3>
        <div>${icon('person')}${local(next.customer)} ${urgentTag(next)}</div>
        <div>${icon('pin')}${district(data,next)} ${local(next.address)}</div>
        <div class="actions">${fieldButton(next,'lime')}<button class="outline" data-job="${next.id}">${t('工單明細','Details')}</button></div>
      </div>` : html`<p class="empty">${t('當天沒有待處理的行程，可切換日期或技師。','No open stops. Choose another day or tech.')}</p>`}
    </section>
    <section class="itinerary sheet">
      <div class="section-bar"><h2>${t('我的路線','My route')}</h2>${calendar(date)}</div>
      ${jobs.map(job => html`<button class="visit ${job === next ? 'highlight' : ''}" data-job="${job.id}"><strong>${job.slot}</strong>
        <span>${district(data,job)} · ${device(data,job)}<small>${job.id} · ${local(job.customer)}</small></span>${statusTag(job)}${icon('next',16)}</button>`)}
      ${jobs.length ? '' : html`<p class="empty">${t('尚未排班','No visits scheduled')}</p>`}
    </section>
  </div>`;
}

function office(data,view) {
  const awaiting = review(data);
  const closed = data.jobs.filter(job => job.status === 'closed');
  const sum = list => amount(list.reduce((a,b) => a + b.total, 0));
  return html`<div class="page-title"><h1>${t('主管核帳','Billing desk')}</h1></div>
    <section class="summary sheet">
      <div><h2>${t('待核對','To review')} · ${awaiting.length}</h2><strong>${sum(awaiting)}</strong></div>
      <div><h2>${t('已結案','Closed')} · ${closed.length}</h2><strong>${sum(closed)}</strong></div>
    </section>
    ${ledger(data,view.month)}
    <section class="invoices sheet"><h2>${icon('bill',23)}${t('待核對工單','Awaiting review')}</h2>
    ${awaiting.map(job => html`<button class="visit" data-job="${job.id}">${jobIcon(job)}
      <span>${fault(data,job)}<small>${job.id} · ${nameOf(data,job)} · ${job.date}</small></span>
      <strong>${amount(job.total)}</strong><b>${t('核對','Review')}${icon('arrow',17)}</b></button>`)}
    ${awaiting.length ? '' : html`<p class="empty">${t('核對完成，可從下方紀錄列印完工單。','All reviewed. Print a service report from the history below.')}</p>`}
    </section>`;
}

export function workspace(data,view) {
  const desk = () => html`<div class="page-title">
    <h1>${t('派工總覽','Dispatch board')}</h1><div class="dates">${calendar(view.date)}</div>
    ${shortcuts()}<button class="primary" data-new="">${icon('plus',21)}${t('新增工單','New order')}</button>
  </div>
  <div class="dispatch"><div>${board(data,view.date)}</div>${queue(data)}</div>`;
  return html`${view.role === 'desk' ? desk() : view.role === 'field' ? field(data,view) : office(data,view)}${history(data,view)}`;
}
