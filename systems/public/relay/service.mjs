import { html, t, local, icon, range, amount, timestamp, taipei } from './ui.mjs';
import { contactKey, statement, csvCell } from './records.mjs';

const point = {
  beitou:[1,0], shilin:[2,0], datong:[1,1], zhongshan:[2,1], neihu:[3,1],
  songshan:[3,2], nangang:[4,2], wanhua:[0,3], zhongzheng:[1,3],
  daan:[2,3], xinyi:[3,3], wenshan:[3,4],
};

function visit(data,job) {
  return html`<button class="service-row" data-job="${job.id}">
    <span><b>${local(data.areas[job.area])} · ${local(data.devices[job.device])}</b> · ${local(job.issue)}
      <small>${job.id} · ${local(job.customer)} · ${job.tech ? local(data.crew[job.tech]) : t('待派工','Unassigned')}</small>
    </span><span>${job.date}<small>${range(job.slot)}</small></span>${icon('next',16)}</button>`;
}

export function routes(data,view) {
  const tech = view.routeTech, area = view.area;
  const jobs = data.jobs.filter(job => job.date === view.date).sort((a,b) => a.slot.localeCompare(b.slot));
  const stops = jobs.filter(job => job.tech === tech);
  const displayed = area ? jobs.filter(job => job.area === area) : stops;
  const count = key => jobs.filter(job => job.area === key).length;
  const path = stops.map(job => point[job.area].map(v => v * 100 + 50).join(',')).join(' ');
  return html`<div class="route-controls">
    <label>${view.date}<select id="route-tech" aria-label="${t('選擇路線技師','Route technician')}">
      ${Object.entries(data.crew).map(([key,name]) => html`<option value="${key}" ${tech === key ? 'selected' : ''}>${local(name)}</option>`)}
    </select></label>
    <span>${t('選區查看所有技師的工單。數字為當日件數。','Choose a district for all visits. Numbers show daily orders.')}</span>
  </div>
  <div class="map">
    <svg viewBox="0 0 500 500" preserveAspectRatio="none" aria-hidden="true">
      <path d="M43 500Q120 440 59 335T67 151Q107 67 6 0 M63 160Q103 240 208 205T310 214Q378 245 410 164T500 118" fill="none" stroke="#397bf5" stroke-width="28"/>
      <path d="M145 0 165 208 210 327 410 499M0 375 134 308 500 301M490 16 332 186 305 320 301 500" fill="none" stroke="#709aff" stroke-width="4"/>
      <polyline points="${path}" fill="none" stroke="#c6ff39" stroke-width="6" stroke-linejoin="round" stroke-dasharray="12 6"/>
    </svg>
    ${Object.entries(point).map(([key,[x,y]]) => html`<button data-area="${key}" style="grid-column:${x+1};grid-row:${y+1}"
      class="${stops.some(job=>job.area===key)?'on-path':''}" aria-pressed="${key===area}">
      ${local(data.areas[key])} ${count(key) ? html`<b>${count(key)}</b>` : ''}</button>`)}
  </div>
  <div class="map-sub"><strong>${area ? local(data.areas[area]) + t('區全部工單',' · All orders') : local(data.crew[tech]) + t('的路線',' · Route')} · ${displayed.length}</strong>
    ${area ? html`<button data-area="">${t('返回路線','Back to route')}</button>` : ''}</div>
  ${displayed.map(job => visit(data,job))}
  ${displayed.length ? '' : html`<p class="empty">${t('當天沒有行程。','No visits on this day.')}</p>`}
  ${area && view.date >= taipei() ? html`<button class="primary" data-new="" data-district="${area}">${icon('plus')}${t('新增此區工單','New order here')}</button>` : ''}`;
}

