import { t, local, html, icon, avatar, amount, range, timestamp, status, taipei } from './ui.mjs';
import { picture, upload } from './photo.mjs';
import { dayJobs, district, device, nameOf, statusTag, urgentTag, fieldButton, progress } from './screens.mjs';

export function panelBody(title, body) {
  return html`<div class="panel-head"><h2 id="panel-title">${title}</h2>
    <button data-dismiss aria-label="${t('關閉','Close')}">${icon('x',23)}</button></div>
    <div id="panel-error" role="alert" tabindex="-1"></div>${body}`;
}
const footer = (label, symbol = 'arrow') => html`<div class="actions">
  <button type="button" data-dismiss>${t('取消','Cancel')}</button>
  <button type="submit" class="primary">${label}${icon(symbol)}</button></div>`;
const options = values => Object.entries(values).map(([key,value]) => html`<option value="${key}">${local(value)}</option>`);
const appointment = (data,date,slot) => html`<div class="pair">
  <label>${t('到府日期','Service date')}<input type="date" name="date" required min="${taipei()}" value="${date < taipei() ? taipei() : date}"></label>
  <label>${t('預約時段','Time window')}<select name="slot">${data.slots.map(value =>
    html`<option value="${value}" ${slot === value ? 'selected' : ''}>${range(value)}</option>`)}</select></label>
</div>`;

export function createPanel(data, view, slot) {
  return panelBody(t('新增工單','New work order'),html`<form id="create">
    <p class="note">${t('試用資料請填化名與虛構地址。建單後即可選擇技師。','Use a fictional alias and address. Choose a technician after saving.')}</p>
    <div class="pair">
      <label>${t('客戶化名','Customer alias')}<input name="customer" required maxlength="32" autocomplete="off" placeholder="${t('例：江先生','e.g. Mr. Lee')}"></label>
      <label>${t('台北市服務區','Taipei district')}<select name="area">${options(data.areas)}</select></label>
    </div>
    <label>${t('到府地址','Service address')}<input required maxlength="96" name="address" autocomplete="off" placeholder="${t('路名、門牌、樓層','Street, building and floor')}"></label>
    <div class="pair">
      <label>${t('家電種類','Appliance')}<select name="device">${options(data.devices)}</select></label>
      <label class="check"><input name="urgent" type="checkbox">${t('標記為急件','Mark urgent')}</label>
    </div>
    <label>${t('故障說明','Fault description')}<textarea required maxlength="200" rows="2" name="issue" placeholder="${t('例：開機後只有送風，不會製冷','e.g. Fan runs but the air stays warm')}"></textarea></label>
    ${appointment(data,view.date,slot)}
    ${footer(t('建立工單','Create order'))}
  </form>`);
}

export function choices(data, date, slot, preferred) {
  const options = Object.entries(data.crew).map(([tech, name]) => {
    const jobs = dayJobs(data,date,tech);
    return { tech, name, jobs, busy: jobs.find(job => job.slot === slot) };
  });
  const full = options.every(option => option.busy);
  return html`<legend>${t('指派技師','Choose technician')}</legend>
    ${options.map(({ tech, name, jobs, busy }) => html`<label class="candidate">
      <input type="radio" name="tech" value="${tech}" required ${busy ? 'disabled' : preferred === tech ? 'checked' : ''}>
      ${avatar(tech)}<span>${local(name)}<small>${t('當日負載','Workload')} ${jobs.length}/${data.slots.length}</small></span>
      <b>${busy ? t('衝突','Booked') + ' · ' + busy.id : t('可指派','Available')}</b>
    </label>`)}
    ${full ? html`<p class="warning">${t('此時段已滿，請改選日期或時段。','All booked. Choose another date or window.')}</p>` : ''}`;
}

function dispatch(data, job, preferred) {
  return html`<form id="assign" data-id="${job.id}">
    ${appointment(data, job.date, job.slot)}
    <fieldset>${choices(data, job.date < taipei() ? taipei() : job.date, job.slot, preferred)}</fieldset>
    ${footer(t('確認指派','Confirm assignment'))}
  </form>`;
}

export function itemRow() {
  return html`<div class="line-item">
    <label>${t('類別','Type')}<select name="kind"><option value="labor">${t('工資','Labor')}</option><option value="part">${t('材料','Part')}</option></select></label>
    <label>${t('工料名稱','Item name')}<input name="name" required maxlength="48"></label>
    <label>${t('數量','Qty')}<input name="qty" type="number" inputmode="numeric" min="1" max="99" value="1" required></label>
    <label>${t('單價','Unit price')}<input name="price" type="number" inputmode="numeric" min="1" max="99999" required></label>
    <button type="button" data-remove aria-label="${t('移除此項','Remove item')}">${icon('x')}</button>
    <output></output>
  </div>`;
}

function report(job) {
  return html`<form id="finish" data-id="${job.id}">
    <h3>${t('工料明細','Labor & parts')}</h3>
    <div id="items">${itemRow()}</div>
    <button type="button" class="add-line" data-add>${icon('plus',18)}${t('新增工料','Add item')}</button>
    <div class="total">${t('工料合計','Total')}<output id="total">—</output></div>
    <label>${t('完工摘要','Repair summary')}<textarea required maxlength="500" rows="3" name="summary" placeholder="${t('處理方式與試機結果','Repair and test results')}"></textarea></label>
    ${upload()}
    ${footer(t('提交完工，送主管核對','Submit for review'))}
  </form>`;
}

