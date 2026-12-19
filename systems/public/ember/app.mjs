import { createDesk } from './counter.mjs';
import { connect } from '../client.mjs';
import { en, t, number, ticket, date, money, dishes, safeName, dishName, category, flavor, stages, icon } from './menu.mjs';

const $ = selector => document.querySelector(selector);
const app = $('#app');
const basket = $('#basket');
const detail = $('#dish');
const notice = $('#notice');
const mobile = matchMedia('(max-width: 920px)');
const storageKey = 'ember.table.v1';
const reference = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('');
const views = {
  menu: t('點餐菜單', 'Menu'),
  progress: t('出餐進度', 'Orders'),
  kitchen: t('廚房', 'Kitchen'),
  register: t('後台', 'Office'),
};
const demo = {role: 'demo', id: 'demo'};
let actor = demo;
let desk = createDesk(draw, send);
const manager = () => actor.role === 'demo' || actor.role === 'owner';
const routes = () => manager() ? [...Object.keys(views), 'stock', 'manage', 'report'] :
  actor.role === 'staff' ? ['kitchen', 'stock', 'register'] : ['menu', 'progress'];
const route = () => routes().find(id => '#' + id === location.hash)
  ?? (actor.role === 'owner' ? 'register' : routes()[0]);
const inOffice = () => ['register', 'manage', 'report'].includes(route());
const stopped = t('已停售', 'Discontinued');
const sold = t('已售完', 'Sold out');
const stale = () => draft.items.some(item => food(item.id).discontinued)
  ? t('請先移除停售餐點', 'Remove discontinued items')
  : t('請先移除售完餐點', 'Remove sold-out items');
const limit = t('同口味最多 12 份，每筆最多 36 份。', 'Limit of 12 per flavor and 36 per order.');
let state, draft, editing, busy = false, filter = 'all', timer;
const food = id => state.menu.find(row => row.id === id);
const count = () => draft.items.reduce((n, item) => n + item.qty, 0);
const unit = ({id, flavor}) => {
  const dish = food(id);
  return dish.price + dish.flavors.find(option => option.key === flavor).extra;
};
const total = () => draft.items.reduce((n, item) => n + item.qty * unit(item), 0);
const unavailable = dish => dish.soldOut || dish.discontinued;
const changed = () => draft.items.some(item => (item.revision ?? 0) !== (food(item.id).revision ?? 0));
const blocked = () => draft.items.some(item => unavailable(food(item.id)));
const name = id => safeName(food(id));
const tableLabel = nr => t(`${number(nr)} 桌`, `Table ${number(nr)}`);
const closeButton = `<button class="close" data-act="close" aria-label="${t('關閉', 'Close')}">${icon('close', 23)}</button>`;

document.title = t('炭町｜炭火小食堂', 'Sumimachi · Charcoal kitchen');
$('#tagline').textContent = t('炭火小食堂', 'Charcoal kitchen');
$('#trial').textContent = t('試用版', 'Demo');
$('#back').href = en ? '/?lang=en' : '/';
$('#back').innerHTML = icon('back', 17) + t('作品集', 'Portfolio');
$('#views').ariaLabel = t('切換畫面', 'Views');

function alertUser(text, error = false) {
  const host = detail.open ? detail : basket.open ? basket : document.body;
  if (notice.parentNode !== host) host.append(notice);
  notice.classList.toggle('error', error);
  notice.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => notice.textContent = '', error ? 4800 : 2000);
}

