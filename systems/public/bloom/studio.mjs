import { connect, lang } from '../client.mjs';
import {
  CLOSE, HORIZON, LUNCH, OPEN, REOPEN, STEP, conflict, nowInTaipei, pad,
  plusDays, serviceById, services, slots, started, stylists, time,
} from './schedule.mjs';
import { icon } from './icons.mjs';
import {
  button, code, dateInput, dateLabel, details, div, el, en, firstSlot, heading, mins,
  names, period, portrait, price, problem, rest, span, status, t, timePicker, tool,
} from './ui.mjs';

const $ = selector => document.querySelector(selector);
const studio = $('#studio'), booking = $('#booking'), office = $('#office'), sheet = $('#sheet');
const nav = $('#views');
const menu = {
  book: t('線上預約', 'Book'),
  records: t('預約查詢', 'Bookings'),
  desk: t('櫃檯排班', 'Front desk'),
};
const steps = [
  t('服務', 'Service'), t('設計師', 'Stylist'), t('時段', 'Time'), t('確認', 'Review'),
];
const looks = [
  ['Airy Bob', '輕盈短剪', '層次短髮的輕盈線條', 'Soft layers of a short textured bob'],
  ['Amber Glow', '琥珀暖棕', '日光下的琥珀棕髮色', 'Sunlit copper brown waves'],
  ['Silk Veil', '柔光髮浴', '柔順亮澤的長直髮', 'Glossy, silky straight hair'],
];
const descriptions = {
  cut: t('洗髮、剪裁與吹整', 'Wash, custom cut & blow-dry'),
  color: t('髮色諮詢、全染與吹整', 'Consultation, color & blow-dry'),
  care: t('髮質診斷、修護與吹整', 'Hair analysis, mask & blow-dry'),
};
const specialties = {
  Mina: t('日系短髮、輕盈層次', 'Soft bobs & airy layers'),
  Ren: t('俐落剪裁、霧感髮色', 'Clean cuts & muted color'),
  Yuki: t('長髮線條、光澤修護', 'Long layers & glossy finishes'),
};

let events = [], now = nowInTaipei(), sending = false;
let view = 'book', step = 0, look = 0, draft = { alias: '' };
let day = now.date, query = '', focusId, panel, message = '', error = '';
const find = id => events.find(e => e.id === id);
const identity = e => ({ id: e.id, revision: e.revision });
const rangeEnd = () => plusDays(now.date, HORIZON);
function validDeskDay(d) {
  return /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) &&
    d >= plusDays(now.date, -7) && d <= rangeEnd() && plusDays(d, 0) === d;
}

document.title = t('留白髮所 · 線上預約與櫃檯排班', 'Bloom Hair Studio · Appointments & schedule');
document.documentElement.lang = lang;
$('#back').href = en ? '/?lang=en' : '/';
$('#back').replaceChildren(icon('left'), t('作品集', 'Portfolio'));
$('#trial').textContent = t('試用', 'Demo');
nav.setAttribute('aria-label', t('髮所功能', 'Studio navigation'));
for (const [key, label] of Object.entries(menu)) {
  const item = button('', () => navigate(key), label);
  item.dataset.view = key;
  nav.append(item);
}

function showLook(index) {
  look = (index + looks.length) % looks.length;
  const [name, zh, alt, altEn] = looks[look];
  const photo = $('#look');
  photo.src = './' + services[look].id + '.jpg';
  photo.alt = t(alt, altEn);
  const caption = div('look-label',
    div('index', pad(look + 1), el('i'), '03'),
    div('look-name', el('em', '', name), !en ? span('', zh) : null));
  caption.setAttribute('aria-live', 'polite');
  const previous = tool('left', t('上一張髮型照', 'Previous look'), () => showLook(look - 1));
  const next = tool('right', t('下一張髮型照', 'Next look'), () => showLook(look + 1));
  const focused = $('#caption').contains(document.activeElement) && document.activeElement;
  $('#caption').replaceChildren(caption, div('gallery-nav', previous, next));
  if (focused) (focused.title === previous.title ? previous : next).focus({ preventScroll: true });
}
showLook(0);

function navigate(key, id) {
  if (sending) return;
  if (sheet.open) sheet.close();
  panel = null;
  view = key;
  focusId = id;
  error = message = '';
  if (key === 'desk' && find(id)) day = find(id).date;
  if (key === 'records') query = id ? code(find(id)) : '';
  render(true);
}