export function customers(data, query='') {
  const contacts = new Map();
  for (const job of data.jobs) {
    const key = contactKey(job);
    if (!contacts.has(key)) contacts.set(key,{ job,count:0 });
    contacts.get(key).count++;
  }
  const results = [...contacts.values()].sort((a,b)=>b.count-a.count).filter(({ job }) =>
    [job.customer, data.areas[job.area], job.address].map(local).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return html`${results.length ? results.map(({job,count}) => html`<button class="service-row" data-customer="${job.id}">
    <span><b>${local(job.customer)}</b><small>${local(data.areas[job.area])} · ${local(job.address)}</small></span>
    <strong>${count} ${t('件','orders')}</strong>${icon('next',16)}</button>`) : html`<p class="empty">${t('沒有符合的客戶。','No matching customer.')}</p>`}`;
}
export function directory(data) {
  return html`<input id="contact-query" type="search" aria-label="${t('搜尋客戶','Find customer')}" placeholder="${t('搜尋化名、區域或地址','Alias, district or address')}">
    <div id="contacts">${customers(data)}</div>`;
}

export function profile(data, job) {
  const key = contactKey(job);
  const jobs = data.jobs.filter(other => contactKey(other) === key).sort((a,b) => (b.date+b.slot).localeCompare(a.date+a.slot));
  return html`<div class="profile"><strong>${local(job.customer)} · ${jobs.length} ${t('件','orders')}</strong>
    <p>${local(data.areas[job.area])} · ${local(job.address)}</p>
    <small>${t('依相同化名、區域和地址彙整','Grouped by alias, district and address')}</small>
    <div class="actions"><button data-directory>${t('全部客戶','All customers')}</button>
      <button class="primary" data-repeat="${job.id}">${icon('plus')}${t('再次報修','New visit')}</button></div>
    </div>${jobs.map(other => visit(data,other))}`;
}

export function ledger(data,month) {
  const { rows,count,labor,parts,total,stamp,verified } = statement(data,month);
  return html`<section class="sheet ledger">
    <div class="section-bar">
      <h2>${icon('calendar',22)}${t('月結對帳','Monthly reconciliation')}</h2>
      <input id="month" aria-label="${t('結案月份','Closing month')}" type="month" value="${month}" max="${taipei().slice(0,7)}">
      <button data-export ${count?'':'disabled'}>${t('匯出 CSV','Export CSV')}${icon('arrow',16)}</button>
    </div>
    <div class="figures">${[[t('結案工單','Closed orders'),count],[t('工資','Labor'),amount(labor)],[t('材料','Parts'),amount(parts)],[t('合計','Total'),amount(total)]].map(
      ([label,value]) => html`<div><small>${label}</small><strong>${value}</strong></div>`)}
    </div>
    <div class="ledger-actions">
      <div>${verified ? html`<b>${t('已對帳','Reconciled')} · ${timestamp(stamp.at)}</b>` :
        stamp ? html`<b>${t('新增未對帳金額','New charges')} · ${amount(total-stamp.total)}</b>` :
        count ? t('待核對','To reconcile') : t('本月尚無結案','No orders closed in this month')}
        <small>${t('按台北時間結案日統計，不代表收款。','By closing date in Taipei. No payment is collected.')}</small>
      </div>
      ${count && !verified ? html`<button class="primary" data-reconcile>${t('確認月結','Reconcile month')}${icon('tick',16)}</button>` : ''}
    </div>
    ${count ? html`<details><summary>${t('逐筆核對完工單','Inspect closed orders')} · ${rows.length}</summary>
      ${rows.map(({job,total}) => html`<button class="service-row" data-job="${job.id}">
        <span>${job.invoice} · ${local(job.customer)}<small>${timestamp(job.history.at(-1).at)} · ${local(data.crew[job.tech])}</small></span>
        <b>${amount(total)}</b>${icon('next',16)}</button>`)}
    </details>` : ''}
  </section>`;
}

export function exportLedger(data,month) {
  const report = statement(data,month);
  if (!report.count) return;
  const titles = t(['月份','完工單','結案時間 (台北)','化名','技師','工資','材料','合計 (TWD)','對帳狀態'],
    ['Month','Invoice','Closed (Taipei)','Alias','Tech','Labor','Parts','Total (TWD)','Reconciliation']);
  const state = report.verified ? t('已對帳','Reconciled') : t('待核對','Pending');
  const rows = report.rows.map(({job,labor,parts,total})=>[month,job.invoice,timestamp(job.history.at(-1).at),
    local(job.customer),local(data.crew[job.tech]),labor,parts,total,state]);
  rows.push([month,t('合計','Total'),'','','',report.labor,report.parts,report.total,state]);
  const csv = [titles,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.download = 'relay-' + month + '.csv';
  a.href = URL.createObjectURL(new Blob(['\ufeff',csv],{ type:'text/csv;charset=utf-8' }));
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
