import { connect, lang } from '../client.mjs';
import { flavors, quote, nicknamePattern } from './range.mjs';

const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const en = lang === 'en';
const t = (zh, english) => en ? english : zh;
const money = n => 'NT$' + n.toLocaleString('en-US');
const cans = n => t(n + ' 罐', n + (n === 1 ? ' can' : ' cans'));
const item = key => $('[data-item="' + key + '"]');
const nameOf = key => item(key).querySelector('h3').textContent;
const builder = $('#builder');
const nickname = $('#nickname');
const desk = $('#desk');
const confirmBox = $('#confirm');
const notice = $('.notice');

if (en) {
  document.title = 'POGO Fruit Soda | Build a Mixed Box';
  const description = 'Mix 330 mL cans of Mandarin, Salted Lime and Pink Guava. Six cans from NT$390, free shipping on twelve.';
  const url = $('link[hreflang="en"]').href;
  $('link[rel="canonical"]').href = url;
  $('meta[name="description"]').content = description;
  $('meta[property="og:title"]').content = document.title;
  $('meta[property="og:description"]').content = description;
  $('meta[property="og:url"]').content = url;
  $('meta[property="og:locale"]').content = 'en_US';
  $('meta[property="og:image:alt"]').content = 'POGO Mandarin fruit soda';
  for (const el of all('[data-en]')) el.textContent = el.dataset.en;
  for (const el of all('[data-label]')) el.setAttribute('aria-label', el.dataset.label);
  for (const el of all('[data-alt]')) el.alt = el.dataset.alt;
  Object.assign($('.language'), { href:'./', hreflang:'zh-Hant', lang:'zh-Hant', textContent:'繁中' });
  $('#portfolio').href = '/?lang=en';
  nickname.placeholder = 'e.g. Sandy';
  $('#flavor-en').hidden = true;
}

let featured = 0;
function showFlavor(index) {
  featured = (index + flavors.length) % flavors.length;
  const key = flavors[featured];
  const info = item(key);
  const image = $('#hero-image');
  $('.hero').dataset.flavor = key;
  $('meta[name="theme-color"]').content = ['#ffca3e', '#c9ed64', '#ffaac1'][featured];
  image.src = info.querySelector('img').src;
  image.alt = info.querySelector('img').alt + t(' 果汁氣泡飲與鮮果切片', ' soda and sliced fruit');
  $('#current-name').textContent = nameOf(key);
  $('#flavor-en').textContent = info.querySelector('h3').dataset.en.toUpperCase();
  $('#current-taste').textContent = info.querySelector('.taste').textContent;
  $('#slide-index').textContent = '0' + (featured + 1);
  for (const btn of all('[data-choice]')) btn.setAttribute('aria-pressed', btn.dataset.choice === key);
}
function visit(section, target) {
  if (target) target.focus({ preventScroll: true });
  section.scrollIntoView({ block:'start' });
}
for (const btn of all('[data-choice]')) btn.onclick = () => showFlavor(flavors.indexOf(btn.dataset.choice));
for (const btn of all('[data-view]')) {
  btn.hidden = false;
  btn.onclick = () => {
    showFlavor(flavors.indexOf(btn.dataset.view));
    visit($('#top'), $('[data-choice="' + btn.dataset.view + '"]'));
  };
}
$('.prev').onclick = () => showFlavor(featured - 1);
$('.next').onclick = () => showFlavor(featured + 1);
$('.switcher').hidden = false;
showFlavor(0);

