import { connect, lang } from '../client.mjs';
import { partyLimit, phase, roster } from './schedule.mjs';

const en = lang === 'en';
const t = (zh, english) => en ? english : zh;
const get = selector => document.querySelector(selector);
const intro = get('#intro');
const heading = get('h1');
const content = get('#content');
const calendar = get('#calendar');
const feedback = get('#feedback');
const popup = get('#popup');
const course = {
  cup: {
    title: t('手捏日用馬克杯', 'Handbuilt mug'),
    alt: t('米白斑點釉的手捏陶杯', 'A hand-pinched mug in a speckled ivory glaze'),
    detail: t('從一團土捏出杯身，再接上適合自己手指的握把。', 'Pinch the cup from a ball of clay, then shape a handle to fit your hand.')
  },
  vase: {
    title: t('拉坯一輪花器', 'Wheel-thrown vase'),
    alt: t('插著一枝綠葉的赤陶小花瓶', 'A small terracotta vase with a single sprig'),
    detail: t('在拉坯機上練習定中心、拉高與收口，做一只單枝花器。', 'Center the clay on the wheel, pull the walls and collar the neck of a bud vase.')
  },
  dish: {
    title: t('花瓣小皿組', 'Petal dishes'),
    alt: t('青瓷色與奶白色的花瓣小皿', 'Celadon and cream dishes with scalloped rims'),
    detail: t('將陶板壓入淺模，沿著盤緣修出花瓣，完成一對小皿。', 'Press clay slabs into molds, then carve scalloped edges on a pair of small dishes.')
  }
};
const pages = {
  classes: [t('課程報名', 'Classes'), t('陶藝體驗課', 'Pottery workshops'), t('Pottery Workshops', 'Turi Pottery Studio')],
  mine: [t('我的報名', 'My bookings'), t('我的報名', 'My bookings')],
  teacher: [t('老師後台', 'Teacher'), t('課堂名冊', 'Class roster')]
};
const rules = t(
  '依候補順序整組遞補。空位不夠第一組時會保留名額，不拆組、不跳號。開課後停止遞補。',
  'Groups move up in order. Seats are held for the first group until everyone fits. No splitting or skipping. The list closes at class time.'
);
const paths = {
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6.7V12l3.5 2.1',
  pin: 'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  teacher: 'M16.5 7.2a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM3.7 21a8.3 7.3 0 1 1 16.6 0Z',
  arrow: 'M3 12H21m-7-7 7 7-7 7',
  back: 'M21 12H3m7-7-7 7 7 7',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'm5 9 7 7 7-7',
  close: 'M5 5l14 14M19 5 5 19',
  check: 'M4 12l5 5L20 6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6M12 7.2v.6',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(path);
  return svg;
}
function el(tag, style, ...children) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  node.append(...children);
  return node;
}
const span = (style, ...children) => el('span', style, ...children);
function button(style, callback, ...children) {
  const node = el('button', style, ...children);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
}
function iconButton(name, label, callback, disabled = false) {
  const node = button('icon-button', callback, icon(name));
  node.setAttribute('aria-label', label);
  node.title = label;
  node.disabled = disabled;
  return node;
}
function picture(s) {
  const img = el('img');
  img.src = s.kind + '.jpg';
  img.alt = course[s.kind].alt;
  img.width = 1536;
  img.height = 1024;
  return img;
}

const format = (date, options, locale = lang) =>
  new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options }).format(new Date(date + 'T00:00Z'));