function newDraft(table = 8) {
  return {session: state.session, author: actor.id, requestId: reference(), table, items: [], note: ''};
}
function restore() {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey));
    if (value?.session === state.session && (value.author ?? demo.id) === actor.id && Number.isInteger(value.table) && value.table > 0 &&
        value.table <= state.limits.tables && typeof value.note === 'string' &&
        value.note.length <= state.limits.note && typeof value.requestId === 'string' &&
        /^[a-zA-Z0-9_-]{12,64}$/.test(value.requestId) && Array.isArray(value.items) &&
        value.items.every(item => food(item.id)?.flavors.some(opt => opt.key === item.flavor) &&
          Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= state.limits.perLine)) return value;
  } catch { /* Storage may be unavailable in private tabs. */ }
  return newDraft(actor.role === 'guest' ? state.orders[0]?.table : undefined);
}
function save(change = true) {
  if (change) draft.requestId = reference();
  try { sessionStorage.setItem(storageKey, JSON.stringify(draft)); } catch { /* Keep the in-memory draft. */ }
}

function tablePicker() {
  return `<label class="table"><span class="sr">${t('桌號', 'Table number')}</span>
    <select id="table" data-key="table" ${busy ? 'disabled' : ''}>
      ${Array.from({length: state.limits.tables}, (_, index) => index + 1).map(n =>
        `<option value="${n}" ${n === draft.table ? 'selected' : ''}>${tableLabel(n)}</option>`).join('')}
    </select>${icon('down', 16)}</label>`;
}

function navigation() {
  const active = inOffice() ? 'register' : route() === 'stock' ? 'kitchen' : route();
  const roles = {demo: t('試用版', 'Demo'), guest: t('顧客', 'Guest'), staff: t('同事', 'Staff'), owner: t('負責人', 'Owner')};
  $('#trial').textContent = roles[actor.role];
  const open = state.orders.filter(row => row.table === draft.table && row.status !== 'served').length;
  $('#views').innerHTML = Object.entries(views).filter(([id]) => routes().includes(id)).map(([id, label]) =>
    `<a href="#${id}" data-key="nav-${id}" ${id === active ? 'aria-current="page"' : ''}>${icon(id === 'register' ? 'bill' : id)}${id === 'register' && actor.role === 'staff' ? t('桌況與收銀', 'Tables & till') : label}
      ${id === 'progress' && open ? `<span class="badge">${open}</span>` : ''}</a>`).join('');
}

function product(dish, feature) {
  const {id, price, soldOut} = dish;
  const title = name(id);
  const desc = dishes[id][1];
  const qty = draft.items.filter(item => item.id === id).reduce((n, item) => n + item.qty, 0);
  const open = t(`選擇${title}的口味與數量`, `Customize ${title}`);
  const quick = t(`加入${title}`, `Add ${title}`);
  return `<article class="product ${feature ? 'hero' : ''} ${soldOut ? 'sold' : ''}">
    <div class="photo">
      <img src="${id}.webp" alt="" ${feature ? 'fetchpriority="high"' : 'loading="lazy"'}>
      ${qty && !soldOut ? `<span class="qty-badge">${icon('check', 14)} ${qty}</span>` : ''}
    </div>
    <div class="caption">
      ${feature ? `<div class="pick">${icon('fire', 18)}${t('店主推薦', "Chef’s pick")}</div>` : ''}
      <h3><button data-act="detail" data-id="${id}" data-key="view-${id}" aria-label="${open}" ${soldOut ? 'disabled' : ''}>${title}</button></h3>
      <p>${desc}</p>
      <div class="buy">
        <strong class="price">${money(price)}</strong>
        ${soldOut ? `<span class="sold-label">${sold}</span>` :
          `<button class="quick" data-act="quick" data-id="${id}" data-key="add-${id}" aria-label="${quick}" ${busy ? 'disabled' : ''}>
          ${icon('plus', 22)}${feature ? t('加入', 'Add') : ''}</button>`}
      </div>
    </div>
  </article>`;
}

