// Dynamic values are text unless explicitly produced by a nested template.
class Fragment {
  constructor(value) { this.value = value; }
}
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escape(value) {
  if (Array.isArray(value)) return value.map(escape).join('');
  if (value instanceof Fragment) return value.value;
  return String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
}
export function html(strings, ...values) {
  return new Fragment(strings.reduce((result, part, i) => result + escape(values[i - 1]) + part, ''));
}
export function mount(element, fragment) {
  element.innerHTML = escape(fragment);
}

const icons = {
  suppliers: 'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 3a4 4 0 0 1 0 8m1 3a6 6 0 0 1 5 6v1',
  finance: 'M4 3h16v19l-4-2-4 2-4-2-4 2ZM8 8h8M8 12h8M8 16h4',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5v4',
  orders: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
  inbound: 'M12 2v12m-5-5 5 5 5-5M5 9l-3 7v5h20v-5l-3-7M2 16h6l1.5 2h5l1.5-2h6',
  ledger: 'M3 6h17l-4-4M21 18H4l4 4M20 6l-4 4M4 18l4-4',
  alert: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3v.3',
  truck: 'M5 18H2V5h13v13H9m6-10h4l3 5v5h-2m-4 0h-1m0-5h7M9 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0m11 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  shop: 'M4 11v10h16V11M5 3h14l3 6a3.2 3.2 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 9Zm5 18v-6h4v6M9 3l-1 6m7-6 1 6',
  depot: 'M2 21V8l10-5 10 5v13H2Zm5 0V10h10v11M7 14h10M7 17h10',
  plus: 'M4 12h16m-8-8v16',
  right: 'M9 5l7 7-7 7',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M5 19 19 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  calendar: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18m-13 5h.1m3.9 0h.1m3.9 0h.1',
  download: 'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',
  check: 'm4 12 5 5L20 6',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
};
export const icon = (name, size = 19) => html`<svg aria-hidden="true" class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;

// Original pouch illustration. The label, gusset and foil edges share one
// drawing at both thumbnail and catalog sizes.
export const art = html`<svg aria-hidden="true" width="0" height="0" class="defs">
 <defs>
  <linearGradient id="foil"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".04" stop-opacity=".09"/><stop offset=".18" stop-color="#fff" stop-opacity=".22"/><stop offset=".42" stop-color="#fff" stop-opacity=".03"/><stop offset=".9" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".24"/></linearGradient>
  <linearGradient id="fold" x2="0" y2="1"><stop stop-opacity=".26"/><stop offset=".07" stop-color="#fff" stop-opacity=".15"/><stop offset=".19" stop-opacity=".13"/><stop offset=".32" stop-opacity="0"/><stop offset=".84" stop-opacity="0"/><stop offset="1" stop-opacity=".18"/></linearGradient>
  <symbol id="pouch" viewBox="0 0 80 88">
    <ellipse cx="40" cy="81" rx="33" ry="3.5" fill="#292513" opacity=".13"/>
    <path fill="currentColor" d="M16 6 61 4 64 25 69 77 60 82 10 79 13 26Z"/>
    <path fill="url(#foil)" d="M16 6 61 4 64 25 69 77 60 82 10 79 13 26Z"/>
    <path fill="url(#fold)" d="M16 6 61 4 64 25 69 77 60 82 10 79 13 26Z"/>
    <path d="m60 5 9 72-9 5-3-14 4-35-3-14Z" opacity=".24"/>
    <path d="m11 78 8-10 38-1 3 14Z" opacity=".08"/>
    <path d="m15 12 46-2m-47 7 47-2M11 77l48 3" stroke="#fff" stroke-opacity=".38" stroke-width="1.3"/>
    <path d="m14 14 47-2" stroke="#17130f" stroke-opacity=".3"/>
    <path d="M20 27h32l1 35-34-1Z" fill="var(--label)"/>
    <path d="m22 29 28 .3v30l-28-.5Z" fill="none" stroke="var(--ink)" opacity=".55"/>
    <circle cx="41.5" cy="38.5" r="4.1" fill="var(--ink)"/>
    <path d="m23 47 8-10 8 8 5-3 5 5Z" fill="var(--ink)"/>
    <path d="M25 50h22m-19 4h16" stroke="var(--ink)" stroke-width="2"/>
    <path d="M27 67h17" stroke="var(--label)" stroke-width="1.8"/>
    <path d="M16 21 14 68M61 34l4 39" stroke="#fff" stroke-opacity=".15" stroke-width="2"/>
  </symbol>
 </defs>
</svg>`;
export function bag(id) {
  return html`<svg viewBox="0 0 80 88" class="bag" data-lot="${id}" aria-hidden="true"><use href="#pouch"/></svg>`;
}