function go(next) {
  if (sending) return;
  step = next;
  error = '';
  if (step === 0) showLook(0);
  render(true);
}

function progress() {
  const bar = el('ol', 'steps');
  steps.forEach((label, i) => {
    const n = span('number', i < step ? icon('check') : String(i + 1));
    const content = i < step ? button('', () => go(i), n, label) : span('', n, label);
    if (i === step) content.setAttribute('aria-current', 'step');
    bar.append(el('li', i === step ? 'active' : i < step ? 'done' : '', content));
  });
  return bar;
}

function servicesView() {
  const rows = div('choices');
  services.forEach((service, i) => {
    const row = button('choice', () => {
      if (service.id !== draft.service) {
        draft = { service: service.id, alias: draft.alias };
      }
      showLook(i);
      go(1);
    }, span('drawing', icon(service.id)),
    span('copy', el('strong', '', names[service.id]), span('description', descriptions[service.id])),
    span('amount', el('b', '', price(service.price)), span('duration', icon('clock'), mins(service.duration))),
    span('advance', icon('right')));
    row.dataset.service = service.id;
    rows.append(row);
  });
  return [heading(t('選擇服務', 'Choose a service'), 'Services'), rows,
    div('hours', icon('shop'), span('', t('營業時間', 'Open') + ' 10:00 – 19:30'),
      el('i'), span('', t('午休', 'Lunch') + ' 13:00 – 14:00'))];
}

function stylistView() {
  const list = div('choices people');
  const service = serviceById(draft.service);
  for (const stylist of stylists) {
    const soonest = firstSlot(events, stylist, service.duration, now);
    const text = soonest && (soonest.date === now.date ? t('今天', 'Today') : dateLabel(soonest.date)) + ' ' + time(soonest.start);
    const choose = button('choice', () => {
      if (stylist !== draft.stylist || draft.date < now.date) {
        draft.stylist = stylist;
        draft.date = soonest.date;
        draft.start = undefined;
      }
      go(2);
    }, portrait(stylist), span('copy', el('strong', '', stylist), span('description', specialties[stylist])),
    span('soon', span('', t('最快可約', 'Next opening')), el('b', '', text || t('已約滿', 'Full'))),
    span('advance', icon('right')));
    choose.disabled = !soonest;
    list.append(choose);
  }
  return [heading(t('選擇設計師', 'Choose your stylist'), 'Stylists'), list];
}

function selection(place) {
  const service = serviceById(draft.service);
  return div('selection',
    button('text-link', () => go(place), icon('left'), steps[place]),
    span('', [names[service.id], place >= 1 ? draft.stylist : '', mins(service.duration)].filter(Boolean).join(' · ')));
}

function whenView() {
  return [heading(t('選擇時段', 'Choose a time'), 'Availability'),
    timePicker(events, draft, now, date => {
      draft.date = date;
      draft.start = undefined;
      render();
      booking.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }, start => {
      draft.start = start;
      draft.end = start + serviceById(draft.service).duration;
      go(3);
    })];
}

function reviewView() {
  const form = el('form', 'confirm');
  const input = el('input');
  input.id = 'alias';
  input.autocomplete = 'off';
  input.required = true;
  input.value = draft.alias;
  input.placeholder = t('例如：小葉', 'e.g. Robin');
  input.addEventListener('input', () => { draft.alias = input.value; });
  const reason = conflict(events, draft, now);
  const submit = el('button', 'primary wide', t('確認預約', 'Confirm booking'), icon('right'));
  submit.type = 'submit';
  submit.disabled = !!reason;
  form.append(details(draft, now),
    el('label', 'field', span('', t('顧客別名', 'Nickname')), input),
    el('p', 'hint', t('請用 1–24 字的虛構別名。試用不會實際預訂或扣款。', 'Use a fictional nickname (1–24 characters). No real booking or payment.')));
  if (reason) form.append(problem(reason.split(' | ')[en ? 1 : 0]),
    button('secondary wide', () => go(2), t('重選時段', 'Choose another time')));
  else {
    if (error) form.append(problem(error));
    form.append(submit);
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (reason) return;
    const { date, stylist, start, service, alias } = draft;
    save('book', { date, stylist, start, service, alias });
  });
  return [heading(t('確認預約', 'Review booking'), 'Review'), form];
}