function menu() {
  const list = state.menu.filter(dish => !dish.discontinued && (filter === 'all' || dish.category === filter));
  return `<div class="layout">
    <section class="menu" aria-label="${views.menu}">
      <div class="menu-tools">
        <h2>${t('今日菜單', 'Menu')}</h2>
        <div class="categories" role="group" aria-label="${t('餐點分類', 'Categories')}">
          ${Object.entries(category).map(([id, title]) =>
            `<button data-act="filter" data-key="filter-${id}" data-id="${id}" aria-pressed="${filter === id}">
              ${icon(id, 18)}${title}</button>`).join('')}
        </div>
      </div>
      <div class="grid">${list.length ? list.map(dish => product(dish, filter === 'all' && dish.id === 'moriawase')).join('') :
        `<p class="none-left">${t('目前沒有供應中的餐點，請看看其他分類。', 'No dishes available. Try another category.')}</p>`}</div>
    </section>
    <aside id="dock"></aside>
  </div>
  <button id="bar" data-act="cart" data-key="cart">
    <span>${icon('bill', 22)}<span class="bar-table">${tableLabel(draft.table)} ·</span>${t(`明細 (${count()})`, `Cart (${count()})`)}</span>
    <span>${blocked() ? stale() : money(total())}${icon('up', 18)}</span>
  </button>`;
}

function stepper(qty, index, label, disabled = false) {
  const modal = index === -1;
  const minus = qty === 1 && !modal ? 'bin' : 'minus';
  return `<div class="stepper">
    <button data-act="step" data-key="minus-${index}" data-index="${index}" data-delta="-1"
      aria-label="${minus === 'bin' ? t('移除', 'Remove') : t('減少', 'Decrease')} ${label}" ${busy || (modal && qty === 1) ? 'disabled' : ''}>
      ${icon(minus, 17)}</button>
    <strong>${qty}</strong>
    <button data-act="step" data-key="plus-${index}" data-index="${index}" data-delta="1"
      aria-label="${t('增加', 'Increase')} ${label}"
      ${busy || disabled || qty >= state.limits.perLine ? 'disabled' : ''}>${icon('plus', 18)}</button>
  </div>`;
}

function cartItem(item, index) {
  const {id, qty} = item;
  const unavailable = food(id).soldOut || food(id).discontinued;
  return `<li class="cart-line ${unavailable ? 'unavailable' : ''}">
    <div class="between"><strong>${name(id)}</strong><b>${money(qty * unit(item))}</b></div>
    <div class="between">
      ${unavailable ? `<span>${food(id).discontinued ? stopped : sold}</span>` :
        `<button class="edit" data-act="edit" data-key="edit-${index}" data-index="${index}" ${busy ? 'disabled' : ''}>
          ${flavor[item.flavor]}${icon('pen', 15)}</button>`}
      ${unavailable ? `<button data-index="${index}" data-act="remove">${icon('bin', 17)}${t('移除', 'Remove')}</button>`
        : stepper(qty, index, name(id))}
    </div>
  </li>`;
}

function receipt() {
  return `<div class="paper">
    <div class="between receipt-heading">
      <h2 id="receipt-title">${icon('bill', 23)}${t('本桌明細', 'Your order')}</h2>
      ${tablePicker()}${basket.open ? closeButton : ''}
    </div>
    <div class="scroll">
      ${count() ? `<ul class="cart-lines">${draft.items.map(cartItem).join('')}</ul>` :
        `<div class="empty">
          <img src="grill.svg" width="166" height="112" alt="">
          <strong>${t('還沒點餐', 'Your order is empty')}</strong>
          <p>${t('點 ＋ 加入餐點，點菜名選口味', 'Tap + to add or a dish to customize.')}</p>
        </div>`}
      <label class="note" for="note">${icon('pen', 16)} ${t('整單備註', 'Order notes')}</label>
      <textarea id="note" data-key="note" rows="2" maxlength="${state.limits.note}" ${busy ? 'disabled' : ''}
        placeholder="${t('例：不加蔥、醬料另放', 'e.g. No scallions, sauce on the side')}"></textarea>
    </div>
    <div class="checkout">
      <div class="between"><span>${t('合計', 'Total')} <small>${t(`${count()} 份`, `(${count()})`)}</small></span>
        <strong class="price">${money(total())}</strong></div>
      ${changed() && !blocked() ? `<button class="review-menu" data-act="review">${t('菜單已更新，確認新明細', 'Confirm updated menu & prices')}</button>` : ''}
      <button class="primary" data-act="place" data-key="place" ${busy || !count() || blocked() || changed() ? 'disabled' : ''}>
        ${busy ? t('送單中…', 'Sending…') : blocked() ? stale() : t('送出訂單', 'Place order')}${icon('arrow')}</button>
      <p>${t('試用點餐，不會實際出單或收費', 'Demo only. No real orders or charges.')}</p>
    </div>
  </div>`;
}

