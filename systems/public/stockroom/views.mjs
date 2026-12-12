import { lang } from '../client.mjs';
import { html, icon, bag, art } from './ui.mjs';

export const en = lang === 'en';
export const t = (zh, english) => en ? english : zh;
export const label = pair => pair[Number(en)];
export const num = value => value.toLocaleString('en-US');
export const money = value => 'NT$' + num(value);
export const kg = value => num(value) + ' kg';
export const lot = (s, id) => s.lots.find(l => l.id === id);
export const alias = (s, customer) => label(s.customers.find(c => c.includes(customer)) ?? [customer, customer]);
export const totalKg = order => order.items ? sum(order.items, 'qty') : order.qty;
export const sum = (items, key) => items.reduce((a, item) => a + item[key], 0);
export const today = (offset = 0) => new Date(Date.now() + (8 + 24 * offset) * 3600_000).toISOString().slice(0, 10);
export const stamp = at => new Date(at).toLocaleString('sv-SE', {
  timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short',
}).replaceAll('-', '/');
const date = new Intl.DateTimeFormat(t('zh-TW', 'en-US'), { timeZone: 'Asia/Taipei', year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' });
const when = due => due < today() ? t('逾期 ', 'Late ') + due.slice(5).replace('-', '/')
  : due === today() ? t('今天', 'Today') : due === today(1) ? t('明天', 'Tomorrow') : due.slice(5).replace('-', '/');
const stockStatus = l => l.short || !l.available ? 'short' : l.available < l.safety ? 'low' : 'good';
const moveType = m => m.ref === 'OPEN' ? 'opening' : m.delta > 0 ? 'received' : 'shipped';
const status = {
  short: t('缺貨', 'Short'), low: t('偏低', 'Low'), good: t('充足', 'Healthy'),
  ready: t('可出貨', 'Ready'), shipped: t('已出貨', 'Shipped'), open: t('待入庫', 'Inbound'),
  received: t('已入庫', 'Received'), opening: t('期初', 'Opening'), pending: t('待出貨', 'Pending'),
};
export function badge(type, text = status[type]) {
  return html`<span class="badge ${type}">${text}</span>`;
}
export const stockBadge = l => badge(stockStatus(l), l.short ? t('缺 ', 'Short ') + kg(l.short) : undefined);
export const product = (l, info = label(l.method) + ' · ' + l.id) => html`<span class="product">${bag(l.id)}<span><strong>${label(l.name)}</strong><small>${info}</small></span></span>`;
export const names = {
  suppliers: t('供應商名冊', 'Suppliers'), finance: t('收支對帳', 'Accounts'),
  home: t('工作總覽', 'Overview'), stock: t('庫存管理', 'Inventory'), sales: t('銷貨訂單', 'Sales orders'),
  purchases: t('採購入庫', 'Purchasing'), moves: t('異動紀錄', 'Stock ledger'),
  catalog: t('咖啡豆目錄', 'Bean catalog'), orders: t('銷貨查詢', 'Order lookup'),
};
export const isFront = page => ['catalog', 'orders'].includes(page);
const navIcons = { suppliers: 'suppliers', finance: 'finance', home: 'grid', stock: 'box', sales: 'orders', purchases: 'inbound', moves: 'ledger', catalog: 'shop', orders: 'orders' };
const navLabel = (page, mobile) => mobile ? ({
  suppliers: t('廠商', 'Vendors'), finance: t('對帳', 'Books'),
  home: t('總覽', 'Home'), stock: t('庫存', 'Stock'), sales: t('銷貨', 'Sales'),
  purchases: t('採購', 'Supply'), moves: t('異動', 'Ledger'),
})[page] || names[page] : page === 'sales' && en ? 'Sales' : names[page];

function navigation(current, sales, purchases, role) {
  const front = isFront(current);
  const tabs = front ? ['catalog', 'orders'] : ['home', 'stock', 'sales', 'purchases', 'moves', 'suppliers'];
  if (!front && role !== 'staff') tabs.push('finance');
  const counts = { sales, purchases };
  const brand = html`<a class="brand" href="#${front ? 'catalog' : 'home'}"><img src="./mark.svg" width="37" height="37" alt=""><span>合庫<small>STOCKROOM</small></span></a>`;
  const back = html`<a class="back" href="${t('/', '/?lang=en')}">${icon('back', 17)}${t('返回作品集', 'Portfolio')}</a>`;
  return html`<aside>
    ${brand}
    <div class="nav-label">${t('作業選單', 'Workspace')}</div>
    <nav aria-label="${t('作業選單', 'Workspace')}">${tabs.map(p => html`<a href="#${p}" aria-current="${current === p ? 'page' : 'false'}">
      ${icon(navIcons[p], 20)}<span class="full">${navLabel(p)}</span><span class="compact">${navLabel(p, true)}</span>
      ${counts[p] ? html`<b>${counts[p]}</b>` : ''}
    </a>`)}</nav>
    <div class="botanical"></div>
    ${back}
  </aside>
  <header>
    <div class="location">${icon('depot', 20)}${t('台北主倉', 'Taipei depot')}<span>${role === 'owner' ? t('負責人', 'Owner') : role === 'staff' ? t('同事', 'Staff') : t('試用版', 'Demo')}</span></div>
    <div class="compact mobile-brand">${brand}${back}</div>
    <div class="switch" aria-label="${t('切換工作區', 'Workspace')}">
      <a href="#catalog" aria-current="${front}">${icon('shop', 17)}${t('銷售前台', 'Sales desk')}</a>
      <a href="#home" aria-current="${!front}">${icon('depot', 17)}${t('倉管後台', 'Warehouse')}</a>
    </div>
    <div class="avatar" aria-hidden="true">${t('林', 'LC')}</div>
  </header>`;
}

export const newSale = () => html`<button class="primary" data-action="sale">${icon('plus')}${t('新增銷貨單', 'New sale')}</button>`;
export const newPurchase = () => html`<button class="outline" data-action="purchase">${icon('plus')}${t('新增採購單', 'New purchase')}</button>`;
const exportButton = () => html`<button class="outline" data-action="export">${icon('download', 17)}${t('匯出 CSV', 'Export CSV')}</button>`;
export function workspace(s, page, filter, query, mobileTab, role, office) {
  const front = isFront(page);
  const pending = s.sales.filter(o => o.status !== 'shipped').reverse().sort((a, b) => a.due.localeCompare(b.due));
  const inbound = s.purchases.filter(o => o.status === 'open').reverse().sort((a, b) => a.due.localeCompare(b.due));
  return html`${art}${navigation(page, pending.length, inbound.length, role)}
    <main>
      <div class="heading">
        <div class="title"><h1 tabindex="-1">${names[page]}</h1>
        ${page === 'home' ? html`<span class="today">${icon('calendar', 16)}${date.format(new Date())}</span>` : ''}</div>
        <div class="actions">
          ${['home', 'catalog'].includes(page) ? '' : exportButton()}${office?.actions}
          ${['home', 'purchases', 'stock'].includes(page) ? newPurchase() : ''}
          ${page === 'home' || page === 'sales' || front ? newSale() : ''}
        </div>
      </div>
      ${office?.body ?? (page === 'home' ? dashboard(s, pending, inbound, mobileTab) : records(s, page, filter, query))}
    </main>`;
}

function metric(href, symbol, title, value, unit, more) {
  return html`<a class="metric ${symbol}" href="#${href}"><i>${icon(symbol, 23)}</i>
    <div><span>${title}</span><div class="value"><b>${num(value)}</b> ${unit}</div></div>
    <small>${more}</small></a>`;
}
const panelHeading = (title, target) => html`<div class="panel-title"><h2>${title}</h2>
  <a href="#${target}">${t('查看全部', 'View all')} ${icon('arrow', 16)}</a></div>`;
const none = (text = t('找不到符合條件的資料', 'No matching records')) => html`<div class="empty">${text}</div>`;

function dashboard(s, pending, inbound, tab) {
  const short = s.lots.filter(l => stockStatus(l) === 'short');
  const ready = pending.filter(o => o.status === 'ready').length;
  return html`<section class="metrics" aria-label="${names.home}">
    ${metric('stock', 'box', t('現有庫存', 'On hand'), sum(s.lots, 'onHand'), 'kg', t(s.lots.length + ' 批', s.lots.length + ' lots'))}
    ${metric('stock/short', 'alert', t('缺貨批次', 'Out of stock'), short.length, t('批', 'lots'), t('缺 ', 'Short ') + kg(sum(short, 'short')))}
    ${metric('sales/pending', 'truck', t('待出貨訂單', 'To ship'), pending.length, t('單', 'orders'), t(ready + ' 單可出', ready + ' ready'))}
    ${metric('purchases/open', 'inbound', t('待入庫採購', 'To receive'), inbound.length, t('單', 'orders'), kg(sum(inbound, 'qty')))}
  </section>
  <div class="work-tabs compact">
    ${['stock','sales','purchases'].map(k => html`<button data-action="tab" data-id="${k}" aria-pressed="${tab === k}">${k === 'stock' ? t('庫存水位', 'Stock') : k === 'sales' ? t('待出貨', 'To ship') : t('待入庫', 'To receive')}</button>`)}
  </div>
  <div class="dashboard" data-tab="${tab}">
    <section class="panel overview-stock">
      ${panelHeading(t('庫存水位', 'Stock levels'), 'stock')}
      ${stockTable(s.lots, true)}
      <div class="legend"><i></i>${t('刻線為安全庫存量。可用量已扣除訂單保留量。', 'Tick marks show safety stock. Available excludes reservations.')}</div>
    </section>
    <div class="queue">
      <section class="panel to-ship">
        ${panelHeading(t('待出貨訂單', 'Awaiting dispatch'), 'sales/pending')}
        ${pending.length ? pending.slice(0, 6).map(o => task(s, o)) : none(t('訂單已全數出貨', 'All orders dispatched'))}
      </section>
      <section class="panel to-receive">
        ${panelHeading(t('待入庫採購', 'Awaiting receipt'), 'purchases/open')}
        ${inbound.length ? inbound.slice(0, 3).map(o => task(s, o)) : none(t('沒有待收貨的採購單', 'All purchases received'))}
      </section>
    </div>
  </div>`;
}

function task(s, o) {
  const name = o.items ? alias(s, o.customer) : label(lot(s, o.lot).name);
  return html`<button class="task" data-action="detail" data-id="${o.id}">
    <span><strong>${name}</strong><small>${o.id} <em>·</em> ${kg(totalKg(o))} <em>·</em> ${when(o.due)}</small></span>
    ${badge(o.status, o.status === 'short' ? t('缺 ', 'Short ') + kg(sum(o.items, 'short')) : undefined)}${icon('right', 15)}</button>`;
}

function stockTable(lots, compact = false) {
  if (!lots.length) return none();
  return html`<table class="stock ${compact ? 'summary' : ''}">
    <thead><tr><th>${t('品項 / 批次', 'Bean / Batch')}</th>
    ${compact ? '' : html`<th>${t('現有量', 'On hand')}</th><th>${t('保留量', 'Held')}</th><th>${t('在途量', 'Inbound')}</th>`}
    <th>${t('可用量', 'Available')}</th><th class="scale">${t('庫存水位', 'Stock level')}</th><th>${t('狀態', 'Status')}</th><th></th></tr></thead>
    <tbody>${lots.map(l => html`<tr data-action="lot" data-id="${l.id}">
      <td><button class="open-row" data-action="lot" data-id="${l.id}">${product(l)}</button></td>
      ${compact ? '' : html`<td data-label="${t('現有', 'Stock')}">${kg(l.onHand)}</td><td data-label="${t('保留', 'Held')}">${kg(l.reserved)}</td><td data-label="${t('在途', 'Inbound')}">${kg(l.incoming)}</td>`}
      <td class="quantity" data-label="${t('可用', 'Free')}"><b>${num(l.available)}</b> kg</td>
      <td class="scale"><div class="gauge ${stockStatus(l)}"><span style="width:${Math.min(100, l.available / l.safety * 33.333)}%"></span></div>
      <small>${t('安全量 ', 'Safety ')}${kg(l.safety)}</small></td>
      <td class="flag">${stockBadge(l)}</td><td class="next">${icon('right', 16)}</td>
    </tr>`)}</tbody>
  </table>`;
}

const filters = {
  stock: ['short', 'low', 'good'], catalog: ['short', 'low', 'good'],
  sales: ['pending', 'ready', 'short', 'shipped'], orders: ['pending', 'ready', 'short', 'shipped'],
  purchases: ['open', 'received'], moves: ['received', 'shipped', 'opening'],
};
function records(s, page, filter, query) {
  const placeholder = page === 'sales' || page === 'orders' ? t('搜尋客戶、單號、品項或批次', 'Customer, order or batch')
    : page === 'purchases' ? t('搜尋供應商、單號或批次', 'Supplier, order or batch')
    : page === 'moves' ? t('搜尋單號、品項、批次或日期', 'Order, bean, batch or date')
    : t('搜尋品項、批次或處理法', 'Bean, batch or process');
  return html`<section class="panel records">
    <div class="toolbar">
      <label class="search">${icon('search', 18)}<input type="search" maxlength="100" id="q" value="${query}" placeholder="${placeholder}" aria-label="${placeholder}"></label>
      <select id="filter" aria-label="${t('篩選狀態', 'Filter by status')}"><option value="">${t('全部狀態', 'All statuses')}</option>
      ${filters[page].map(f => html`<option value="${f}" ${filter === f ? 'selected' : ''}>${status[f]}</option>`)}</select>
    </div>
    <div id="results">${results(s, page, filter, query)}</div>
  </section>`;
}

function matchRows(s, page, filter, query) {
  const match = (...values) => values.flat(Infinity).join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const bean = l => [l.id, l.name, l.method, l.vendor];
  const fits = type => !filter || filter === type || (filter === 'pending' && ['ready', 'short'].includes(type));
  switch (page) {
    case 'sales':
    case 'orders':
      return s.sales.filter(o => fits(o.status) && match(o.id, o.customer, alias(s, o.customer), o.due, o.items.map(i => bean(lot(s, i.lot))))).reverse();
    case 'purchases':
      return s.purchases.filter(o => fits(o.status) && match(o.id, o.due, o.vendor, o.supplier, o.lot, lot(s, o.lot).name)).reverse();
    case 'moves':
      return s.moves.filter(m => fits(moveType(m)) && match(m.ref, bean(lot(s, m.lot)), stamp(m.at), stamp(m.at).replaceAll('/', '-'))).reverse();
    default:
      return s.lots.filter(l => fits(stockStatus(l)) && match(bean(l)));
  }
}
export function results(s, page, filter, query) {
  const rows = matchRows(s, page, filter, query);
  if (!rows.length) return none();
  if (page === 'stock') return stockTable(rows);
  if (page === 'catalog') return html`<div class="catalog">${rows.map(l => html`<article>
    <div class="photo">${bag(l.id)}</div>
    <h2>${label(l.name)}</h2><small>${label(l.method)} · ${l.id}</small>
    <div class="pair"><strong>${money(l.price)} / kg</strong>${l.available ? t('可用 ', 'Free ') + kg(l.available) : badge('short')}</div>
    <button class="outline" data-action="sale" data-id="${l.id}">${icon('plus', 17)}${t('開銷貨單', 'Create sale')}</button>
  </article>`)}</div>`;
  const ledger = page === 'moves';
  const po = page === 'purchases';
  const headers = ledger ? [t('時間 / 單號', 'Time / Ref'), t('品項 / 批次', 'Bean / Batch'), t('類型', 'Type'), t('異動量', 'Change'), t('批次結餘', 'Balance')]
    : [po ? t('供應商 / 單號', 'Supplier / Ref') : t('客戶 / 單號', 'Customer / Ref'), t('品項 / 批次', 'Bean / Batch'), t('數量', 'Weight'),
      t('金額', 'Total'), po ? t('預計到貨', 'Due in') : t('預計出貨', 'Ship by'), t('狀態', 'Status')];
  return html`<table class="docs ${ledger ? 'ledger' : ''}">
    <thead><tr>${headers.map(h => html`<th>${h}</th>`)}<th></th></tr></thead>
    <tbody>${rows.map(r => {
      const l = lot(s, r.items?.[0].lot ?? r.lot);
      const action = r.ref === 'OPEN' ? 'lot' : 'detail';
      const id = r.ref === 'OPEN' ? r.lot : r.ref ?? r.id;
      const title = ledger ? stamp(r.at) : po ? label(r.vendor) : alias(s, r.customer);
      return html`<tr data-action="${action}" data-id="${id}">
        <td><button class="open-row" data-action="${action}" data-id="${id}"><span><strong>${title}</strong><small>${r.ref === 'OPEN' ? status.opening : id}</small></span></button></td>
        <td>${product(l, l.id + (r.items?.length > 1 ? ' +' + (r.items.length - 1) : ''))}</td>
        ${ledger ? html`<td class="flag">${badge(moveType(r))}</td>
          <td class="delta ${r.delta > 0 ? 'positive' : ''}">${r.delta > 0 ? '+' : '−'}${kg(Math.abs(r.delta))}</td>
          <td data-label="${headers[4]}">${kg(r.balance)}</td>` :
          html`<td>${kg(totalKg(r))}</td>
          <td>${money(r.total)}</td><td data-label="${headers[4]}">${r.due.replaceAll('-', '/')}</td><td class="flag">${badge(r.status)}</td>`}
        <td class="next">${icon('right', 16)}</td>
      </tr>`;
    })}</tbody></table>`;
}

export function csv(s, page, filter, query) {
  const rows = matchRows(s, page, filter, query);
  if (!rows.length) return '';
  let records;
  const batch = [t('品項', 'Bean'), t('批次', 'Batch')];
  const bean = l => [label(l.name), l.id];
  if (page === 'stock') {
    records = [[...batch, t('處理法', 'Process'), t('現有 kg', 'On hand kg'), t('保留 kg', 'Held kg'), t('可用 kg', 'Available kg'), t('缺貨 kg', 'Short kg'), t('在途 kg', 'Inbound kg'), t('安全量 kg', 'Safety kg')],
      ...rows.map(l => [...bean(l), label(l.method), l.onHand, l.reserved, l.available, l.short, l.incoming, l.safety])];
  } else if (page === 'moves') {
    records = [[t('台北時間', 'Taipei time'), t('單號', 'Order'), ...batch, t('類型', 'Type'), t('異動 kg', 'Change kg'), t('批次結餘 kg', 'Balance kg')],
      ...rows.map(m => [stamp(m.at), m.ref, ...bean(lot(s, m.lot)), status[moveType(m)], m.delta, m.balance])];
  } else {
    records = [[t('單號', 'Order'), t('客戶或供應商', 'Account'), t('狀態', 'Status'), t('預定日期', 'Due'), ...batch, 'kg', t('單價 TWD', 'Unit TWD'), t('小計 TWD', 'Line total TWD'), t('建單時間', 'Created'), t('完成時間', 'Closed')],
      ...rows.flatMap(o => (o.items ?? [o]).map(i => {
        const l = lot(s, i.lot);
        const price = i.price ?? i.cost;
        return [o.id, o.items ? alias(s, o.customer) : label(o.vendor), status[o.status], o.due,
          ...bean(l), i.qty, price, i.qty * price, stamp(o.at), o.closed ? stamp(o.closed) : ''];
      }))];
  }
  return encodeCsv(records);
}

export function encodeCsv(records) {
  const cell = v => {
    const prefix = typeof v === 'string' && /^[\s]*[=+@\-]/.test(v.normalize('NFKC')) ? "'" : '';
    return '"' + prefix + String(v).replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + records.map(row => row.map(cell).join(',')).join('\r\n');
}