function customerButton(e) {
  return button('secondary', () => navigate('records', e.id), t('顧客核對', 'Customer view'), icon('right'));
}

function successView() {
  const e = find(focusId);
  return [span('complete', icon('check')),
    heading(e.cancelled ? t('預約已取消', 'Booking cancelled') : e.revision > 1 ? t('預約已改期', 'Rescheduled') : t('預約成功', 'Booking confirmed')),
    details(e, now),
    el('p', 'hint', t('此為試用預約，可在「預約查詢」查看最新狀態。', 'Demo only. Check Bookings for the latest status.')),
    div('actions', button('secondary', () => go(0), t('再約一次', 'Book again')),
      button('primary', () => navigate('desk', e.id), t('查看櫃檯排班', 'View at desk'), icon('right')))];
}

function renderBook() {
  if (step === 4 && !find(focusId)) step = 0;
  studio.dataset.step = step;
  const parts = [servicesView, stylistView, whenView, reviewView, successView][step]();
  booking.replaceChildren(...(step === 4 ? [] : [progress()]), ...parts);
  if (step > 0 && step < 4) booking.append(selection(step - 1));
}

function renderRecords() {
  const search = el('input');
  search.id = 'search';
  search.type = 'search';
  search.value = query;
  search.autocomplete = 'off';
  search.placeholder = t('輸入別名或預約編號', 'Nickname or booking reference');
  search.setAttribute('aria-label', search.placeholder);
  const results = div('results');
  const update = () => {
    const q = query.trim().toLowerCase();
    const matches = events.filter(e => e.service && (!q || e.alias.toLowerCase().includes(q) ||
      code(e).toLowerCase().includes(q))).reverse();
    results.replaceChildren();
    if (!matches.length) results.append(el('p', 'empty', t('查無預約，請核對別名或編號。', 'No matches. Check your nickname or reference.')));
    for (const e of matches) {
      const card = el('article', 'record',
        div('rec-id', span('', code(e)), span(e.cancelled ? 'badge void' : 'badge', status(e, now))),
        div('rec-name', el('strong', '', e.alias), span('', names[e.service] + ' · ' + e.stylist)),
        div('rec-date', el('strong', '', dateLabel(e.date)), span('', period(e))),
        span('rec-cost', price(serviceById(e.service).price)),
        button('secondary', () => navigate('desk', e.id), t('查看排班', 'View at desk'), icon('right')));
      results.append(card);
    }
  };
  search.addEventListener('input', () => { query = search.value; update(); });
  update();
  office.replaceChildren(div('page-head', heading(menu.records, 'Bookings'),
    button('primary', () => { step = 0; navigate('book'); }, icon('plus'), t('新增預約', 'New booking'))),
    div('search-bar', icon('search'), search, button('text-link', () => { query = search.value = ''; update(); search.focus(); }, t('全部', 'Show all'))),
    el('p', 'hint', t('僅顯示這個瀏覽器的試用預約，最新建立的排在最前面。', 'Demo bookings in this browser, newest first.')), results);
}

function setDay(date) {
  day = date;
  message = '';
  focusId = null;
  render();
}
function openEntry(e) {
  panel = { mode: 'inspect', original: e };
  openSheet();
}
function showBlock() {
  panel = { mode: 'block', date: day < now.date ? now.date : day, stylist: stylists[0] };
  openSheet();
}
function timetable(items) {
  const grid = div('agenda');
  grid.setAttribute('aria-label', t('設計師當日時間表', 'Staff schedule'));
  grid.append(span('corner', t('時間', 'Time')));
  stylists.forEach(stylist => grid.append(div('stylist', portrait(stylist), el('strong', '', stylist))));
  const place = (cell, col, start, end) => {
    cell.style.gridColumn = col;
    cell.style.gridRow = (2 + (start - OPEN) / STEP) + ' / span ' + ((end - start) / STEP);
    grid.append(cell);
  };
  for (let start = OPEN; start < CLOSE; start += STEP) {
    const onHour = start % 60 === 0;
    place(span(onHour ? 'tick' : 'tick half', time(start)), 1, start, start + STEP);
    place(div(onHour ? 'line' : 'line half'), '2 / -1', start, start + STEP);
  }
  place(div('lunch', icon('clock'), t('午休', 'Lunch'), '13:00 – 14:00'), '2 / -1', LUNCH, REOPEN);
  grid.append(span('closing', time(CLOSE)));
  for (const e of items) {
    const event = button('event ' + (e.service || 'break') + (e.id === focusId ? ' marked' : ''), () => openEntry(e),
      el('strong', '', e.service ? e.alias : rest), e.service ? span('service', names[e.service]) : null,
      span('range', time(e.start) + '–' + time(e.end)));
    event.setAttribute('aria-label', [e.stylist, period(e), e.alias, names[e.service] || rest, code(e)].filter(Boolean).join(' '));
    event.dataset.event = e.id;
    place(event, 2 + stylists.indexOf(e.stylist), e.start, e.end);
  }
  return grid;
}