function updateDetail() {
  if (!editing) return;
  const {id, qty, index} = editing;
  const dish = food(id);
  const options = dish.flavors.map(({key, extra}) =>
    `<button data-act="flavor" data-key="flavor-${key}" data-id="${key}" aria-pressed="${editing.flavor === key}">
      ${flavor[key]}${extra ? ` +${extra}` : ''}</button>`).join('');
  detail.innerHTML = `<img class="dish-pic" src="${id}.webp" alt="">
    ${closeButton}<div class="detail">
      <h2 id="dish-title">${name(id)}</h2><p>${dishes[id][1]}</p>
      <fieldset><legend>${t('選擇口味', 'Choose a flavor')}</legend>${options}</fieldset>
      <div class="between"><b>${t('數量', 'Quantity')}</b>${stepper(qty, -1, name(id), unavailable(dish))}</div>
      <button class="primary" data-act="save" data-key="save" ${unavailable(dish) || busy ? 'disabled' : ''}>
        ${dish.discontinued ? stopped : dish.soldOut ? sold : index === -1 ? t('加入本桌', 'Add to order') : t('更新餐點', 'Update item')}
        <span>${money(qty * unit(editing))}</span></button>
    </div>`;
}

function timeline(order) {
  const times = [order.createdAt, order.acceptedAt, order.servedAt];
  return `<ol class="timeline">${Object.keys(stages).map((step, index) =>
    `<li class="${times[index] ? 'done' : ''}" ${step === order.status ? 'aria-current="step"' : ''}>
      <span>${times[index] ? icon('check', 15) : index + 1}</span>
      ${step === 'new' ? t('已送單', 'Placed') : stages[step]}
      <time>${times[index] ? date(times[index]) : '—'}</time>
    </li>`).join('')}</ol>`;
}

function orderCard(order, kitchen) {
  const {id, status, table, items, note, total, createdAt} = order;
  const action = status === 'new' ? 'acceptOrder' : 'serveOrder';
  const label = status === 'new' ? t('接單', 'Accept order') : t('完成出餐', 'Mark served');
  return `<article class="ticket ${status}">
    <div class="between">
      <h3>${kitchen ? tableLabel(table) : t('訂單', 'Order')} <span>${ticket(id)}</span></h3>
      <b class="stage">${stages[status]}</b>
    </div>
    <time datetime="${createdAt}">${date(createdAt, true)}</time>
    ${kitchen ? '' : timeline(order)}
    <ul class="ordered">${items.map(item =>
      `<li><b>×${item.qty}</b><span>${safeName(item)} <small>${flavor[item.flavor]}</small></span>
        ${kitchen ? '' : `<span>${money(item.subtotal)}</span>`}</li>`).join('')}</ul>
    ${note ? `<div class="memo"><b>${t('備註', 'Note')}</b> <span data-note="${id}"></span></div>` : ''}
    <div class="between foot"><span>${t('合計', 'Total')}</span><b>${money(total)}</b></div>
    ${order.paidAt ? `<p class="paid">${icon('check', 16)}${t('已結帳', 'Paid')} · ${date(order.paidAt, true)}</p>` : ''}
    ${kitchen && status !== 'served' ? `<button data-act="${action}" data-id="${id}" data-key="order-${id}"
      class="primary" ${busy ? 'disabled' : ''}>${label}${icon(status === 'new' ? 'arrow' : 'check')}</button>` : ''}
  </article>`;
}