// The draft lives outside server state so a refresh never retypes a customer's box.
const emptyMix = () => Object.fromEntries(flavors.map(k => [k, 0]));
const newKey = () => [...crypto.getRandomValues(new Uint32Array(4))].map(n => n.toString(16).padStart(8, '0')).join('');
let state, actor, size = 6, mix = emptyMix(), requestId = newKey();
let edit = null, savedDraft = null, busy = false, packing = false, filter = 'active';
const count = () => flavors.reduce((sum, key) => sum + mix[key], 0);
const available = key => state.stock[key] + (edit?.mix[key] ?? 0);
const orderRef = order => ({ id: order.id, revision: order.revision });
const mine = () => actor.role === 'guest' ? state.orders : state.orders.filter(o => o.buyer === actor.id);
const staleEdit = () => edit && !mine().some(o => o.id === edit.id && o.revision === edit.revision && o.status === 'placed');
const stockError = t('庫存不足，請減少超量的口味。', 'A flavor is short on stock. Reduce its quantity.');
const editError = t('這張訂單已變動。請結束修改，重新查看我的訂單。', 'This order changed. Exit edit mode and check My orders.');
const feedback = message => { $('#feedback').textContent = message; };

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function button(text, action, className = 'link') {
  const el = element('button', text, className);
  el.type = 'button';
  el.onclick = action;
  return el;
}
function slot(key) {
  const box = element('span', undefined, key ? 'slot filled ' + key : 'slot');
  if (key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 42 58');
    // All marks are built from local static SVG geometry.
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', 'M9 3h24v2l4 5v39l-4 5H9l-4-5V10l4-5Z');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('stroke', '#142797');
    path.setAttribute('stroke-width', '1.7');
    const mark = document.createElementNS(svg.namespaceURI, 'use');
    mark.setAttribute('href', '#wordmark');
    mark.setAttribute('width', '39');
    mark.setAttribute('height', '15');
    mark.setAttribute('transform', 'translate(13.5 48) rotate(-90)');
    mark.setAttribute('color', '#142797');
    svg.append(path, mark);
    box.append(svg);
  }
  return box;
}
function paintBox(message = '') {
  if (!state || actor.role === 'staff') return;
  const remaining = size - count();
  const shortage = flavors.some(key => mix[key] > available(key));
  const stale = staleEdit();
  $('#editing').hidden = !edit;
  if (edit) $('#editing b').textContent = t('修改訂單 ', 'Editing ') + edit.id;
  for (const btn of all('[data-size]')) btn.setAttribute('aria-pressed', Number(btn.dataset.size) === size);
  for (const row of all('[data-row]')) {
    const key = row.dataset.row;
    row.querySelector('output').textContent = mix[key];
    row.querySelector('small').textContent = t('可選 ' + cans(available(key)), available(key) + ' available');
    row.querySelector('[data-step="-1"]').disabled = mix[key] <= 0;
    row.querySelector('[data-step="1"]').disabled = remaining <= 0 || mix[key] >= available(key);
  }
  const filled = flavors.flatMap(key => Array(mix[key]).fill(key));
  $('#crate').replaceChildren(...Array.from({length:Math.max(size, count())}, (_, i) => slot(filled[i])));
  $('#remaining').textContent = remaining > 0 ? t('還差 ' + cans(remaining), cans(remaining) + ' to go') :
    remaining < 0 ? t('請減少 ' + cans(-remaining), 'Remove ' + cans(-remaining)) : t('一箱裝滿了！', 'Box complete!');
  $('#count').textContent = count() + ' / ' + size;
  const price = quote(size);
  $('#subtotal').textContent = money(price.subtotal);
  $('#shipping').textContent = price.shipping ? money(price.shipping) : t('免運', 'Free');
  $('#total').textContent = money(price.total);
  $('button[type="submit"] span').textContent = edit ? t('儲存修改', 'Save changes') : t('送出訂單', 'Submit order');
  $('button[type="submit"]').disabled = busy || remaining !== 0 || shortage || !!stale;
  feedback(stale ? editError : shortage ? stockError : message);
}
function change(key, delta) {
  if (busy) return;
  if (delta > 0 && count() >= size) return paintBox(t('箱子已滿，請減少一罐或改選大箱。', 'Box full. Remove a can or choose a larger box.'));
  if (mix[key] + delta > available(key)) return paintBox(stockError);
  mix[key] = Math.max(0, mix[key] + delta);
  paintBox();
}
for (const btn of all('[data-size]')) btn.onclick = () => {
  if (busy) return;
  size = Number(btn.dataset.size);
  paintBox();
};
for (const btn of all('[data-step]')) btn.onclick = () => change(btn.closest('[data-row]').dataset.row, Number(btn.dataset.step));
for (const btn of all('[data-add]')) btn.onclick = () => {
  change(btn.dataset.add, 1);
  visit($('#mix'), $('#mix-heading'));
};
$('#clear').onclick = () => {
  if (busy) return;
  mix = emptyMix();
  paintBox();
};
$('#balance').onclick = () => {
  if (busy) return;
  const next = emptyMix();
  let left = size;
  while (left > 0) {
    const open = flavors.filter(k => next[k] < available(k));
    if (!open.length) return paintBox(t('庫存不夠裝滿這一箱。', 'Not enough stock for this box.'));
    for (const key of open) {
      next[key]++;
      if (!--left) break;
    }
  }
  mix = next;
  paintBox();
};
function startEdit(order) {
  if (busy) return;
  savedDraft ??= { size, mix, nickname:nickname.value };
  edit = order;
  mix = { ...order.mix };
  size = order.size;
  nickname.value = order.nickname;
  paintBox();
  desk.close();
  visit($('#mix'), $('#mix-heading'));
}
function endEdit() {
  if (savedDraft) {
    ({size, mix} = savedDraft);
    nickname.value = savedDraft.nickname;
    edit = savedDraft = null;
  }
  paintBox();
}
$('#exit-edit').onclick = () => { if (!busy) endEdit(); };

