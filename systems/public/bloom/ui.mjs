import { lang } from '../client.mjs';
import { HORIZON, plusDays, serviceById, slots, started, time } from './schedule.mjs';
import { icon } from './icons.mjs';

export const en = lang === 'en';
export const t = (zh, english) => en ? english : zh;
export const names = {
  cut: t('質感剪髮', 'Haircut'),
  color: t('單色染髮', 'Single color'),
  care: t('深層護髮', 'Deep treatment'),
};
export const mins = duration => duration + t(' 分鐘', ' min');
export const price = amount => 'NT$ ' + amount.toLocaleString('en-US');
export const code = e => 'B' + e.id;
export const period = e => time(e.start) + ' – ' + time(e.end);
export const rest = t('休息', 'Break');
export const dateLabel = (date, full = false) => new Intl.DateTimeFormat(lang, {
  timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...(full ? { year: 'numeric' } : {}),
}).format(new Date(date + 'T00:00:00Z'));

export function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children.filter(item => item != null));
  return node;
}
export const div = (cls, ...children) => el('div', cls, ...children);
export const span = (cls, ...children) => el('span', cls, ...children);
export function button(cls, click, ...children) {
  const node = el('button', cls, ...children);
  node.type = 'button';
  node.addEventListener('click', click);
  return node;
}
export function tool(name, label, click, disabled = false) {
  const node = button('tool', click, icon(name));
  node.setAttribute('aria-label', label);
  node.title = label;
  node.disabled = disabled;
  return node;
}
export function portrait(person) {
  const img = el('img', 'portrait');
  img.src = './' + person.toLowerCase() + '.jpg';
  img.alt = '';
  img.width = img.height = 72;
  return img;
}
export function heading(label, subtitle) {
  const h = el('h1', '', label);
  h.tabIndex = -1;
  return div('heading', h, !en && subtitle ? el('em', '', subtitle) : null);
}

export function dateInput(value, today, onChange, allowPast = false) {
  const node = el('input', 'date-field');
  node.type = 'date';
  node.setAttribute('aria-label', t('選擇日期', 'Choose date'));
  node.value = value;
  node.min = allowPast ? plusDays(today, -7) : today;
  node.max = plusDays(today, HORIZON);
  node.required = true;
  node.addEventListener('change', () => {
    if (node.validity.valid) onChange(node.value);
    else node.value = value;
  });
  return node;
}

export function firstSlot(events, stylist, duration, now) {
  for (let n = 0; n <= HORIZON; n++) {
    const date = plusDays(now.date, n);
    const [start] = slots(events, { date, stylist, duration }, now);
    if (start != null) return { date, start };
  }
}

export function timePicker(events, entry, now, onDate, onTime) {
  const { date, stylist, service, id } = entry;
  const { duration } = serviceById(service);
  const last = plusDays(now.date, HORIZON);
  const firstOfGroup = Math.min(HORIZON - 4, Math.max(0,
    Math.floor((Date.parse(date) - Date.parse(now.date)) / (5 * 86400000)) * 5));
  const first = plusDays(now.date, firstOfGroup);
  const starts = slots(events, { date, stylist, duration, id }, now);
  const pick = d => onDate(d);
  const days = div('days');
  for (let offset = 0; offset < 5; offset++) {
    const d = plusDays(first, offset);
    const label = [t('今天', 'Today'), t('明天', 'Tmrw')][firstOfGroup + offset] ??
      new Intl.DateTimeFormat(lang, { timeZone:'UTC', weekday:'short' }).format(new Date(d));
    const btn = button('day', () => pick(d), span('', label), el('b', '', d.slice(-2)));
    btn.setAttribute('aria-pressed', String(d === date));
    btn.setAttribute('aria-label', dateLabel(d));
    btn.dataset.day = d;
    days.append(btn);
  }
  const calendar = div('calendar',
    div('date-header', el('strong', '', dateLabel(date)), dateInput(date, now.date, onDate)),
    div('strip',
      tool('prev', t('前五天', 'Previous five days'), () => pick(plusDays(now.date, Math.max(0, firstOfGroup - 5))), first <= now.date),
      days,
      tool('next', t('後五天', 'Next five days'), () => pick(plusDays(first, 5)), plusDays(first, 4) >= last)),
    div('times-label', span('', t('可預約時段', 'Available starts')), span('muted', t('台北時間', 'Taipei time'))));
  const active = starts.filter(v => entry.original?.date !== date || v !== entry.original.start);
  if (!active.length) {
    calendar.append(el('p', 'empty', t('這天沒有其他完整空檔，請換個日期。', 'No other openings that day. Try another date.')));
  } else {
    const times = div('times');
    for (const start of active) {
      const b = button('time', () => onTime(start), time(start));
      b.setAttribute('aria-pressed', String(start === entry.start));
      b.dataset.time = start;
      times.append(b);
    }
    calendar.append(times);
  }
  calendar.append(el('p', 'hint', t('僅列出可完成整項服務的時間。午休 13:00 – 14:00。',
    'Only full openings are shown. Lunch is 13:00 – 14:00.')));
  return calendar;
}

export function status(entry, now) {
  if (entry.cancelled) return t('已取消', 'Cancelled');
  if (entry.completed) return t('已完工', 'Completed');
  if (entry.arrived) return t('已到店', 'Checked in');
  if (started(entry, now)) return entry.date === now.date ? t('待到店', 'Awaiting arrival') : t('已過期', 'Expired');
  return (entry.moved ?? (entry.revision > 1 && !entry.reminded)) ? t('已改期', 'Rescheduled') : t('已預約', 'Booked');
}

export function details(entry, now) {
  const service = serviceById(entry.service);
  const row = (title, value) => div('pair', span('muted', title), el('strong', '', value));
  return div('receipt',
    entry.id && service ? div('pair', el('b', '', entry.alias), span(entry.cancelled ? 'badge void' : 'badge', status(entry, now))) : null,
    entry.id && service ? row(t('預約編號', 'Reference'), code(entry)) : null,
    service ? row(t('服務', 'Service'), names[service.id] + ' · ' + mins(service.duration)) : null,
    row(t('設計師', 'Stylist'), entry.stylist),
    row(t('日期', 'Date'), dateLabel(entry.date, true)),
    row(t('台北時間', 'Taipei time'), period(entry)),
    service ? row(t('費用', 'Total'), price(service.price)) : null,
    entry.arrived ? row(t('到店時間', 'Checked in'), entry.arrived) : null,
    entry.completed ? row(t('完工時間', 'Completed'), entry.completed) : null);
}

export function problem(message) {
  const p = el('p', 'problem', message);
  p.setAttribute('role', 'alert');
  p.tabIndex = -1;
  return p;
}