function progress() {
  const orders = state.orders.filter(row => row.table === draft.table);
  return `<section class="orders">
    <div class="page-head"><h2>${views.progress}</h2>${tablePicker()}
      <a href="#menu">${icon('plus', 18)}${t('繼續點餐', 'Add dishes')}</a></div>
    ${orders.length ? `<div class="history">${orders.map(row => orderCard(row, false)).join('')}</div>` :
      `<div class="empty blank"><img src="grill.svg" width="180" alt="">
        <h3>${t('這桌還沒有訂單', 'No orders at this table yet')}</h3>
        <p>${t('送單後可在這裡查看進度，也能切換桌號查詢。', 'Place an order to track it here, or choose another table.')}</p>
        <a class="primary" href="#menu">${t('查看菜單', 'Browse menu')}${icon('arrow')}</a></div>`}
  </section>`;
}

function column(status) {
  const property = { new: 'createdAt', cooking: 'acceptedAt', served: 'servedAt' }[status];
  const orders = state.orders.filter(row => row.status === status && !row.paidAt)
    .sort((a, b) => b[property].localeCompare(a[property]));
  return `<section class="lane ${status}">
    <h3>${stages[status]} <span>${orders.length}</span></h3>
    ${orders.length ? orders.map(row => orderCard(row, true)).join('') :
      `<p>${t('目前無訂單', 'No orders here')}</p>`}
  </section>`;
}

function stockList() {
  return `<ul class="stock">${state.menu.map(({id, soldOut, discontinued}) =>
    `<li><img src="${id}.webp" alt="">
      <div><h3>${name(id)}</h3><span class="${soldOut || discontinued ? 'off' : ''}">${discontinued ? stopped : soldOut ? sold : t('供應中', 'Available')}</span></div>
      <button data-act="stock" data-id="${id}" data-key="stock-${id}" ${busy || discontinued ? 'disabled' : ''}
        data-out="${!soldOut}" class="${soldOut ? 'restock' : ''}">
        ${discontinued ? stopped : soldOut ? t('恢復供應', 'Restock') : t('設為售完', 'Mark sold out')}</button>
    </li>`).join('')}</ul>`;
}

function kitchen() {
  const stock = route() === 'stock';
  const out = state.menu.filter(dish => dish.soldOut).length;
  return `<section>
    <div class="page-head">
      <h2>${t('廚房出單', 'Kitchen')}</h2>
      <nav aria-label="${views.kitchen}">
        <a href="#kitchen" ${stock ? '' : 'aria-current="page"'}>${t('訂單看板', 'Tickets')}</a>
        <a href="#stock" ${stock ? 'aria-current="page"' : ''}>${t('餐點供應', 'Availability')}${out ? ` (${out})` : ''}</a>
      </nav>
    </div>
    ${stock ? stockList() : `<div class="board">${Object.keys(stages).map(column).join('')}</div>`}
  </section>`;
}

function keepFocus(render) {
  const active = document.activeElement;
  const {key} = active.dataset;
  const start = active.selectionStart;
  const end = active.selectionEnd;
  const scroll = $('.scroll')?.scrollTop;
  const detailScroll = detail.scrollTop;
  render();
  if (scroll && $('.scroll')) $('.scroll').scrollTop = scroll;
  if (detailScroll && detail.open) detail.scrollTop = detailScroll;
  if (!key) return;
  const next = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
  next?.focus({preventScroll: true});
  if (next && typeof start === 'number') next.setSelectionRange(start, end);
}

