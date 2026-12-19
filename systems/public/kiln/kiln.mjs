import { connect, lang } from '../client.mjs';
import { balance, partyLimit, phase, roster, studentKey, totals } from './schedule.mjs';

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
const demo = { role: 'demo', id: 'demo' };
let actor = demo;
const isGuest = () => actor.role === 'guest';
const canSettle = () => ['owner', 'demo'].includes(actor.role);
let panel = locationKey.get('panel') || 'roster';
let periodId = 0, studentFilter = '', selectedStudent = null;
const domKey = s => s.id === s.date + '-' + s.kind ? s.kind : s.id;
const linkState = () => history.replaceState(null, '', '#view=' + page + '&class=' + selected +
  (page === 'teacher' && panel !== 'roster' ? '&panel=' + panel : ''));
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
  panel = 'roster';
  selected = sessionId;
  announce('');
  render();
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function renderIntro() {
  const [, titleText, kicker] = pages[page];
  const text = page === 'teacher' && panel === 'students' ? t('學員紀錄', 'Student history')
    : page === 'teacher' && panel === 'finance' ? t('收退費結算', 'Settlement') : titleText;
  document.title = text + t(' · 土日陶所', ' · Turi Pottery');
  heading.textContent = text;
  intro.className = page === 'classes' ? 'hero' : 'page-heading';
  get('.kicker').textContent = kicker || '';
  const note = get('.intro-note');
  if (page === 'classes') {
    const place = en ? span('', span('district', 'Dadaocheng, '), 'Taipei') : span('', '台北・大稻埕');
    note.replaceChildren(icon('pin'), place, span('stem'),
      span('', state.sessions.some(s => s.capacity < 6 || s.capacity > 8) ? t('小班教學', 'Small groups') : t('6–8 人小班', '6–8 per class')), span('stem'), span('', t('試用體驗', 'Demo')));
  } else {
    note.textContent = page === 'teacher'
      ? panel === 'students' ? t('依暱稱查詢報名、出席和收退費紀錄。', 'Look up bookings, attendance and balances by nickname.')
        : panel === 'finance' ? t('核對本期收支或切換已結算期間。', 'Review open entries or select a closed period.')
        : t('試用可提前整組簽到，簽到後無法取消。', 'In this demo, groups can check in early. Check-in is final.')
      : actor.role === 'demo' ? t('這裡會保留本次試用中所有暱稱的報名。', 'All nicknames used in this demo appear here.')
      : t('顯示此帳號的報名與候補紀錄。', 'Bookings and waitlist entries for this account.');
  }
  const count = mine().filter(b => b.status !== 'cancelled' && phase(findSession(b.sessionId)) !== 'ended').length;
  const links = Object.entries(pages).filter(([view]) => !isGuest() || view !== 'teacher').map(([view, [name]]) => {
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
  calendar.hidden = page === 'mine' || (page === 'teacher' && panel !== 'roster');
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
  const next = iconButton('next', t('下一週', 'Next week'), () => chooseDate(dates[Math.min(position + 7, dates.length - 1)]), start + 7 >= dates.length);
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
  const booked = isGuest() && mine().some(b => b.sessionId === s.id && b.status !== 'cancelled');
  const action = booked ? t('查看我的報名', 'View my bookings') : wait ? t('加入候補', 'Join waitlist') : t('立即報名', 'Book now');
  const cta = button('course-action', () => booked ? navigate('mine', s.id) : openBooking(s), action, icon('arrow'));
  cta.id = 'book-' + domKey(s);
  cta.setAttribute('aria-label', action + ' · ' + title(s));
  if (!booked) cta.setAttribute('aria-haspopup', 'dialog');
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
    const rank = row.rank ?? (roster(state, s).waiting.findIndex(b => b.id === row.id) + 1);
    return t('候補第 ' + rank + ' 組', 'Waitlist #' + rank);
  }
  if (phase(s) === 'ended') return t('未出席', 'Absent');
  return (row.promotedBy || row.promoted) ? t('已遞補正取', 'Promoted') : t('報名成功', 'Confirmed');
}
function statusBadge(s, row) {
  return span('badge ' + row.status, statusText(s, row));
}
function queueNote(s) {
  if (isGuest()) return t('開課前可在此查看最新順位。', 'Check here for your current position before class.');
  const { free, waiting } = roster(state, s);
  if (!waiting.length || phase(s) !== 'open') return '';
  const missing = waiting[0].seats - free;
  return t('第一組共 ' + people(waiting[0].seats) + '，' + (free ? '已保留 ' + free + ' 席，' : '') + '還差 ' + missing + ' 席。',
    'First group: ' + people(waiting[0].seats) + '. ' + free + ' held, ' + missing + ' more needed.');
}
function bookingInfo(s, row) {
  const box = el('div', 'record-info', el('p', 'who', row.alias + ' · ' + people(row.seats)), statusBadge(s, row));
  if (row.studentId && !isGuest()) box.append(span('hint', t('學員 #', 'Student #') + row.studentId + t(' · 報名 #', ' · Booking #') + row.id));
  if ((row.promotedBy || row.promoted) && row.status !== 'confirmed') box.append(span('hint', t('曾候補遞補', 'From waitlist')));
  if (row.status === 'waiting' && phase(s) === 'open') box.append(el('p', 'hint', queueNote(s)));
  return box;
}
function myBookings() {
  const cards = mine().reverse().map(row => {
    const s = findSession(row.sessionId);
    const when = el('p', 'when', longDate(s.date) + ' · ' + timeSlot(s));
    const main = el('div', 'record-title', when, el('h2', '', title(s)),
      el('p', 'hint', t('整組學費 ', 'Group fee ') + money(s.price * row.seats)));
    if (isGuest()) return el('article', 'record', picture(s), main, bookingInfo(s, row));
    const view = button('text-link', () => navigate('teacher', s.id), t('查看名冊', 'View roster'), icon('arrow'));
    view.id = 'record-' + row.id;
    return el('article', 'record', picture(s), main, bookingInfo(s, row), view);
  });
  const book = button('secondary', () => navigate('classes'), t('回到課程報名', 'Browse classes'), icon('arrow'));
  if (!cards.length) cards.push(el('p', 'empty', t('尚無報名，選一堂課開始吧。', 'No bookings yet. Choose a class to begin.')));
  const policy = el('p', 'hint', (isGuest() ? t('如需取消，請聯絡老師。', 'Ask your teacher to cancel. ') :
    t('取消報名請至老師後台。', 'Use the teacher view to cancel. ')) + rules);
  content.replaceChildren(...cards, el('div', 'record-foot', policy, book));
}
function sessionTab(s) {
  const info = roster(state, s);
  const label = phase(s) === 'ended' ? closedText(s) : t('候補 ' + info.waiting.length + ' 組', info.waiting.length + ' waiting');
  const btn = button('session-tab', () => {
    selected = s.id;
    announce('');
    render();
    get('#session-' + domKey(s)).focus({ preventScroll: true });
  }, picture(s), span('session-inner', span('when', s.start), span('course-name', title(s)),
    span('hint', info.taken + ' / ' + s.capacity + ' · ' + label)));
  btn.setAttribute('aria-pressed', s.id === selected);
  btn.id = 'session-' + domKey(s);
  return btn;
}
function studentRow(s, row) {
  const status = row.status;
  const label = span('student-name', row.alias);
  if (row.mine) label.append(span('mine-tag', t('我的', 'Mine')));
  const profile = button('student-profile', () => showStudent(row), label);
  profile.id = 'student-' + row.id;
  profile.title = t('查看歷次報名', 'Booking history');
  profile.setAttribute('aria-label', row.alias + ' · ' + profile.title + ' #' + row.id);
  const summary = el('div', 'student-data', profile, span('group-size', people(row.seats)));
  if (row.studentId) summary.append(span('hint', '#' + row.studentId));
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
  if (status !== 'waiting' && row.cancelledFrom !== 'waiting') {
    const paid = balance(state, row);
    const due = status === 'cancelled' ? paid : s.price * row.seats - paid;
    const refund = status === 'cancelled';
    const label = refund ? t('退費', 'Refund') : t('收款', 'Collect');
    if (due) {
      const btn = button('fee-action', () => paymentDialog(row), label, span('', money(due)));
      btn.id = 'payment-' + row.id;
      btn.setAttribute('aria-label', label + ' · ' + row.alias + ' · ' + money(due));
      actions.append(btn);
    } else if (!refund || row.cancelledFrom === 'confirmed') {
      actions.append(span('hint', refund ? t('無待退', 'No refund due') : t('已收清', 'Paid')));
    }
  }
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
  if (!Object.hasOwn(pages, page) || (isGuest() && page === 'teacher')) page = 'classes';
  if (!['students', 'roster', 'finance'].includes(panel) || (panel === 'finance' && !canSettle())) panel = 'roster';
  linkState();
  renderIntro();
  renderDates();
  if (page === 'classes') classList();
  if (page === 'mine') myBookings();
  renderBackstage();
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
  linkState();
  const draft = drafts.get(s.id) || { alias: lastAlias, seats: 1 };
  drafts.set(s.id, draft);
  modal = { type: 'booking', sessionId: s.id, opener: 'book-' + domKey(s) };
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
  const maximum = el('small', 'hint');
  const party = el('div', 'party', el('div', '', t('報名人數', 'Group size'), maximum),
    el('div', 'stepper', minus, number, plus));
  const seats = el('p', 'availability');
  seats.setAttribute('aria-live', 'polite');
  const total = el('strong');
  const unit = span('');
  const cost = el('div', 'total', unit, total);
  const submit = el('button', 'primary');
  submit.type = 'submit';
  const rulesLine = el('p', 'hint');
  const demo = el('p', 'demo', t('試用報名，不會收取費用。', 'Demo only. No payment will be taken.'));
  const form = el('form', '', alias, party, seats, rulesLine, cost, errorBox(), submit, demo);
  const update = () => {
    // A guest's capacity snapshot belongs to the latest projection, not the opening render.
    const session = findSession(modal.sessionId);
    const booked = isGuest() && mine().some(b => b.sessionId === modal.sessionId && b.status !== 'cancelled');
    number.textContent = people(draft.seats);
    input.readOnly = sending;
    if (!session || phase(session) !== 'open' || booked) {
      submit.disabled = minus.disabled = plus.disabled = true;
      modal.action = null;
      cost.hidden = true;
      rulesLine.textContent = maximum.textContent = '';
      submit.textContent = booked ? t('已報名', 'Already booked') : t('報名已截止', 'Booking closed');
      seats.textContent = booked ? t('此帳號已有報名，請查看我的報名。', 'See My bookings for this class.')
        : t('這堂課已停止報名，請選擇其他日期。', 'This class is closed. Choose a different date.');
      return;
    }
    cost.hidden = false;
    const info = roster(state, session);
    const wait = draft.seats > info.available;
    const rank = info.queueCount + 1;
    const limit = Math.min(partyLimit, session.capacity);
    maximum.textContent = t('每組最多 ' + limit + ' 人', 'Up to ' + limit + ' per group');
    minus.disabled = draft.seats === 1 || sending;
    plus.disabled = draft.seats >= limit || sending;
    unit.textContent = money(session.price) + t(' / 人', ' / person');
    total.textContent = t('合計 ', 'Total ') + money(draft.seats * session.price);
    submit.disabled = draft.seats > limit || sending;
    submit.textContent = sending ? t('處理中…', 'Saving…')
      : wait ? t('確認加入候補', 'Confirm waitlist') : t('確認報名', 'Confirm booking');
    seats.classList.toggle('hold', wait);
    const left = seatLabel(session, info);
    if (draft.seats > limit) {
      seats.textContent = t('人數超過本場上限，請減少人數。', 'Reduce your group to fit this class.');
    } else if (wait) {
      seats.textContent = left + t('，整組將排在候補第 ' + rank + ' 組。', '. Your group will be #' + rank + ' on the waitlist.');
    } else {
      seats.textContent = left + t('，可直接報名。', '. Your whole group fits.');
    }
    rulesLine.textContent = wait ? rules : '';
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
      modal = { type: 'receipt', bookingId: row.id, opener: 'book-' + domKey(s), sessionId: s.id };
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
    isGuest() ? '' : button('text-link', () => navigate('teacher', s.id), t('前往老師後台', 'Go to teacher view'), icon('arrow')));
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
      const paid = balance(state, row);
      const pending = !check && paid ? t(' · 待退費 ', ' · Refund due ') + money(paid) : '';
      announce(row.alias + ' · ' + people(row.seats) + ' ' + done + (changes ? ' · ' + changes : '') + pending);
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

function receive(next, who = demo) {
  const previous = state;
  const changed = who?.id !== actor.id || who?.role !== actor.role;
  if (changed) {
    popup.close();
    drafts.clear();
    lastAlias = t('小陶', 'Tao');
    studentFilter = '';
    selectedStudent = null;
    periodId = 0;
    if (previous) { page = null; panel = 'roster'; selected = null; }
  }
  actor = who;
  if (!['demo','owner','staff','guest'].includes(actor?.role) || !Array.isArray(next?.sessions)) {
    popup.close();
    get('#nav').replaceChildren();
    get('#backstage')?.remove();
    calendar.replaceChildren();
    announce('');
    content.replaceChildren(el('p', 'error', t('請重新登入。', 'Please sign in again.')));
    return;
  }
  if (!page) page = ['staff', 'owner'].includes(actor.role) ? 'teacher' : 'classes';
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
      problem(modal.action ? t('名額有變動，請重新確認報名方式。', 'Availability changed. Review the booking type.') : '');
    }
  }
}

