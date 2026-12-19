import { connect } from '../client.mjs';
import { walk } from './walk.mjs';
import { dates, times, upcoming, isOpen, references, quote } from './plan.mjs';
import { en, t, projects, title, useName, finish, scope, ping, nt, statuses } from './projects.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const text = (selector, value) => { $(selector).textContent = value; };
const form = $('#planning');
const viewer = $('#viewer');
const records = $('#records');
const keys = Object.keys(projects);
let selected = 'light', angle = 0, editing = null, cancellation = null;
let actor = { role:'demo', id:'demo' }, data, mode = 'history', sending = false;

if (en) {
  all('[data-en]').forEach(el => { el.textContent = el.dataset.en; });
  all('[data-label]').forEach(el => el.setAttribute('aria-label', el.dataset.label));
  $('.back').href = '/?lang=en';
  $('.locale').href = './';
  $('.locale').lang = 'zh-Hant';
  $('.locale').setAttribute('aria-label','繁體中文');
  text('.locale', '中文');
  $('#alias').placeholder = 'e.g. Rowan';
  document.title = 'SILL Interior Design Studio, Taipei — Homes & Commercial Spaces';
  const description = 'Explore three interiors, estimate design and construction costs, and book a first meeting with SILL in Taipei.';
  $('meta[name=description]').content = description;
  $('meta[property="og:description"]').content = description;
  $('meta[property="og:locale"]').content = 'en_US';
  $('meta[property="og:title"]').content = document.title;
  $('meta[property="og:image:alt"]').content = projects.light.alt;
  $('link[rel=canonical]').href = $('link[hreflang=en]').href;
  $('meta[property="og:url"]').content = $('link[rel=canonical]').href;
}

const tour = walk(t);
function selectProject(key) {
  tour.select(key,title(key));
  const item = projects[key];
  const last = references[selected];
  const keepDraft = editing || form.elements.reference.value !== selected ||
    Object.keys(last).some(field => String(last[field]) !== form.elements[field].value);
  const { area, use } = references[key];
  selected = key;
  if (!keepDraft && form.elements.reference.value !== key) useReference(key);
  all('[data-work]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.work === key));
    btn.setAttribute('aria-label', btn.textContent + ' ' + title(btn.dataset.work));
  });
  const hero = $('#panorama');
  hero.dataset.project = key;
  $('#mobile-photo').srcset = key + '-square.webp';
  hero.src = key + '.webp';
  hero.alt = item.alt;
  $('#detail').src = key + '-detail.webp';
  $('#detail').alt = item.detail;
  for (const field of ['name','english','headline','idea','programme','materials']) text('#' + field, item[field]);
  text('#detail-caption', item.caption);
  text('#plate','0' + (keys.indexOf(key) + 1));
  text('#facts', [item.place, useName(use), ping(area), item.year].join(en ? '  /  ' : '　/　'));
}

function step(offset) {
  selectProject(keys[(keys.indexOf(selected) + keys.length + offset) % keys.length]);
}
all('[data-work]').forEach(button => button.onclick = () => selectProject(button.dataset.work));
$('#next').onclick = () => step(1);
$('#prev').onclick = () => step(-1);
selectProject(selected);

function showPhoto(index) {
  angle = index;
  const item = projects[selected];
  const image = $('#photo');
  image.src = selected + (angle ? '-detail' : '') + '.webp';
  image.alt = angle ? item.detail : item.alt;
  text('#photo-title', title(selected) + '　/　' + (index + 1) + ' — 2');
  text('#photo-caption', angle ? item.caption : item.place);
  if (!viewer.open) viewer.showModal();
}
$('.zoom').onclick = () => showPhoto(0);
$('#detail').onclick = $('#open-detail').onclick = () => showPhoto(1);
$('#switch-photo').onclick = $('#photo').onclick = () => showPhoto(1-angle);
viewer.onkeydown = event => {
  if (['ArrowLeft','ArrowRight'].includes(event.key)) showPhoto(1-angle);
};
all('[data-close]').forEach(btn => btn.onclick = () => btn.closest('dialog').close());
let touch;
$('.frame').onpointerdown = event => {
  if (event.target === $('#panorama')) touch = { x:event.clientX, y:event.clientY };
};
$('.frame').onpointercancel = () => { touch = null; };
$('.frame').onpointerup = event => {
  if (!touch || event.target !== $('#panorama')) return;
  const dx = event.clientX - touch.x, dy = event.clientY - touch.y;
  touch = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)*1.3) step(dx < 0 ? 1 : -1);
  else if (Math.hypot(dx,dy) < 8) showPhoto(0);
};

const draft = () => ({
  reference: $('#reference').value, area: $('#area').valueAsNumber,
  use: form.elements.use.value, level: form.elements.level.value,
});
function updateQuote() {
  const plan = draft();
  text('#scope', scope(plan));
  text('#error','');
  let estimate;
  try {
    estimate = quote(plan);
    text('#sqm', '≈ ' + (plan.area*3.305785).toFixed(1) + ' m²');
    const total = en ? nt(estimate.total) : 'NT$ ' + estimate.total.map(n => n/10000).join(' – ') + ' 萬';
    text('#total', total);
    for (const field of ['build','design']) text('#' + field, nt(estimate[field]));
  } catch (error) {
    text('#total', error.message.split(' | ')[en ? 1 : 0]);
    text('#sqm','');
    text('#build','—');
    text('#design','—');
  }
  $('#total').classList.toggle('invalid', !estimate);
  $('#area').setAttribute('aria-invalid',String(!estimate));
  $('#download').disabled = !estimate;
}