function draw() {
  if (!state) return;
  keepFocus(() => {
    const current = route();
    navigation();
    app.innerHTML = inOffice() ? desk.html(state, current, manager(), busy) :
      current === 'menu' ? menu() : current === 'progress' ? progress() : kitchen();
    if (current === 'menu') {
      const host = basket.open ? basket : $('#dock');
      host.innerHTML = receipt();
      host.querySelector('textarea').value = draft.note;
    } else {
      const notes = new Map(state.orders.map(order => [order.id, order.note]));
      app.querySelectorAll('[data-note]').forEach(el => el.textContent = notes.get(Number(el.dataset.note)));
    }
    if (detail.open) updateDetail();
  });
}

function closeDetail() {
  detail.close();
  editing = null;
  detail.replaceChildren();
}
function closeCart() {
  basket.close();
  basket.replaceChildren();
}

function navigate() {
  notice.textContent = '';
  closeDetail();
  closeCart();
  draw();
  app.focus({preventScroll: true});
  window.scrollTo(0, 0);
}

function receive(next, user = demo) {
  const reset = state && (state.session !== next.session || actor.id !== user.id || actor.role !== user.role);
  actor = user;
  state = next;
  if (!draft || reset) draft = restore();
  if (reset) {
    desk = createDesk(draw, send);
    closeDetail();
    closeCart();
    filter = 'all';
  }
  // Reconcile a delivery whose response was lost, including after a reload.
  const delivered = state.orders.find(row => row.requestId === draft.requestId && (!row.customerId || row.customerId === actor.id));
  if (delivered) {
    draft = newDraft(delivered.table);
    closeDetail();
    closeCart();
    if (route() === 'menu') {
      history.replaceState(null, '', '#progress');
      window.scrollTo(0, 0);
    }
    alertUser(t(`訂單 ${ticket(delivered.id)} 已送出`, `Order ${ticket(delivered.id)} placed`));
  }
  save(false);
  draw();
}

const api = connect('ember', receive);
api.ready.catch(() => {
  $('.loading').textContent = t('無法載入菜單，請重新載入。', 'Menu unavailable. Please reload.');
});

async function send(action, payload) {
  if (busy) return;
  const source = document.activeElement.dataset.key;
  busy = true;
  draw();
  let failure;
  try {
    await api.send(action, payload);
    if (action === 'checkout') {
      const receipt = state.lastReceipt ?? state.receipts[0];
      alertUser(t(`結帳完成 · 找零 ${money(receipt.change)}`, `Payment recorded · Change ${money(receipt.change)}`));
    } else if (action === 'updateDish') {
      alertUser(t('已更新菜單', 'Menu updated'));
    } else if (action === 'setSoldOut') {
      alertUser(`${dishName(food(payload.id))} · ${payload.soldOut ? sold : t('已恢復供應', 'Back on the menu')}`);
    } else if (action !== 'placeOrder') {
      const order = state.orders.find(row => row.id === payload.id);
      alertUser(`${tableLabel(order.table)} ${ticket(order.id)} · ${stages[order.status]}`);
    }
  } catch (error) {
    failure = error.message;
  } finally {
    busy = false;
    draw();
    if (failure) alertUser(failure, true);
    if (source && document.activeElement === document.body) {
      const key = action === 'placeOrder' && !failure ? 'nav-progress' : source;
      const resume = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
      (resume || app).focus({ preventScroll: true });
    }
  }
  return !failure;
}