const api = connect('kiln', receive);
api.ready.catch(error => {
  content.replaceChildren(el('p', 'error', error.message));
});
function panelButton(name, text) {
  const btn = button('panel-link', () => {
    panel = name;
    announce('');
    render();
    get('#panel-' + name).focus({ preventScroll: true });
  }, text);
  btn.setAttribute('aria-pressed', panel === name);
  btn.id = 'panel-' + name;
  return btn;
}

function renderBackstage() {
  get('#backstage')?.remove();
  if (page !== 'teacher' || isGuest()) return;
  const toolbar = el('div', 'backstage',
    panelButton('roster', t('課堂名冊', 'Roster')),
    panelButton('students', t('學員紀錄', 'Students')));
  toolbar.id = 'backstage';
  if (canSettle()) toolbar.append(panelButton('finance', t('當期結算', 'Settlement')));
  const create = button('add-class', createDialog, icon('plus'), t('新增場次', 'New class'));
  create.id = 'create-session';
  toolbar.append(create);
  calendar.before(toolbar);
  if (panel === 'roster') teacherView();
  if (panel === 'students') studentsView();
  if (panel === 'finance') financeView();
}

function field(label, name, type, value, options = {}) {
  const input = el('input');
  Object.assign(input, { id: name, name, type, value, required: true, ...options });
  return el('label', 'team-field', label, input);
}
function choice(label, name, values, chosen) {
  const select = el('select');
  select.id = name;
  select.name = name;
  for (const [value, text] of values) select.add(new Option(text, value, false, value === chosen));
  return el('label', 'team-field', label, select);
}
const demoMoney = t('僅登記試用明細，不會實際轉帳。', 'Local demo record only. No money is transferred.');
function editDialog({ opener, label, body, submitText, warning, stale, save }) {
  const submit = el('button', 'primary', submitText);
  submit.type = 'submit';
  const form = el('form', 'team-form', ...body, el('p', 'hint', warning), errorBox(), submit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!sending && !submit.disabled) save(Object.fromEntries(new FormData(form)));
  });
  modal = { type: 'team', opener, update() {
    const changed = stale?.();
    submit.disabled = sending || changed;
    submit.textContent = sending ? t('處理中…', 'Saving…') : submitText;
    if (!sending && changed) problem(t('資料已更新，請關閉後重新核對。', 'Data changed. Close and review the latest details.'));
  } };
  openModal('team-dialog', label, form);
}