function receipt(job) {
  return html`<section class="receipt">
    <div class="print-brand"><strong>巡修 RELAY · ${t('完工單','Service report')}</strong>
      <span>${t('試用資料，不作收款憑證','Demo only · Not proof of payment')}</span></div>
    <h3>${t('工料明細','Labor & parts')} <small>${job.invoice || ''}</small></h3>
    ${job.items.map(item => html`<div class="charge">
      <span>${item.kind === 'labor' ? t('工資','Labor') : t('材料','Part')}</span>
      <span>${local(item.name)}<small>${item.qty} × ${amount(item.price)}</small></span>
      <b>${amount(item.qty * item.price)}</b></div>`)}
    <div class="total">${t('工料合計','Total')}<strong>${amount(job.total)}</strong></div>
    <h3>${t('完工摘要','Repair summary')}</h3><p>${local(job.summary)}</p>
  </section>`;
}

function history(data, job) {
  return html`<details class="events" ${job.items ? 'open' : ''}><summary>${t('處理歷程','Activity')} · ${job.history.length}</summary>
    <ol>${job.history.map(event => html`<li>
      <span>${status[event.status]}<small>${['pending','assigned'].includes(event.status) ? t('客服','Dispatch') : event.status === 'closed' ? t('主管','Manager') : nameOf(data,job)}
        ${event.slot ? ' · ' + event.date + ' ' + range(event.slot) : ''}</small></span>
      <time>${timestamp(event.at)}</time></li>`)}</ol>
  </details>`;
}

function nextSteps(data, job, view) {
  if (!view.manager && ['closed','review'].includes(job.status)) {
    return html`<p class="note">${job.status === 'review' ? t('已提交，待主管核對。','Submitted for manager review.') : t('主管已核對結案。','Closed by the manager.')}</p>`;
  }
  if (job.status === 'closed') return html`<div class="actions"><button class="primary" data-print>${icon('printer')}${t('列印完工單','Print report')}</button></div>`;
  if (job.status === 'review') {
    if (view.role !== 'office') return html`<div class="actions"><button class="primary" data-review="${job.id}">${t('前往主管核對','Open billing desk')}${icon('arrow')}</button></div>`;
    return html`<form id="close" data-id="${job.id}">
      <label class="check"><input type="checkbox" required name="verified">
        ${t('已核對工料及總額','I verified all items and the total of')} ${amount(job.total)}</label>
      <p class="note">${t('結案後不能修改或再次計費。試用版不會實際扣款。','Closing locks the charges. No real payment is made.')}</p>
      ${footer(t('確認結案','Close order'),'tick')}
    </form>`;
  }
  if (view.role !== 'field') return html`<div class="actions"><button class="primary" data-field="${job.tech}" data-id="${job.id}">${t('前往技師端','Open in field view')}${icon('arrow')}</button></div>`;
  if (view.tech !== job.tech) {
    const current = local(data.crew[view.tech]);
    const assigned = nameOf(data,job);
    return html`<p class="note">${t('目前顯示 ' + current + ' 的路線。請先切換至負責技師，再處理這張工單。',
      'You are viewing ' + current + '’s route. Switch to the assigned technician before working on this order.')}</p>
      <div class="actions"><button class="primary" data-field="${job.tech}" data-id="${job.id}">${t('切換至 ','Switch to ')}${assigned}${icon('arrow')}</button></div>`;
  }
  if (job.status === 'accepted') {
    const conflict = data.jobs.find(other => other.tech === job.tech && other.status === 'onsite');
    if (conflict) return html`<p class="warning">${t('請先完成維修中的案件。','Complete the active job first.')}</p><div class="actions"><button class="primary" data-job="${conflict.id}">${conflict.id} ${icon('arrow')}</button></div>`;
  }
  return progress[job.status] ? html`<div class="actions">${fieldButton(job)}</div>` : '';
}

export function detailPanel(data, job, view, preferred) {
  const assign = job.status === 'pending';
  const editing = view.role === 'field' && view.tech === job.tech && job.status === 'onsite';
  const title = assign ? t('指派工單','Assign order') : editing ? t('完工回報','Service report') :
    job.status === 'closed' ? t('完工單','Service report') : t('工單明細','Order details');
  return panelBody(html`${title} <small>${job.id}</small>`,html`
    <section class="brief">
      <div>${statusTag(job)} ${urgentTag(job)} <strong>${device(data,job)} · ${local(job.customer)}</strong></div>
      <p>${local(job.issue)}</p>
      <div>${icon('pin',16)} ${district(data,job)} ${local(job.address)}</div>
      <div>${icon('clock',16)} ${job.date} · ${range(job.slot)} ${job.tech ? ' · ' + nameOf(data,job) : ''}</div>
    </section>
    ${assign ? dispatch(data,job,preferred) : editing ? report(job) : ''}
    ${job.items && view.manager ? receipt(job) : job.summary ? html`<section class="receipt">
      <h3>${t('完工摘要','Repair summary')}</h3><p>${local(job.summary)}</p></section>` : ''}
    ${picture(job.photo)}
    ${!assign && !editing ? nextSteps(data,job,view) : ''}
    ${editing ? '' : html`<button class="past" data-customer="${job.id}">${icon('person',17)}${t('客戶歷次工單','Customer history')}${icon('next',15)}</button>`}
    ${history(data,job)}`);
}