function renderDesk() {
  const entries = events.filter(e => e.date === day).sort((a, b) => a.start - b.start);
  const live = entries.filter(e => !e.cancelled);
  const count = live.filter(e => e.service).length;
  const cancelled = entries.filter(e => e.cancelled);
  const mark = find(focusId);
  const dateControls = div('desk-day',
    tool('prev', t('前一天', 'Previous day'), () => setDay(plusDays(day, -1)), day <= plusDays(now.date, -7)),
    dateInput(day, now.date, setDay, true),
    tool('next', t('後一天', 'Next day'), () => setDay(plusDays(day, 1)), day >= rangeEnd()),
    button('secondary', () => setDay(now.date), t('今天', 'Today')));
  const summary = div('summary', el('strong', '', dateLabel(day)),
    span('', count + t(' 筆預約', count === 1 ? ' appointment' : ' appointments')), span('', live.length - count + t(' 段休息', live.length - count === 1 ? ' break' : ' breaks')));
  office.replaceChildren(
    div('page-head', heading(t('櫃檯排班', 'Front desk'), 'Schedule'),
      button('primary', showBlock, icon('plus'), t('封鎖休息時段', 'Block a break'))),
    div('desk-filters', dateControls, summary));
  if (message || mark) {
    const notice = div('notice', icon('check'), span('', message || t('已選預約', 'Selected booking')));
    notice.setAttribute('role', 'status');
    if (mark) {
      notice.append(button('text-link', () => openEntry(mark),
        (mark.alias || rest) + ' · ' + mark.stylist + ' · ' + period(mark), icon('next')));
      if (mark.service) notice.append(customerButton(mark));
    }
    office.append(notice);
  }
  office.append(el('p', 'hint', t('台北時間 · 點選預約可改期或取消，點選休息可解除封鎖。', 'Taipei time · Select an appointment to change it, or a break to release it.')),
    timetable(live));
  if (cancelled.length) {
    const archive = div('cancelled', el('h2', '', t('已取消預約', 'Cancellations')));
    for (const e of cancelled) archive.append(div('cancel-row', span('', [code(e), e.alias, e.stylist, period(e)].join(' · ')), customerButton(e)));
    office.append(archive);
  }
}

function openSheet() {
  error = '';
  renderSheet();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  sheet.querySelector('h2').focus({ preventScroll: true });
}

function closeSheet() {
  if (sending) return;
  sheet.close();
  panel = null;
  error = '';
}
sheet.addEventListener('cancel', event => { event.preventDefault(); closeSheet(); });

function inspect(e) {
  const actions = div('actions');
  if (!started(e, now) && !e.cancelled) {
    if (e.service) {
      actions.append(
        button('secondary danger', () => { panel.mode = 'cancel'; openSheet(); }, t('取消預約', 'Cancel booking')),
        button('primary', () => {
          panel = { mode: 'reschedule', original: e, id: e.id, service: e.service, date: e.date, stylist: e.stylist };
          openSheet();
        }, t('改期', 'Reschedule'), icon('right')));
    } else {
      actions.append(button('primary', () => { panel.mode = 'unblock'; openSheet(); }, t('解除封鎖', 'Release break')));
    }
  } else if (!e.cancelled) {
    actions.append(el('p', 'hint', t('時段已開始，無法更動。', 'This time has already started.')));
  }
  return [details(e, now), actions, ...(e.service ? [customerButton(e)] : [])];
}