function createDialog() {
  const s = current();
  const date = phase(s) === 'open' ? s.date : nowClass().date;
  const last = state.sessions.filter(item => item.date === date).at(-1);
  const start = last && last.end <= '21:00' ? last.end : '08:00';
  const end = String(Number(start.slice(0, 2)) + 2).padStart(2, '0') + start.slice(2);
  const fields = el('div', 'field-grid',
    choice(t('課程', 'Workshop'), 'kind', Object.entries(course).map(([key, value]) => [key, value.title]), s.kind),
    field(t('上課日期', 'Date'), 'date', 'date', date),
    field(t('開始時間', 'Start'), 'start', 'time', start),
    field(t('結束時間', 'End'), 'end', 'time', end),
    field(t('名額（人）', 'Seats'), 'capacity', 'number', s.capacity, { min: 1, max: 12 }),
    field(t('每人學費（元）', 'Fee per person (NT$)'), 'price', 'number', s.price, { min: 1, max: 50000 }));
  fields.addEventListener('change', event => {
    if (event.target.id === 'kind') {
      const sample = state.sessions.find(item => item.kind === event.target.value && item.id === item.date + '-' + item.kind);
      if (sample) {
        get('#price').value = sample.price;
        get('#capacity').value = sample.capacity;
      }
    }
  });
  editDialog({
    opener: 'create-session', label: t('新增場次', 'New class'), body: [fields],
    submitText: t('建立場次', 'Create class'),
    warning: t('台北時間。每堂 30 分鐘至 4 小時，教室同時只開一堂課。', 'Taipei time. One class at a time, 30 minutes to 4 hours.'),
    save(data) {
      const payload = { ...data, capacity: Number(data.capacity), price: Number(data.price) };
      transact('createSession', payload, result => {
        const added = result.sessions.find(item => item.date === data.date && item.start === data.start);
        navigate('teacher', added.id);
        announce(t('已建立場次 ', 'Class added · ') + title(added) + ' · ' + longDate(added.date) + ' · ' + timeSlot(added));
      });
    }
  });
}