function add({id, flavor, qty, index}) {
  const revision = food(id).revision ?? 0;
  if (unavailable(food(id))) return alertUser(stale(), true);
  const previous = draft.items[index]?.qty || 0;
  const existing = draft.items.find((row, i) => i !== index && row.id === id && row.flavor === flavor);
  if ((existing?.qty || 0) + qty > state.limits.perLine || count() - previous + qty > state.limits.perOrder) {
    return alertUser(limit, true);
  }
  if (existing) {
    existing.qty += qty;
    if (index >= 0) draft.items.splice(index, 1);
  } else if (index < 0) draft.items.push({id, flavor, qty, revision});
  else draft.items[index] = {id, flavor, qty, revision};
  if (detail.open) closeDetail();
  save();
  draw();
  if (index < 0) {
    const line = draft.items.indexOf(existing);
    const item = $(`[data-key="edit-${line < 0 ? draft.items.length - 1 : line}"]`);
    const viewport = $('.scroll');
    if (item && viewport) {
      const bounds = item.getBoundingClientRect();
      const box = viewport.getBoundingClientRect();
      if (bounds.bottom > box.bottom) viewport.scrollTop += bounds.bottom - box.bottom + 8;
      if (bounds.top < box.top) viewport.scrollTop += bounds.top - box.top - 40;
    }
    alertUser(t(`已加入 ${dishName(food(id))} × ${qty}`, `Added ${dishName(food(id))} × ${qty}`));
  }
}

document.addEventListener('click', event => {
  const office = event.target.closest('button[data-counter]');
  if (office && !busy && inOffice()) return desk.click(office, state);
  const button = event.target.closest('button[data-act]');
  if (!button || !state) return;
  const { act, id, out, delta } = button.dataset;
  const index = Number(button.dataset.index);
  if (act === 'close') {
    if (detail.open) closeDetail();
    else { closeCart(); draw(); }
    return;
  }
  if (busy) return;
  switch (act) {
    case 'filter':
      filter = id;
      draw();
      break;
    case 'cart':
      basket.showModal();
      draw();
      $('#basket .close').focus();
      break;
    case 'quick':
      add({id, flavor: food(id).flavors[0].key, qty: 1, index: -1});
      break;
    case 'detail':
    case 'edit':
      editing = act === 'edit' ? {...draft.items[index], index} :
        {id, flavor: food(id).flavors[0].key, qty: 1, index: -1};
      updateDetail();
      detail.showModal();
      break;
    case 'flavor':
      editing.flavor = id;
      keepFocus(updateDetail);
      break;
    case 'step':
      if (index === -1) {
        editing.qty += Number(delta);
        keepFocus(updateDetail);
      } else {
        if (delta === '1' && count() >= state.limits.perOrder) return alertUser(limit, true);
        draft.items[index].qty += Number(delta);
        if (!draft.items[index].qty) draft.items.splice(index, 1);
        save();
        draw();
      }
      break;
    case 'save':
      add(editing);
      break;
    case 'remove':
      draft.items.splice(index, 1);
      save();
      draw();
      break;
    case 'review':
      for (const item of draft.items) item.revision = food(item.id).revision ?? 0;
      save();
      draw();
      break;
    case 'place': {
      if (!count() || blocked() || changed()) return;
      const { requestId, table, items, note } = draft;
      send('placeOrder', {requestId, table, items, note});
      break;
    }
    case 'acceptOrder':
    case 'serveOrder':
      send(act, {id: Number(id)});
      break;
    case 'stock':
      send('setSoldOut', {id, soldOut: out === 'true'});
      break;
  }
});

app.addEventListener('submit', event => {
  event.preventDefault();
  if (!busy && inOffice()) desk.submit(event.target, state, manager());
});
document.addEventListener('input', event => {
  if (inOffice()) desk.input(event.target, state);
  if (event.target.id === 'note') {
    draft.note = event.target.value;
    save();
  }
});
document.addEventListener('change', event => {
  if (event.target.id === 'table') {
    draft.table = Number(event.target.value);
    save();
    draw();
  }
});
detail.addEventListener('cancel', () => { editing = null; });
basket.addEventListener('cancel', event => {
  event.preventDefault();
  closeCart();
  draw();
});
window.addEventListener('hashchange', navigate);
mobile.addEventListener('change', () => {
  if (basket.open && !mobile.matches) {
    closeDetail();
    closeCart();
    draw();
  }
});