const longDate = date => format(date, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' });
const timeSlot = s => s.start + ' – ' + s.end;
const money = amount => 'NT$ ' + amount.toLocaleString('en-US');
const people = n => t(n + ' 人', n === 1 ? '1 person' : n + ' people');
const remaining = n => t('剩 ' + n + ' 席', n === 1 ? '1 seat left' : n + ' seats left');
const closedText = s => phase(s) === 'started' ? t('上課中', 'In progress') : t('已結束', 'Ended');
const title = s => course[s.kind].title;
const mine = () => state.bookings.filter(row => row.mine);
const findSession = id => state.sessions.find(s => s.id === id);
const current = () => findSession(selected);
const byDay = () => state.sessions.filter(s => s.date === current().date);
const nowClass = () => state.sessions.find(s => s.date === state.firstDate && phase(s) === 'open')
  || state.sessions.find(s => phase(s) === 'open') || state.sessions.at(-1);
const locationKey = new URLSearchParams(location.hash.slice(1));
let page = locationKey.get('view');
if (!Object.hasOwn(pages, page)) page = 'classes';
let selected = locationKey.get('class');
let state, dates, modal, sending = false;
let lastAlias = t('小陶', 'Tao');
const drafts = new Map();

get('.brand').href = en ? './?lang=en' : './';
get('#portfolio').replaceChildren(icon('back'), t('作品集', 'Portfolio'));
get('#portfolio').href = en ? '/?lang=en' : '/';
get('#nav').setAttribute('aria-label', t('教室', 'Studio'));
get('meta[name=description]').content = t('土日陶所試用教室，選擇日期、報名陶藝課、查看候補順位與老師名冊。',
  'Try booking a pottery class, following the waitlist and managing the class roster at Turi Pottery.');
content.append(el('p', 'loading', t('正在載入課表…', 'Loading classes…')));

function announce(message) {
  feedback.replaceChildren();
  if (message) feedback.append(icon('check'), span('', message));
}
function navigate(view, sessionId = selected) {
  if (popup.open) popup.close();
  page = view;
  selected = sessionId;
  announce('');
  render();
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function renderIntro() {
  const [, text, kicker] = pages[page];
  document.title = text + t(' · 土日陶所', ' · Turi Pottery');
  heading.textContent = text;
  intro.className = page === 'classes' ? 'hero' : 'page-heading';
  get('.kicker').textContent = kicker || '';
  const note = get('.intro-note');
  if (page === 'classes') {
    const place = en ? span('', span('district', 'Dadaocheng, '), 'Taipei') : span('', '台北・大稻埕');
    note.replaceChildren(icon('pin'), place, span('stem'),
      span('', t('6–8 人小班', '6–8 per class')), span('stem'), span('', t('試用體驗', 'Demo')));
  } else {
    note.textContent = page === 'teacher'
      ? t('試用可提前整組簽到，簽到後無法取消。', 'In this demo, groups can check in early. Check-in is final.')
      : t('這裡會保留本次試用中所有暱稱的報名。', 'All nicknames used in this demo appear here.');
  }
  const count = mine().filter(b => b.status !== 'cancelled' && phase(findSession(b.sessionId)) !== 'ended').length;
  const links = Object.entries(pages).map(([view, [name]]) => {
    const node = button('tab ' + view, () => navigate(view), name);
    node.id = 'tab-' + view;
    if (view === 'teacher') node.prepend(icon('teacher'));
    if (view === 'mine' && count) node.append(span('count', count));
    if (view === page) node.setAttribute('aria-current', 'page');
    return node;
  });
  get('#nav').replaceChildren(...links);
}

function dateButton(date, compact) {
  const weekday = format(date, { weekday: 'short' });
  const day = date.slice(-2);
  const short = compact || day === '01' ? format(date, { month: 'short' }) : weekday;
  const btn = button('date', () => chooseDate(date), span('weekday', short), span('date-number', day));
  if (state.sessions.filter(s => s.date === date).every(s => phase(s) === 'ended')) btn.classList.add('past');
  btn.setAttribute('aria-label', longDate(date));
  btn.setAttribute('aria-pressed', current().date === date);
  btn.title = longDate(date);
  if (!compact) btn.id = 'day-' + date;
  return btn;
}

function chooseDate(date) {
  if (popup.open) popup.close();
  if (date !== current().date) selected = state.sessions.find(s => s.date === date).id;
  announce('');
  render();
  get('#day-' + date).focus({ preventScroll: true });
}
function renderDates() {
  calendar.hidden = page === 'mine';
  if (calendar.hidden) return;
  const { date } = current();
  const position = dates.indexOf(date);
  const start = position - position % 7;
  const month = format(date, { month: 'short' }, 'en');
  const year = date.slice(0, 4);
  const monthBtn = button('month', datePicker,
    span('month-text', span('month-label', en ? year : month.toUpperCase() + ' ' + year),
      span('month-name', en ? format(date, { month: 'long' }) : Number(date.slice(5, 7)) + ' 月')),
    icon('down'));
  monthBtn.id = 'month';
  monthBtn.setAttribute('aria-label', t('選擇日期，', 'Choose a date, ') + longDate(date));
  monthBtn.setAttribute('aria-haspopup', 'dialog');
  const prev = iconButton('prev', t('上一週', 'Previous week'), () => chooseDate(dates[position - 7]), position < 7);
  const next = iconButton('next', t('下一週', 'Next week'), () => chooseDate(dates[position + 7]), position + 7 >= dates.length);
  calendar.replaceChildren(monthBtn, prev, el('div', 'days', ...dates.slice(start, start + 7).map(d => dateButton(d, false))), next);
}
function seatLabel(s, info) {
  if (phase(s) !== 'open') return closedText(s);
  if (info.available) return remaining(info.available);
  if (info.free) return t('候補優先', 'Seats on hold');
  return t('額滿・可候補', 'Full · Waitlist');
}
function classCard(s) {
  const info = roster(state, s);
  const closed = phase(s) !== 'open';
  const wait = !info.available;
  const status = span('seat-tag' + (closed ? ' ended' : wait ? ' full' : ''), seatLabel(s, info));
  const visual = el('div', 'photo', picture(s), status);
  const action = wait ? t('加入候補', 'Join waitlist') : t('立即報名', 'Book now');
  const cta = button('course-action', () => openBooking(s), action, icon('arrow'));
  cta.id = 'book-' + s.kind;
  cta.setAttribute('aria-label', action + ' · ' + title(s));
  cta.setAttribute('aria-haspopup', 'dialog');
  const meta = el('p', 'meta', span('', icon('clock'), timeSlot(s)), span('price', money(s.price) + t(' / 人', ' / person')));
  const card = el('article', 'class-card ' + s.kind, visual, el('h2', '', title(s)), meta);
  if (!closed) card.append(cta);
  else card.append(el('p', 'closed', t('報名已截止', 'Booking closed')));
  return card;
}
function classList() {
  const group = el('section', 'class-list', ...byDay().map(classCard));
  group.setAttribute('aria-label', longDate(current().date));
  const notes = el('details', 'policies',
    el('summary', '', icon('info'), t('報名與候補規則', 'Booking and waitlist policy'), icon('down')),
    el('p', '', t('台北時間。每組 1–4 人，每堂課每個暱稱限報一次。開課前可由老師取消整組報名。試用不會收費。',
      'Taipei time. Book 1–4 places once per nickname and class. Teachers can cancel whole groups before class. No charges in this demo.')),
    el('p', '', rules));
  content.replaceChildren(group, notes);
}

function statusText(s, row) {
  if (row.status === 'cancelled') return t('已取消', 'Cancelled');
  if (row.status === 'checkedIn') return t('已簽到', 'Checked in');
  if (row.status === 'waiting') {
    if (phase(s) !== 'open') return t('未遞補', 'Not admitted');
    const rank = roster(state, s).waiting.findIndex(b => b.id === row.id) + 1;
    return t('候補第 ' + rank + ' 組', 'Waitlist #' + rank);
  }
  if (phase(s) === 'ended') return t('未出席', 'Absent');
  return row.promotedBy ? t('已遞補正取', 'Promoted') : t('報名成功', 'Confirmed');
}
function statusBadge(s, row) {
  return span('badge ' + row.status, statusText(s, row));
}
function queueNote(s) {
  const { free, waiting } = roster(state, s);
  if (!waiting.length || phase(s) !== 'open') return '';
  const missing = waiting[0].seats - free;
  return t('第一組共 ' + people(waiting[0].seats) + '，' + (free ? '已保留 ' + free + ' 席，' : '') + '還差 ' + missing + ' 席。',
    'First group: ' + people(waiting[0].seats) + '. ' + free + ' held, ' + missing + ' more needed.');
}
function bookingInfo(s, row) {
  const box = el('div', 'record-info', el('p', 'who', row.alias + ' · ' + people(row.seats)), statusBadge(s, row));
  if (row.promotedBy && row.status !== 'confirmed') box.append(span('hint', t('曾候補遞補', 'From waitlist')));
  if (row.status === 'waiting' && phase(s) === 'open') box.append(el('p', 'hint', queueNote(s)));
  return box;
}
function myBookings() {
  const cards = mine().reverse().map(row => {
    const s = findSession(row.sessionId);
    const when = el('p', 'when', longDate(s.date) + ' · ' + timeSlot(s));
    const main = el('div', 'record-title', when, el('h2', '', title(s)),
      el('p', 'hint', t('整組學費 ', 'Group fee ') + money(s.price * row.seats)));
    const view = button('text-link', () => navigate('teacher', s.id), t('查看名冊', 'View roster'), icon('arrow'));
    view.id = 'record-' + row.id;
    return el('article', 'record', picture(s), main, bookingInfo(s, row), view);
  });
  const book = button('secondary', () => navigate('classes'), t('回到課程報名', 'Browse classes'), icon('arrow'));
  const policy = el('p', 'hint', t('取消報名請至老師後台。', 'Use the teacher view to cancel. ') + rules);
  content.replaceChildren(...cards, el('div', 'record-foot', policy, book));
}
function sessionTab(s) {
  const info = roster(state, s);
  const label = phase(s) === 'ended' ? closedText(s) : t('候補 ' + info.waiting.length + ' 組', info.waiting.length + ' waiting');
  const btn = button('session-tab', () => {
    selected = s.id;
    announce('');
    render();
    get('#session-' + s.kind).focus({ preventScroll: true });
  }, picture(s), span('session-inner', span('when', s.start), span('course-name', title(s)),
    span('hint', info.taken + ' / ' + s.capacity + ' · ' + label)));
  btn.setAttribute('aria-pressed', s.id === selected);
  btn.id = 'session-' + s.kind;
  return btn;
}
function studentRow(s, row) {
  const status = row.status;
  const label = span('student-name', row.alias);
  if (row.mine) label.append(span('mine-tag', t('我的', 'Mine')));
  const summary = el('div', 'student-data', label, span('group-size', people(row.seats)));
  if (status === 'waiting' || status === 'checkedIn' || row.promotedBy) summary.append(statusBadge(s, row));
  if (status === 'cancelled') {
    summary.append(span('hint', row.cancelledFrom === 'waiting' ? t('退出候補', 'Left waitlist') : t('取消正取', 'Seat released')));
  }
  const actions = el('div', 'row-actions');
  const addAction = (action, text) => {
    const btn = button(action, () => confirmAction(s, row, action), text);
    btn.id = action + '-' + row.id;
    btn.setAttribute('aria-label', text + ' · ' + row.alias + ' · ' + people(row.seats));
    btn.setAttribute('aria-haspopup', 'dialog');
    actions.append(btn);
  };
  if (phase(s) !== 'ended' && status === 'confirmed') addAction('checkIn', t('簽到', 'Check in'));
  if (phase(s) === 'open' && ['confirmed', 'waiting'].includes(status)) addAction('cancel', t('取消', 'Cancel'));
  const item = el('li', 'student', summary);
  if (actions.childElementCount) item.append(actions);
  return item;
}
function teacherView() {
  const s = current();
  const info = roster(state, s);
  function list(name, rows, note, empty) {
    const section = el('section', 'roster', el('h3', '', name, span('section-note', note)));
    if (rows.length) section.append(el('ul', '', ...rows.map(row => studentRow(s, row))));
    else section.append(el('p', 'empty', empty));
    return section;
  }
  const active = list(t('正取名冊', 'Class list'), info.active,
    t('已簽到 ', 'Checked in ') + info.arrived + ' / ' + info.taken, t('尚無報名。', 'No bookings yet.'));
  const wait = list(t('候補順序', 'Waitlist'), info.waiting, t(info.waiting.length + ' 組', 'Groups: ' + info.waiting.length),
    t('目前沒有候補組別。', 'No groups waiting.'));
  if (queueNote(s)) wait.append(el('p', 'highlight', queueNote(s)));
  wait.append(el('p', 'hint', rules));
  const introLine = el('div', 'roster-title', el('h2', '', title(s)), span('hint', longDate(s.date) + ' · ' + timeSlot(s)),
    span('roster-seats', t('已報名 ', 'Booked ') + info.taken + ' / ' + s.capacity + ' · ' + seatLabel(s, info)));
  const tabs = el('div', 'session-tabs', ...byDay().map(sessionTab));
  content.replaceChildren(tabs, introLine, el('div', 'rosters', active, wait));
  if (info.cancelled.length) content.append(list(t('取消紀錄', 'Cancellations'), info.cancelled, '', ''));
}
function render() {
  const focusId = document.activeElement.id;
  dates = [...new Set(state.sessions.map(s => s.date))];
  if (!current()) selected = nowClass().id;
  history.replaceState(null, '', '#view=' + page + '&class=' + selected);
  renderIntro();
  renderDates();
  if (page === 'classes') classList();
  if (page === 'mine') myBookings();
  if (page === 'teacher') teacherView();
  if (focusId && !popup.open) document.getElementById(focusId)?.focus({ preventScroll: true });
}
function openModal(type, label, ...children) {
  const close = iconButton('close', t('關閉', 'Close'), () => popup.close());
  close.classList.add('close');
  const h2 = el('h2', '', label);
  h2.id = 'dialogTitle';
  h2.tabIndex = -1;
  popup.className = type;
  popup.replaceChildren(h2, close, ...children);
  if (!popup.open) popup.showModal();
  popup.scrollTop = 0;
  h2.focus({ preventScroll: true });
}
function datePicker() {
  modal = { type: 'date', opener: 'month' };
  openModal('picker', t('選擇上課日期', 'Choose a date'),
    el('div', 'picker-days', ...dates.map(d => dateButton(d, true))),
    el('p', 'hint', longDate(current().date) + t(' · 台北時間', ' · Taipei')));
}
function problem(message) {
  const box = get('#dialogError');
  if (!box) return;
  box.textContent = message;
  if (message) box.scrollIntoView({ block: 'nearest' });
}
function errorBox() {
  const box = el('p', 'error');
  box.id = 'dialogError';
  box.setAttribute('role', 'alert');
  return box;
}
function summary(s) {
  return el('div', 'summary', picture(s), el('div', '', el('h3', '', title(s)),
    el('p', '', longDate(s.date)), el('p', '', timeSlot(s) + t(' · 台北時間', ' · Taipei'))));
}

function openBooking(s) {
  selected = s.id;
  history.replaceState(null, '', '#view=classes&class=' + selected);
  const draft = drafts.get(s.id) || { alias: lastAlias, seats: 1 };
  drafts.set(s.id, draft);
  modal = { type: 'booking', sessionId: s.id, opener: 'book-' + s.kind };
  const input = el('input');
  input.id = 'alias';
  input.value = draft.alias;
  input.autocomplete = 'off';
  input.maxLength = 16;
  input.setAttribute('aria-describedby', 'alias-hint');
  input.addEventListener('input', () => {
    draft.alias = input.value;
    problem('');
  });
  const hint = el('small', 'hint', t('僅用虛構暱稱，請勿填入個資。', 'Use a fictional name only.'));
  hint.id = 'alias-hint';
  const alias = el('label', 'alias-field', t('報名暱稱', 'Nickname'), input, hint);
  const number = el('output');
  const adjust = delta => {
    draft.seats = Math.min(partyLimit, Math.max(1, draft.seats + delta));
    problem('');
    modal.update();
  };
  const minus = iconButton('minus', t('減少人數', 'Remove person'), () => adjust(-1));
  const plus = iconButton('plus', t('增加人數', 'Add person'), () => adjust(1));
  const party = el('div', 'party', el('div', '', t('報名人數', 'Group size'),
    el('small', 'hint', t('每組最多 4 人', 'Up to 4 people'))), el('div', 'stepper', minus, number, plus));
  const seats = el('p', 'availability');
  seats.setAttribute('aria-live', 'polite');
  const total = el('strong');
  const cost = el('div', 'total', span('', money(s.price) + t(' / 人', ' / person')), total);
  const submit = el('button', 'primary');
  submit.type = 'submit';
  const rulesLine = el('p', 'hint');
  const demo = el('p', 'demo', t('試用報名，不會收取費用。', 'Demo only. No payment will be taken.'));
  const form = el('form', '', alias, party, seats, rulesLine, cost, errorBox(), submit, demo);
  const update = () => {
    const session = findSession(s.id);
    const closed = !session || phase(session) !== 'open';
    const info = roster(state, s);
    const wait = draft.seats > info.available;
    const rank = info.waiting.length + 1;
    number.textContent = people(draft.seats);
    minus.disabled = draft.seats === 1 || sending;
    plus.disabled = draft.seats === partyLimit || sending;
    input.readOnly = sending;
    total.textContent = t('合計 ', 'Total ') + money(draft.seats * s.price);
    submit.disabled = closed || sending;
    submit.textContent = sending ? t('處理中…', 'Saving…') : closed ? t('報名已截止', 'Booking closed')
      : wait ? t('確認加入候補', 'Confirm waitlist') : t('確認報名', 'Confirm booking');
    seats.classList.toggle('hold', wait);
    const left = seatLabel(s, info);
    if (closed) {
      seats.textContent = t('這堂課已停止報名，請選擇其他日期。', 'This class is closed. Choose a different date.');
    } else if (wait) {
      seats.textContent = left + t('，整組將排在候補第 ' + rank + ' 組。', '. Your group will be #' + rank + ' on the waitlist.');
    } else {
      seats.textContent = left + t('，可直接報名。', '. Your whole group fits.');
    }
    rulesLine.textContent = wait && !closed ? rules : '';
    modal.action = wait ? 'waitlist' : 'register';
  };
  modal.update = update;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || submit.disabled) return;
    if (!input.value.trim()) {
      problem(t('請填入報名暱稱。', 'Enter a nickname.'));
      input.focus();
      return;
    }
    const action = modal.action;
    const payload = { sessionId: s.id, seats: draft.seats, alias: draft.alias };
    await transact(action, payload, result => {
      const row = result.bookings.at(-1);
      lastAlias = row.alias;
      drafts.delete(s.id);
      modal = { type: 'receipt', bookingId: row.id, opener: 'book-' + s.kind, sessionId: s.id };
      receipt();
    });
  });
  openModal('booking', t('預約課程', 'Book a class'), summary(s), el('p', 'detail', course[s.kind].detail), form);
  update();
}
function receipt() {
  const s = findSession(modal.sessionId);
  const row = state.bookings.find(b => b.id === modal.bookingId && b.sessionId === modal.sessionId);
  if (!s || !row) return popup.close();
  const text = row.status === 'waiting' && phase(s) === 'open' ? t('已加入候補', 'Added to waitlist') : statusText(s, row);
  const hint = row.status === 'waiting' && phase(s) === 'open' ? rules :
    t('報名與出席狀態會保留在「我的報名」。', 'See your booking and attendance status in My bookings.');
  openModal('receipt', text, summary(s), bookingInfo(s, row), el('p', 'hint', hint),
    button('primary', () => navigate('mine'), t('查看我的報名', 'View my bookings'), icon('arrow')),
    button('text-link', () => navigate('teacher', s.id), t('前往老師後台', 'Go to teacher view'), icon('arrow')));
}