function paymentDialog(row) {
  const s = findSession(row.sessionId);
  const paid = balance(state, row);
  const refund = row.status === 'cancelled';
  const limit = refund ? paid : s.price * row.seats - paid;
  const label = refund ? t('登記退費', 'Record refund') : t('登記收款', 'Record payment');
  const note = (refund ? t('可退 ', 'Refundable ') : t('未收 ', 'Outstanding ')) + money(limit);
  const input = el('div', 'field-grid',
    field(t('金額（元）', 'Amount (NT$)'), 'amount', 'number', limit, { min: 1, max: limit }),
    choice(t('方式', 'Method'), 'method', [['cash', t('現金', 'Cash')], ['transfer', t('轉帳', 'Transfer')]], 'cash'));
  editDialog({
    opener: 'payment-' + row.id, label,
    body: [summary(s), bookingInfo(s, row), el('p', 'highlight', note), input],
    submitText: refund ? t('確認退費', 'Confirm refund') : t('確認收款', 'Confirm payment'),
    warning: demoMoney,
    stale() {
      const live = state.bookings.find(item => item.id === row.id);
      return !live || live.status !== row.status || live.sessionId !== s.id || balance(state, live) !== paid;
    },
    save({ amount, method }) {
      transact(refund ? 'refund' : 'collect', { sessionId: s.id, bookingId: row.id, amount: Number(amount), method }, () => {
        popup.close();
        announce(row.alias + ' · ' + (refund ? t('已登記退費 ', 'Refund recorded ') : t('已登記收款 ', 'Payment recorded ')) + money(Number(amount)));
        feedback.scrollIntoView({ block: 'nearest' });
      });
    }
  });
}

