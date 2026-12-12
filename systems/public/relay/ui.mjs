import { lang } from '../client.mjs';

export const en = lang === 'en';
export const t = (zh, english) => en ? english : zh;
export const local = value => Array.isArray(value) ? value[Number(en)] : value;
export const status = {
  pending: t('待派工', 'Unassigned'), assigned: t('待接案', 'Assigned'),
  accepted: t('已接案', 'Accepted'), onsite: t('維修中', 'On site'),
  review: t('待核對', 'In review'), closed: t('已結案', 'Closed'),
};
export const amount = value => 'NT$' + value.toLocaleString('en-US');
export const taipei = time => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(time);
export const dateLabel = date => new Intl.DateTimeFormat(lang, {
  month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC',
}).format(new Date(date));
export const timestamp = time => new Intl.DateTimeFormat(lang, {
  timeZone: 'Asia/Taipei', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(time);
export const range = start => start + '–' + (parseInt(start, 10) + 2) + ':00';

// Only tagged fragments contain markup. Interpolated data, including attributes, is always encoded.
class Fragment {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}
function encode(value) {
  if (value instanceof Fragment) return value.value;
  if (Array.isArray(value)) return value.map(encode).join('');
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
export function html(strings, ...values) {
  return new Fragment(strings.reduce((text, part, i) => text + encode(values[i-1]) + part));
}

const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  route: 'M7 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM7 5h10a3.5 3.5 0 1 1 0 7H7a3.5 3.5 0 1 0 0 7h10m5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  bill: 'M5 3h14v18l-3.5-2.5L12 21l-3.5-2.5L5 21zM9 8h6m-6 5h6',
  back: 'M20 12H4m7-7-7 7 7 7', arrow:'M4 12h16m-7-7 7 7-7 7',
  next: 'm9 5 7 7-7 7', prev: 'm15 5-7 7 7 7',
  plus: 'M12 4v16m8-8H4', x:'M5 5l14 14m0-14L5 19', tick:'m4 12 5 5L20 6',
  calendar: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  pin:'M19 10q0 5-7 12-7-7-7-12a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l3 2',
  printer:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  washer:'M6 2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM4 7h16m-12-2.5h.1m2.8 0h.1M17 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-9.5 0c4-3 5 3 9 0',
  fridge:'M7 2h10q2 0 2 2v15q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM5 10h14M8 6v1m0 6v3m-1 5v1m10-1v1',
  ac:'M4 4h16q2 0 2 2v6q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Zm1 10v-3h14v3m-3-7h2M8 17q0 3-3 3m7-3v4m4-4q0 3 3 3',
  dryer:'M4 2h16v20H4zM4 7h16M8 4.5h1m6 0h1M17 14a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-6 1q2 1 2-2',
  oven:'M3 3h18v18H3zM3 8h18m-14 3h10v6H7zM7 5.5h1m8 0h1',
  tv:'M2 4h20v14H2zM8 21h8m-4-3v3', other:'M6 3v6m12-6v6M4 9h16q0 9-8 9T4 9Zm8 9v4',
  bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
  queue:'M3 4h18v16H3zM3 13h5l2 3h4l2-3h5M8 8h8',
  list:'M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0Z',
};
export const icon = (name, size = 19) => html`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;

export function avatar(tech) {
  const [bg, shirt, skin, hair] = {
    lin: ['#d1ff63','#213a8f','#f6bf89','#172144'],
    chen: ['#ffc886','#142044','#d99562','#261f28'],
    wu: ['#b6e1ff','#2256d3','#f7c599','#302132'],
    huang: ['#fdd0c2','#39676b','#edaf79','#40424b'],
  }[tech];
  return html`<svg class="avatar" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="24" fill="${bg}"/>
    ${tech === 'wu' ? html`<path fill="${hair}" d="M9 33Q7 7 24 6t16 27q-17 9-31 0"/>` : ''}
    <path d="M4 50q1-15 20-15t20 15" fill="${shirt}"/>
    <path d="M19 30h10v8l-5 4-5-4zM12 17q2-8 12-8t12 8v5q5-3 2 4l-3 2q-4 8-11 8t-11-8l-3-2q-3-7 2-4z" fill="${skin}"/>
    <path fill="${hair}" d="M11 22Q6 7 21 6q9-3 13 4 5 3 3 12l-3 1-3-8q-5 4-16 3l-1 5z"/>
    <path d="M19 22v1m10-1v1m-8 6q3 2 6 0" stroke="${hair}" stroke-width="1.9" fill="none" stroke-linecap="round"/>
    ${tech === 'lin' ? html`<path d="M10 17Q10 5 23 5t13 10z" fill="#3462e9"/><path d="M10 16q15-6 31-1v3H10z" fill="#172144"/><path d="M21 12l2-4h4l-2 4z" fill="#d1ff63"/>` : ''}
    ${tech === 'chen' ? html`<path d="M13 24q5 6 11 3 6 3 11-3-1 13-11 13T13 24Z" fill="${hair}"/><path stroke="white" stroke-linecap="round" d="M22 30h4"/>` : ''}
    ${tech === 'huang' ? html`<path d="M14 20h8v5h-8zm12 0h8v5h-8zm-4 2h4" fill="none" stroke="${hair}" stroke-width="1.7"/>` : ''}
    <path d="m16 35 8 7-7-1zm16 0-8 7 7-1z" fill="#fff"/>
  </svg>`;
}