function confirmAction(s, row, action) {
  const check = action === 'checkIn';
  const text = check ? t('確認簽到', 'Confirm check-in') : t('確認取消', 'Confirm cancellation');
  const question = check ? t('整組簽到後，將無法重複簽到或取消。', 'Check-in is final for the entire group.')
    : row.status === 'waiting' ? t('整組將退出候補，後面的組別會依序往前。', 'Your group will leave the queue. The next groups move up.')
      : t('將釋出 ' + row.seats + ' 席。', 'This will release ' + row.seats + (row.seats === 1 ? ' seat. ' : ' seats. ')) + rules;
  const send = button('primary', async () => {
    await transact(action, { sessionId: s.id, bookingId: row.id }, result => {
      const names = result.bookings.filter(b => b.promotedBy === row.id).map(b => b.alias + ' (' + people(b.seats) + ')');
      const changes = names.length ? t('已遞補 ', 'Promoted ') + names.join(t('、', ', ')) : check ? '' : queueNote(s);
      popup.close();
      const done = check ? t('已簽到', 'checked in') : t('已取消', 'cancelled');
      announce(row.alias + ' · ' + people(row.seats) + ' ' + done + (changes ? ' · ' + changes : ''));
      feedback.scrollIntoView({ block: 'nearest' });
    });
  }, text);
  const before = JSON.stringify(roster(state, s));
  modal = { type: 'action', opener: action + '-' + row.id, update() {
    const stale = before !== JSON.stringify(roster(state, s)) || phase(s) === 'ended' || (!check && phase(s) !== 'open');
    send.disabled = sending || stale;
    send.textContent = sending ? t('處理中…', 'Saving…') : text;
    if (!sending && stale) problem(t('名冊或上課狀態已變動，請關閉後重新選擇。', 'The roster or time has changed. Close and review this class.'));
  } };
  openModal('confirmation', text, summary(s), bookingInfo(s, row), el('p', 'detail', question),
    errorBox(), send, button('text-link', () => popup.close(), t('返回名冊', 'Back to roster')));
}