function showStudent(row) {
  selectedStudent = studentKey(row);
  studentFilter = '';
  panel = 'students';
  announce('');
  render();
  get('#student-heading').focus();
}

function studentsView() {
  const focus = get('#student-query') === document.activeElement;
  const at = get('#student-query')?.selectionStart;
  const students = new Map();
  for (const row of state.bookings) {
    const key = studentKey(row);
    if (!students.has(key)) students.set(key, []);
    students.get(key).push(row);
  }
  const search = field(t('搜尋學員暱稱', 'Find a nickname'), 'student-query', 'search', studentFilter, { required: false, maxLength: 16 });
  const container = el('div', 'student-directory');
  const detail = el('div', 'student-history');
  const draw = () => {
    const term = studentFilter.normalize('NFKC').toLowerCase().trim();
    const list = [...students].reverse().filter(([, rows]) => rows.some(b => b.alias.toLowerCase().includes(term)));
    if (!list.some(([key]) => key === selectedStudent)) selectedStudent = list[0]?.[0] ?? null;
    container.replaceChildren();
    detail.replaceChildren();
    for (const [key, rows] of list) {
      const latest = rows.at(-1);
      const select = button('person', () => {
        selectedStudent = key;
        draw();
        get('#student-heading').focus();
        get('#student-heading').scrollIntoView({ block: 'nearest' });
      }, span('', latest.alias + (latest.studentId ? ' #' + latest.studentId : '')),
        span('hint', t(rows.length + ' 筆', String(rows.length))));
      select.setAttribute('aria-pressed', key === selectedStudent);
      container.append(select);
    }
    const history = students.get(selectedStudent);
    if (!history) {
      detail.append(el('p', 'empty', t('找不到相符的學員。', 'No matching students.')));
      return;
    }
    const latest = history.at(-1);
    const h = el('h2', '', latest.alias, span('hint', t('歷次報名 ', 'Bookings ') + history.length +
      t(' · 已簽到 ', ' · Checked in ') + history.filter(b => b.status === 'checkedIn').length));
    h.id = 'student-heading';
    h.tabIndex = -1;
    detail.append(h);
    const order = row => {
      const s = findSession(row.sessionId);
      return s.date + s.start;
    };
    for (const row of history.toSorted((a, b) => order(b).localeCompare(order(a)))) {
      const s = findSession(row.sessionId);
      const paid = balance(state, row);
      const line = el('article', 'history-line',
        el('div', '', el('p', 'when', longDate(s.date) + ' · ' + s.start),
          el('h3', '', title(s)), el('p', 'hint', row.alias + ' · ' + people(row.seats) + ' · #' + row.id)),
        el('div', '', statusBadge(s, row),
          el('p', 'hint', (row.status === 'cancelled' ? t('待退 ', 'Refund due ') : t('實收 ', 'Paid ')) + money(paid))),
        button('text-link', () => navigate('teacher', s.id), t('查看名冊', 'View roster'), icon('arrow')));
      detail.append(line);
    }
  };
  search.addEventListener('input', event => { studentFilter = event.target.value; draw(); });
  content.replaceChildren(el('div', 'student-book', el('div', 'student-index', search, container), detail));
  draw();
  if (focus) {
    get('#student-query').focus({ preventScroll: true });
    get('#student-query').setSelectionRange(at, at);
  }
}
const stamp = date => new Intl.DateTimeFormat(lang, {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date(date));

function ledgerTotals(data) {
  return el('div', 'figures',
    ...[[t('收款', 'Payments'), data.collected], [t('退費', 'Refunds'), data.refunded],
      [t('淨收款', 'Net receipts'), data.net]].map(([label, amount]) =>
      el('div', '', span('hint', label), el('strong', '', money(amount)))));
}
function reviewPeriod(entries) {
  const through = entries.at(-1).id;
  const last = state.settlements?.length ?? 0;
  editDialog({
    opener: 'settle', label: t('核對當期明細', 'Review this period'),
    body: [el('p', 'when', '#' + entries[0].id + ' – #' + through + t(' · 共 ' + entries.length + ' 筆', ' · ' + entries.length + ' entries')),
      ledgerTotals(totals(entries))],
    submitText: t('確認結算', 'Confirm settlement'),
    warning: t('結算後封存本期明細。後續收款與退費會列入下一期。', 'Close this period permanently. New payments and refunds will go into the next one.'),
    stale: () => through !== state.transactions?.length || (state.settlements?.length ?? 0) !== last,
    save: () => transact('settle', { through }, result => {
      popup.close();
      periodId = result.settlements.at(-1).id;
      render();
      announce(t('已完成第 ' + periodId + ' 期結算。', 'Period ' + periodId + ' closed.'));
    })
  });
}
function financeView() {
  const periods = state.settlements ?? [];
  const period = periods.find(item => item.id === periodId);
  const from = period?.from ?? (periods.at(-1)?.through ?? 0) + 1;
  const entries = (state.transactions ?? []).slice(from - 1, period?.through);
  const selector = choice(t('結算期間', 'Period'), 'period',
    [['0', t('當期 · 未結算', 'Current · Open')], ...periods.toReversed().map(item =>
      [String(item.id), t('第 ' + item.id + ' 期 · ', 'Period ' + item.id + ' · ') + stamp(item.at)])], String(period?.id ?? 0));
  selector.addEventListener('change', event => { periodId = Number(event.target.value); announce(''); render(); });
  const settle = button('add-class', () => reviewPeriod(entries), t('結算本期', 'Close period'));
  settle.id = 'settle';
  settle.disabled = !entries.length;
  const heading = el('div', 'period-switch', selector,
    period ? span('badge', t('已結算', 'Closed')) : settle);
  const register = el('section', 'ledger',
    el('h3', '', t('收款與退費明細', 'Payments and refunds'), span('hint', t(entries.length + ' 筆 · 台北時間', entries.length + ' entries · Taipei'))));
  for (const entry of entries.toReversed()) {
    const row = state.bookings.find(b => b.id === entry.bookingId);
    const s = findSession(row.sessionId);
    const refund = entry.type === 'refund';
    register.append(el('article', 'ledger-row',
      el('div', '', el('p', 'when', '#' + entry.id + ' · ' + stamp(entry.at)), el('strong', '', row.alias + ' · ' + people(row.seats))),
      el('div', '', title(s), el('p', 'hint', s.date + ' · ' + s.start + ' · #' + row.id)),
      el('div', refund ? 'outgoing' : 'incoming',
        el('p', 'hint', (refund ? t('退費', 'Refund') : t('收款', 'Payment')) + ' · ' +
          (entry.method === 'cash' ? t('現金', 'Cash') : t('轉帳', 'Transfer'))),
        el('strong', '', (refund ? '− ' : '+ ') + money(entry.amount))),
      button('text-link', () => navigate('teacher', s.id), t('查看名冊', 'View roster'), icon('arrow'))));
  }
  if (!entries.length) register.append(el('p', 'empty', t('尚無新明細。請在課堂名冊登記收款或退費。', 'No new entries. Record payments or refunds in the roster.')));
  content.replaceChildren(heading, ledgerTotals(period ?? totals(entries)),
    el('p', 'hint', t('按登記順序結算，不以開課日期分期。', 'Periods follow the order of entries, not class dates. ') + demoMoney), register);
}