function rescheduleView(e) {
  const selectDate = date => {
    panel.date = date;
    panel.start = undefined;
    error = '';
    renderSheet();
    sheet.querySelector('.day[aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  const selectStart = start => {
    panel.start = start;
    error = '';
    renderSheet();
    sheet.querySelector('.primary').focus();
  };
  const picker = timePicker(events, panel, now, selectDate, selectStart);
  const { date, start } = panel;
  const ready = start != null && slots(events, { ...panel, duration: serviceById(e.service).duration }, now).includes(start);
  const submit = button('primary', () => save('reschedule', { ...identity(e), date, start }), t('確認改期', 'Confirm change'));
  submit.disabled = !ready;
  return [el('p', 'old', [e.alias, e.stylist, names[e.service], dateLabel(e.date), period(e)].join(' · ')), picker,
    ready ? div('new-time', icon('right'), dateLabel(date), period({ start, end:start + e.end - e.start })) :
      el('p', 'hint', t('選新的時間，確認後才會更動原約。', 'Your original booking stays until you confirm a new time.')),
    div('actions', button('secondary', () => openEntry(e), t('返回', 'Back')), submit)];
}

function selectField(label, options, value, change, format = String) {
  const input = el('select');
  for (const option of options) input.add(new Option(format(option), option));
  input.value = value;
  input.disabled = !options.length;
  input.addEventListener('change', () => change(input.value));
  return el('label', 'field', span('', label), input);
}

function blockView() {
  const choose = (field, value) => {
    panel[field] = value;
    if (field !== 'end') panel.end = undefined;
    if (field !== 'start' && field !== 'end') panel.start = undefined;
    error = '';
    renderSheet();
    sheet.querySelectorAll('.field :is(input,select)')[['stylist', 'date', 'start', 'end'].indexOf(field)]?.focus({ preventScroll:true });
  };
  const { stylist, date } = panel;
  const free = slots(events, { date, stylist, duration: STEP }, now);
  if (panel.start == null) panel.start = free[0];
  const { start } = panel;
  const ends = [];
  for (let min = start; free.includes(min); min += STEP) ends.push(min + STEP);
  if (panel.end == null) panel.end = ends[0];
  const { end } = panel;
  const saveBreak = button('primary', () => save('block', { stylist, date, start, end }), t('確認封鎖', 'Block time'));
  saveBreak.disabled = !ends.includes(end);
  const nodes = [
    selectField(t('設計師', 'Stylist'), stylists, stylist, v => choose('stylist', v)),
    el('label', 'field', span('', t('日期', 'Date')), dateInput(date, now.date, v => choose('date', v))),
    div('interval', selectField(t('開始', 'Start'), free, start, v => choose('start', Number(v)), time),
      selectField(t('結束', 'End'), ends, end, v => choose('end', Number(v)), time)),
  ];
  if (free.length && !free.includes(start)) {
    nodes.push(problem(t('剛才的空檔已被占用，請重選時間。', 'That time is no longer free. Select a new start.')));
  } else if (!free.length) {
    nodes.push(el('p', 'empty', t('這天已無空檔，請換日期或設計師。', 'No openings. Change the date or stylist.')));
    if (date < rangeEnd()) nodes.push(button('text-link', () => choose('date', plusDays(date, 1)), t('換到隔天', 'Next day'), icon('next')));
  } else {
    nodes.push(el('p', 'hint', t('只列出空檔。封鎖後，顧客將無法預約這段時間。', 'Only openings are listed. Customers cannot book during a break.')));
  }
  nodes.push(div('actions', button('secondary', closeSheet, t('返回', 'Back')), saveBreak));
  return nodes;
}

function renderSheet() {
  const { mode, original: e } = panel;
  const titles = {
    inspect: e?.service ? t('預約明細', 'Appointment') : t('休息時段', 'Break'),
    block: t('封鎖休息時段', 'Block a break'),
    cancel: t('取消這筆預約？', 'Cancel this booking?'),
    unblock: t('解除休息時段？', 'Release this break?'),
    reschedule: t('更改預約時段', 'Reschedule'),
  };
  const title = el('h2', '', titles[mode]);
  title.id = 'dialog-title';
  title.tabIndex = -1;
  const head = div('sheet-head', title, tool('close', t('關閉', 'Close'), closeSheet));
  const changed = e && JSON.stringify(find(e.id)) !== JSON.stringify(e);
  let items;
  if (changed) {
    items = [problem(t('這筆排程已異動，請回時間表重新選取。', 'This entry changed. Select it again from the schedule.')),
      button('secondary', closeSheet, t('返回時間表', 'Back to schedule'))];
  } else if (mode === 'block') items = blockView();
  else if (mode === 'inspect') items = inspect(e);
  else if (mode === 'reschedule') items = rescheduleView(e);
  else {
    items = [details(e, now), div('actions', button('secondary', () => openEntry(e), t('保留原時段', 'Keep time')),
      button('primary' + (mode === 'cancel' ? ' danger' : ''), () => save(mode, identity(e)),
        mode === 'cancel' ? t('確認取消', 'Confirm cancellation') : t('確認解除', 'Confirm release')))];
  }
  sheet.replaceChildren(head, ...items);
  if (error && !changed) sheet.append(problem(error));
}

function render(top = false) {
  now = nowInTaipei();
  if (!validDeskDay(day)) day = now.date;
  if (step === 2 && draft.date < now.date) draft.date = now.date;
  const active = document.activeElement;
  const inputId = active.tagName === 'INPUT' ? active.id : '';
  const caret = inputId ? [active.selectionStart, active.selectionEnd] : null;
  for (const item of nav.children) {
    if (item.dataset.view === view) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
    item.disabled = false;
  }
  studio.hidden = view !== 'book';
  office.hidden = !studio.hidden;
  if (view === 'book') renderBook();
  else if (view === 'records') renderRecords();
  else renderDesk();
  const address = new URL(location.href);
  address.hash = view === 'desk' ? 'desk-' + day : view === 'records' ? 'records' :
    step === 4 ? 'booked-' + focusId : '';
  history.replaceState(null, '', address);
  if (sheet.open && panel) renderSheet();
  if (top) {
    (studio.hidden ? office : booking).querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else if (inputId && !active.isConnected) {
    const input = document.getElementById(inputId);
    input?.focus({ preventScroll: true });
    if (input && caret[0] != null) input.setSelectionRange(...caret);
  }
}

async function save(action, payload) {
  if (sending) return;
  sending = true;
  error = '';
  const area = sheet.open ? sheet : booking;
  area.setAttribute('aria-busy', 'true');
  for (const b of document.querySelectorAll('main button, main input, nav button, dialog button, dialog input, dialog select')) {
    if (!b.disabled) {
      b.dataset.busy = 'true';
      b.disabled = true;
    }
  }
  try {
    const current = await api.send(action, payload);
    events = current.events;
    if (sheet.open) sheet.close();
    panel = null;
    if (action === 'book') {
      step = 4;
      draft = { alias: '' };
      focusId = current.serial;
    } else {
      message = {
        block: t('休息時段已封鎖', 'Break added'),
        cancel: t('已取消預約，時段已釋出', 'Booking cancelled and time released'),
        reschedule: t('已改期，原時段已釋出', 'Booking moved and original time released'),
        unblock: t('已解除休息時段', 'Time released'),
      }[action];
      focusId = action === 'block' ? current.serial : action === 'unblock' ? null : payload.id;
      day = payload.date || day;
    }
  } catch (cause) {
    error = cause.message;
  } finally {
    area.removeAttribute('aria-busy');
    for (const b of document.querySelectorAll('[data-busy]')) {
      b.disabled = false;
      delete b.dataset.busy;
    }
    sending = false;
    render(!error);
    if (error) area.querySelector('.problem')?.focus();
  }
}

let initial = true;
const api = connect('bloom', state => {
  events = state.events;
  if (sending) return;
  if (initial) {
    const hash = location.hash.slice(1);
    if (hash === 'records') view = 'records';
    if (hash.startsWith('desk-') && validDeskDay(hash.slice(5))) {
      view = 'desk';
      day = hash.slice(5);
    }
    if (/^booked-\d+$/.test(hash)) {
      const e = find(Number(hash.slice(7)));
      if (e?.service) {
        step = 4;
        focusId = e.id;
        showLook(services.findIndex(s => s.id === e.service));
      }
    }
    initial = false;
  }
  render();
});
api.ready.catch(() => {
  booking.replaceChildren(heading(t('無法取得預約', 'Bookings unavailable')),
    button('secondary', () => location.reload(), t('重新載入', 'Reload')));
});