const labels = {
  placed:t('待揀貨', 'Awaiting picking'), picked:t('已揀貨', 'Picked'),
  shipped:t('已出貨', 'Shipped'), cancelled:t('已取消', 'Cancelled')
};
const actions = {
  pick:t('確認揀貨', 'Mark picked'), ship:t('確認出貨', 'Mark shipped'),
  cancel:t('取消訂單', 'Cancel order')
};
function download(o) {
  const lines = [
    'POGO ' + t('汽島・本箱口味單', '· Box contents'),
    o.id + '   ' + labels[o.status],
    t('訂購時間 ', 'Placed ') + o.created + ' (UTC+8)',
    t('更新時間 ', 'Updated ') + o.changed + ' (UTC+8)',
    t('暱稱 ', 'Nickname ') + o.nickname,
    '', '330 mL × ' + o.size,
    ...flavors.map(k => nameOf(k) + ' × ' + o.mix[k]),
    '', t('商品金額 ', 'Box price ') + money(o.subtotal),
    t('運費 ', 'Shipping ') + money(o.shipping), t('合計 ', 'Total ') + money(o.total),
    '', $('#demo').textContent
  ];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\r\n')], {type:'text/plain;charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = 'POGO-' + o.id + '.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function report(text, success = false) {
  notice.textContent = text;
  notice.classList.toggle('success', success);
}
function openDesk(staffMode, message = '') {
  if ((staffMode && actor.role === 'guest') || (!staffMode && actor.role === 'staff')) return;
  packing = staffMode;
  filter = 'active';
  report(message, true);
  renderDesk();
  if (!desk.open) desk.showModal();
  desk.scrollTop = 0;
}
function requestChange(action, order) {
  if (busy) return;
  $('#confirm-title').textContent = actions[action] + t('？', '?');
  const reason = {
    cancel:t('取消後，所有罐數都會退回庫存。','All cans will return to stock.'),
    pick:t('揀貨後，顧客將無法修改或取消。','Customers cannot change or cancel a picked order.'),
    ship:t('確認箱內口味後，將記錄為已出貨。僅供試用。','Verify the mix. This marks the demo box as shipped.')
  };
  $('#confirm p').textContent = order.id + ' · ' + order.nickname + ' · ' + cans(order.size) + ' — ' + reason[action];
  const ok = $('#confirm .cta');
  ok.textContent = actions[action];
  ok.onclick = async () => {
    if (busy) return;
    busy = true;
    confirmBox.close();
    report(t('處理中…','Saving…'));
    try {
      await api.send(action, orderRef(order));
      if (action === 'cancel' && edit?.id === order.id) endEdit();
      const updated = state.orders.find(o => o.id === order.id);
      report(order.id + ' · ' + labels[updated.status], true);
    } catch (error) {
      report(error.message);
    } finally {
      busy = false;
      paintBox();
      desk.scrollTop = 0;
    }
  };
  confirmBox.showModal();
}
function orderCard(o) {
  const card = element('article', undefined, 'record');
  card.dataset.status = o.status;
  card.dataset.id = o.id;
  const top = element('div', undefined, 'order-title');
  top.append(element('h3', o.id + ' · ' + o.nickname), element('strong', labels[o.status]));
  const meta = element('p', undefined, 'order-meta');
  meta.append(element('span', o.changed + ' (UTC+8)'), element('b', '330 mL × ' + o.size));
  const contents = element('div', undefined, 'ordered-mix');
  for (const key of flavors) {
    if (!o.mix[key]) continue;
    const row = element('span', nameOf(key) + ' × ' + o.mix[key], key);
    row.prepend($('[data-choice="' + key + '"] svg').cloneNode(true));
    contents.append(row);
  }
  card.append(top, meta, contents);
  const controls = element('div', undefined, 'actions');
  if (packing) {
    const action = o.status === 'placed' ? 'pick' : o.status === 'picked' ? 'ship' : null;
    if (action) controls.append(button(actions[action], () => requestChange(action, o), 'cta'));
  } else {
    card.append(element('p', t('合計 ', 'Total ') + money(o.total) + t('（含運費 ', ' (shipping ') + money(o.shipping) + t('）', ')')));
    if (o.status === 'placed') {
      controls.append(button(t('修改這箱', 'Edit box'), () => startEdit(o), 'cta'),
        button(actions.cancel, () => requestChange('cancel', o)));
    }
    controls.append(button(t('下載口味單', 'Download mix'), () => download(o)));
  }
  if (controls.childElementCount) card.append(controls);
  return card;
}
function renderDesk() {
  $('#desk-title').textContent = packing ? t('店員出貨台', 'Staff desk') : t('我的訂單', 'My orders');
  const stock = $('#stock');
  const filters = $('#filters');
  filters.hidden = stock.hidden = !packing;
  let list = packing ? state.orders : mine();
  if (packing) {
    stock.replaceChildren(element('b', t('現有庫存', 'In stock')),
      ...flavors.map(key => element('span', nameOf(key) + ' ' + state.stock[key])));
    const views = {
      active: [t('待處理', 'To do'), o => ['placed', 'picked'].includes(o.status)],
      shipped: [labels.shipped, o => o.status === 'shipped'],
      cancelled: [labels.cancelled, o => o.status === 'cancelled']
    };
    filters.replaceChildren(...Object.entries(views).map(([key, [text, matches]]) => {
      const el = button(text + ' (' + list.filter(matches).length + ')', () => {
        filter = key;
        report('');
        renderDesk();
        $('#filters [aria-pressed=true]').focus();
      });
      el.setAttribute('aria-pressed', key === filter);
      return el;
    }));
    list = list.filter(views[filter][1]);
  }
  const records = $('#records');
  if (list.length) records.replaceChildren(...list.map(orderCard));
  else {
    const empty = element('div', undefined, 'empty');
    empty.append(element('p', packing ? t('這裡目前沒有訂單。', 'No orders here.') : t('還沒配過一箱。', 'No orders yet.')));
    if (!packing) empty.append(button(t('配一箱', 'Build a box'), () => {
      desk.close();
      visit($('#mix'), $('#mix-heading'));
    }, 'cta'));
    records.replaceChildren(empty);
  }
}
for (const el of all('.close')) el.onclick = () => el.closest('dialog').close();
for (const el of all('#orders,#mine')) el.onclick = () => openDesk(actor.role === 'staff');
$('#packing').onclick = () => openDesk(true);
builder.onsubmit = async event => {
  event.preventDefault();
  if (busy || !state || count() !== size || staleEdit() || actor.role === 'staff') return;
  const alias = nickname.value.trim();
  if (!nicknamePattern.test(alias)) {
    feedback(t('暱稱限 1 至 20 字，以文字或數字開頭。', 'Use 1–20 characters starting with a letter or number.'));
    nickname.focus();
    return;
  }
  busy = true;
  nickname.readOnly = true;
  const revising = edit;
  paintBox(t('送出中…', 'Saving…'));
  try {
    const box = { size, mix, nickname:alias };
    if (revising) {
      await api.send('revise', { ...box, ...orderRef(revising) });
      endEdit();
    } else {
      await api.send('place', { ...box, requestId });
      mix = emptyMix();
      nickname.value = '';
      requestId = newKey();
    }
    const id = revising?.id ?? mine()[0].id;
    openDesk(false, id + (revising ? t(' 已更新', ' updated') : t(' 已送出，揀貨前可修改或取消。', ' placed. Edit or cancel before picking.')));
  } catch (error) {
    feedback(error.message);
  } finally {
    busy = false;
    nickname.readOnly = false;
    paintBox($('#feedback').textContent.replace(t('送出中…', 'Saving…'), ''));
  }
};
$('#loading').hidden = false;
const api = connect('pogo', (next, who = { role:'demo', id:'demo' }) => {
  const first = !actor;
  actor = who;
  state = next;
  const staff = actor.role === 'staff';
  if (first) {
    $('#loading').hidden = true;
    $('#orders').hidden = false;
    $('#mine').hidden = staff;
    $('#packing').hidden = actor.role === 'guest';
    $('#mix').hidden = staff;
    builder.hidden = staff;
    for (const btn of all('[data-add]')) btn.hidden = staff;
    if (staff) {
      $('#orders').textContent = t('店員出貨台', 'Staff desk');
      $('.offer>span').hidden = true;
      for (const link of all('.build-link')) {
        if (link.classList.contains('wide')) link.hidden = true;
        else {
          link.querySelector('span').textContent = t('店員出貨台', 'Staff desk');
          link.href = '#packing';
          link.onclick = event => { event.preventDefault(); openDesk(true); };
        }
      }
      openDesk(true);
    }
  }
  paintBox();
  if (desk.open && !(first && staff)) renderDesk();
});
api.ready.catch(() => {
  $('#loading').textContent = t('暫時無法載入庫存，請重新整理。', 'Cannot load stock. Please reload.');
});