function fillPlan(plan) {
  for (const field of ['reference','use','level','area']) form.elements[field].value = plan[field];
  updateQuote();
}
function useReference(key) {
  fillPlan({ ...references[key], reference:key });
}
$('#reference').onchange = event => useReference(event.target.value);
$('.inputs').oninput = updateQuote;
all('[data-start]').forEach(link => link.onclick = () => {
  if (!editing && $('#reference').value !== selected) useReference(selected);
});
updateQuote();

function download(plan) {
  const estimate = plan.estimate || quote(plan);
  const lines = ['SILL　隅所　/　' + t('空間規劃摘要','Project summary'), ''];
  if (plan.id) {
    lines.push(plan.alias + '　/　' + statuses[plan.status],
      t('初談　','Visit　') + plan.slot.replace('T',' ') + '　(Taipei, UTC+8)　45 min',
      t('預約編號　','Booking　') + plan.id, '');
  }
  lines.push(t('參考作品　','Reference　') + title(plan.reference) + '　/　' + projects[plan.reference].place,
    [useName(plan.use), ping(plan.area), finish[plan.level]].join('　/　'),
    scope(plan), '', t('工程費　','Construction　') + nt(estimate.build),
    t('設計費　','Design　') + nt(estimate.design), t('合計　','Total　') + nt(estimate.total),
    '', $('#conditions').textContent, t('僅供試用，未安排實際會面。','Demo only. No real meeting has been scheduled.'));
  const url = URL.createObjectURL(new Blob(['\ufeff',lines.join('\r\n')], { type:'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'SILL-' + plan.reference + (plan.id ? '-' + plan.id.slice(0,8) : '') + '.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$('#download').onclick = () => download(draft());

const dayFormat = new Intl.DateTimeFormat(en ? 'en-US':'zh-TW',
  { month:'short',day:'numeric',weekday:'short',timeZone:'Asia/Taipei' });
const slotId = time => $('#day').value + 'T' + time;
const busySlots = () => new Set([...(data.busy || []), ...data.bookings
  .filter(b => b.id !== editing?.id && b.status !== 'cancelled').map(b => b.slot)]);

for (const time of times) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'time';
  input.value = time;
  input.required = true;
  const span = document.createElement('span');
  span.textContent = time;
  label.append(input,span);
  $('#times').append(label);
}
function refreshTimes() {
  if (!data) return;
  const busy = busySlots();
  const options = all('#times input');
  const chosen = options.find(el => el.checked);
  for (const option of options) {
    option.disabled = busy.has(slotId(option.value)) || !$('#day').value;
    if (option.disabled) option.checked = false;
  }
  const free = options.some(el => !el.disabled);
  text('#availability', !free ? t('這天已約滿，請選其他日期。','Fully booked. Choose another date.') :
    chosen?.disabled ? t('原時段已無法預約，請重新選擇。','Your time is no longer available. Choose another.') : '');
  $('#submit').disabled = !free || sending;
}
function refreshDates(day = $('#day').value) {
  if (!data) return;
  const busy = busySlots();
  const available = dates();
  const options = available.map(date => {
    const full = times.every(time => busy.has(date + 'T' + time));
    const label = dayFormat.format(new Date(date+'T12:00:00+08:00')) + (full ? t('・已滿',' · Full') : '');
    const option = new Option(label, date);
    option.disabled = full;
    return option;
  });
  $('#day').replaceChildren(...options);
  if (available.includes(day)) $('#day').value = day;
  else if (day) all('#times input').forEach(input => { input.checked = false; });
  refreshTimes();
}
$('#day').onchange = () => {
  all('#times input').forEach(input => { input.checked = false; });
  refreshTimes();
  text('#error', '');
};
$('#times').onchange = () => { text('#availability',''); text('#error',''); };
$('#alias').oninput = () => text('#error','');

function setEditing(booking = null) {
  editing = booking ? { id:booking.id, revision:booking.revision } : null;
  $('.editing').hidden = !editing;
  all('[data-abort]').forEach(button => { button.hidden = !editing; });
  text('#submit span', editing ? t('儲存預約變更','Save changes') : t('送出初談預約','Request a visit'));
  $('#alias').value = booking?.alias || '';
  all('#times input').forEach(el => { el.checked = false; });
  refreshDates(booking?.slot.slice(0,10) || '');
  if (booking) {
    fillPlan(booking);
    form.elements.time.value = booking.slot.slice(11);
  }
  text('#error','');
}
all('[data-abort]').forEach(btn => btn.onclick = () => {
  setEditing();
  useReference(selected);
  openRecords('history');
});

function toPlanner() {
  records.close();
  $('#plan h2').focus({preventScroll:true});
  $('#plan').scrollIntoView();
}
$('#new').onclick = toPlanner;
const myBookings = () => (data?.bookings || []).filter(b => actor.role === 'guest' || b.customerId === actor.id);
const canManage = () => ['staff','demo','owner'].includes(actor.role);
function openRecords(view, message = '') {
  if (view === 'studio' && !canManage()) return;
  mode = view;
  text('#notice',message);
  text('#record-error','');
  renderList();
  if (!records.open) records.showModal();
  records.scrollTop = 0;
}
all('[data-history]').forEach(btn => btn.onclick = () => openRecords(actor.role === 'staff' ? 'studio':'history'));
$('#desk').onclick = () => openRecords('studio');

function node(tag, value, className = '') {
  const el = document.createElement(tag);
  el.textContent = value;
  el.className = className;
  return el;
}
function actionButton(label, handler, primary = false) {
  const btn = node('button',label,primary ? 'solid' : 'line-action');
  btn.type = 'button';
  btn.onclick = handler;
  return btn;
}
function renderList() {
  const studio = mode === 'studio';
  text('#record-title', studio ? t('工作室接案','Studio desk') : t('我的預約','My bookings'));
  $('#new').hidden = studio;
  const list = $('#list');
  list.replaceChildren();
  if (!data) {
    list.append(node('p', t('正在載入預約…','Loading bookings…')));
    return;
  }
  const entries = studio ? [...data.bookings] : myBookings();
  if (!entries.length) list.append(node('p',t('還沒有初談預約。','No consultations booked yet.')));
  if (studio) entries.sort((a,b) => Number(isOpen(b))-Number(isOpen(a)) || a.slot.localeCompare(b.slot));
  for (const b of entries) {
    const article = document.createElement('article');
    const status = node('div','','status');
    status.append(node('span',statuses[b.status]), node('span','#' + b.id.slice(0,8).toUpperCase()));
    const alias = node('h3',b.alias);
    const visit = node('p',b.slot.replace('T','　') + t('　台北時間 · 45 分鐘','　Taipei · 45 min'));
    const plan = node('p',[title(b.reference), useName(b.use), ping(b.area), finish[b.level]].join(' / '));
    const total = node('p', t('預算　','Estimate　') + nt(b.estimate.total));
    const actions = node('div','','actions');
    actions.append(actionButton(t('下載摘要','Download'), () => download(b)));
    if (isOpen(b)) {
      if (studio) {
        const confirm = b.status === 'pending';
        actions.append(actionButton(confirm ? t('確認初談','Confirm visit') : t('標記完成','Complete visit'),
          () => changeStatus(confirm ? 'confirm':'complete', b),true));
      } else if (upcoming(b.slot)) {
        actions.append(actionButton(t('修改預約','Edit booking'), () => { setEditing(b); toPlanner(); }),
          actionButton(t('取消預約','Cancel booking'), () => {
            cancellation = b;
            text('#cancel-info', b.alias + '　' + b.slot.replace('T',' '));
            $('#cancel').showModal();
          }));
      }
    }
    article.append(status,alias,visit,plan,total,actions);
    list.append(article);
  }
}

const api = connect('sill', (state, user = { role:'demo',id:'demo' }) => {
  actor = user;
  data = state;
  const staff = actor.role === 'staff';
  $('#desk').hidden = !canManage();
  all('[data-customer]').forEach(el => { el.hidden = staff; });
  if (staff) {
    text('nav [data-history]',t('工作室接案','Studio desk'));
    text('.consult span',t('規劃試算','Plan costs'));
  }
  refreshDates();
  if (records.open) renderList();
});

async function changeStatus(action, booking) {
  if (sending) return;
  sending = true;
  records.setAttribute('aria-busy','true');
  text('#record-error','');
  try {
    await api.send(action,{ id:booking.id, revision:booking.revision });
    const next = {confirm:'confirmed',complete:'completed',cancel:'cancelled'}[action];
    text('#notice', booking.alias + '　' + statuses[next]);
    if (booking.id === editing?.id) setEditing();
  } catch (error) {
    text('#record-error',error.message);
  } finally {
    sending = false;
    records.removeAttribute('aria-busy');
    refreshTimes();
    records.scrollTop = 0;
    $('#records [data-close]').focus({preventScroll:true});
  }
}
$('#release').onclick = () => { $('#cancel').close(); changeStatus('cancel', cancellation); };

form.onsubmit = async event => {
  event.preventDefault();
  if (sending || actor.role === 'staff') return;
  const plan = { ...draft(), alias:$('#alias').value, slot:slotId(form.elements.time.value) };
  const revision = editing;
  sending = true;
  $('#submit').disabled = true;
  text('#error','');
  try {
    await api.send(revision ? 'revise':'book', { ...plan, ...revision });
    setEditing();
    openRecords('history', revision ? t('預約已更新，待工作室確認。','Booking updated and awaiting confirmation.') :
      t('已收到預約，請在這裡查看確認狀態。','Request received. Check here for confirmation.'));
  } catch (error) {
    text('#error',error.message);
  } finally {
    sending = false;
    refreshTimes();
  }
};