async function transact(action, payload, success) {
  if (sending) return;
  problem('');
  sending = true;
  const close = get('#popup .close');
  close.disabled = true;
  popup.querySelectorAll('button').forEach(b => b.disabled = true);
  modal.update();
  try {
    const result = await api.send(action, payload);
    success(result);
  } catch (err) {
    problem(err.message);
    popup.querySelectorAll('button').forEach(b => b.disabled = false);
  } finally {
    sending = false;
    if (popup.open) modal.update?.();
  }
}

popup.addEventListener('cancel', event => {
  if (sending) event.preventDefault();
});
popup.addEventListener('close', () => {
  if (popup.open) return;
  const target = document.getElementById(modal?.opener) || get('#tab-' + page);
  if (document.activeElement === document.body) target.focus({ preventScroll: true });
  modal = null;
});

function receive(next) {
  const previous = state;
  state = next;
  if (previous && !sending) announce('');
  render();
  if (sending || !popup.open) return;
  if (modal.type === 'receipt') receipt();
  if (modal.type === 'date') datePicker();
  if (modal.update) {
    const prior = modal.action;
    modal.update();
    if (prior && prior !== modal.action) {
      problem(t('名額有變動，請重新確認報名方式。', 'Availability changed. Review the booking type.'));
    }
  }
}

const api = connect('kiln', receive);
api.ready.catch(error => {
  content.replaceChildren(el('p', 'error', error.message));
});
