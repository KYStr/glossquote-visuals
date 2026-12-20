import { t, number, ticket, date, money, icon, originals, escapeText, safeName, stages, flavor } from './menu.mjs';

const dayOf = value => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(value));
const tableLabel = n => t(`${number(n)} 桌`, `Table ${number(n)}`);
const tabs = {
  register: t('桌況與收銀', 'Tables & till'),
  manage: t('菜單管理', 'Edit menu'),
  report: t('營收日報', 'Daily sales'),
};
const paid = t('已結帳', 'Paid');
const due = t('應收', 'Due');
const cash = t('實收現金', 'Cash received');
const refund = t('找零', 'Change');
const localOnly = t('試用收銀，僅記錄現金，不會實際扣款。', 'Demo cash record only. No money moves.');
const idle = t('空桌', 'Free');
const ready = t('可結帳', 'Ready to pay');
const signature = rows => rows.map(row => row.id).join(',');
const sum = rows => rows.reduce((n, row) => n + row.total, 0);
function sales(state) {
  return state.receipts ?? (state.lastReceipt ? [state.lastReceipt] : []);
}

function orderSummary(order) {
  return `<div class="check-order">
    <div class="between"><b>${ticket(order.id)} · ${date(order.createdAt)}</b><span>${stages[order.status]}</span></div>
    ${order.items.map(item => `<div class="between"><span>${safeName(item)} <small>${flavor[item.flavor]}</small> × ${item.qty}</span>
      <b>${money(item.subtotal)}</b></div>`).join('')}
  </div>`;
}

function receiptSummary(entry) {
  return `<div class="cash-record">
    <strong>${icon('check', 18)} ${tableLabel(entry.table)} · ${paid} ${money(entry.total)}</strong>
    <p>${entry.orderIds.map(ticket).join(' / ')} · ${date(entry.paidAt, true)}</p>
    <div class="between"><span>${cash} ${money(entry.tendered)}</span><b>${refund} ${money(entry.change)}</b></div>
    <button data-counter="receipt" data-id="${entry.id}">${icon('bill', 17)}${t('下載收款紀錄', 'Download record')}</button>
  </div>`;
}

function download(entry) {
  const body = [
    '炭町 SUMIMACHI', localOnly, `${dayOf(entry.paidAt)} ${date(entry.paidAt)} (Asia/Taipei)`,
    tableLabel(entry.table), entry.orderIds.map(ticket).join(' / '),
    `${paid} ${money(entry.total)}`, `${cash} ${money(entry.tendered)}`, `${refund} ${money(entry.change)}`,
  ].join('\r\n');
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob(['\uFEFF', body], {type: 'text/plain;charset=utf-8'}));
  anchor.download = `sumimachi-${dayOf(entry.paidAt)}-${entry.id}.txt`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
}

function tables(state) {
  const rows = Array.from({length: state.limits.tables}, (_, i) => ({table: i + 1, orders: []}));
  for (const order of state.orders) {
    if (!order.paidAt) rows[order.table - 1].orders.push(order);
  }
  return rows.map(({table, orders}) => ({
    table, orders, total: sum(orders),
    status: !orders.length ? 'free' : orders.every(row => row.status === 'served') ? 'ready' : 'open',
  }));
}

function changeLine(value, total) {
  const amount = /^\d{1,8}$/.test(value) ? Number(value) : 0;
  const ok = amount >= total;
  const text = ok ? money(amount - total) : !value ? '—' : t(`尚差 ${money(total - amount)}`, `${money(total - amount)} short`);
  return {ok, text};
}

function bill(row, till, saved, busy) {
  const {table, orders, status, total} = row;
  const head = `<div class="between"><h3>${tableLabel(table)}</h3><span class="status-${status}">${status === 'ready' ? ready : status === 'free' ? idle : t('用餐中', 'Dining')}</span></div>`;
  if (!orders.length) {
    return `${head}${saved?.table === table ? receiptSummary(saved) :
      `<div class="empty"><img src="grill.svg" width="140" alt="">${t('本桌沒有未結訂單', 'No open orders here')}</div>`}`;
  }
  const changed = till.value && till.signature !== signature(orders);
  const result = changeLine(till.value, total);
  return `${head}${orders.map(orderSummary).join('')}
    <div class="between bill-total"><b>${due}</b><strong class="price">${money(total)}</strong></div>
    ${status !== 'ready' ? `<p>${t('本桌全部出餐後即可結帳。', 'Serve every order to enable payment.')}</p>
      <a class="primary" href="#kitchen">${t('查看廚房', 'Open kitchen')} ${icon('arrow')}</a>` : `
      <form id="cash-form">
        <label>${cash} (NT$)
          <input required autocomplete="off" inputmode="numeric" id="tendered" data-key="tendered"
            pattern="[0-9]{1,8}" maxlength="8" placeholder="${total}" value="${escapeText(till.value)}" ${busy ? 'disabled' : ''}>
        </label>
        <div class="cash-presets">${[...new Set([total, Math.ceil(total / 500) * 500, Math.ceil(total / 1000) * 1000])].map(value =>
          `<button type="button" data-counter="amount" data-id="${value}">${value === total ? t('剛好', 'Exact') : money(value)}</button>`).join('')}
        </div>
        <div class="between"><strong>${refund}</strong><output id="change" for="tendered">${result.text}</output></div>
        <p id="bill-changed" ${changed ? '' : 'hidden'}>${t('帳單已變動，請核對後重新輸入現金。', 'Bill changed. Check it and re-enter the cash amount.')}</p>
        <button class="primary" data-key="pay" data-act="checkout" type="submit" ${busy || changed || !result.ok ? 'disabled' : ''}>${t('確認結帳', 'Confirm payment')}${icon('check')}</button>
      </form>`}`;
}

function register(state, desk, busy) {
  const rows = tables(state);
  const row = rows.find(r => r.table === desk.table) ?? rows.find(r => r.status === 'ready')
    ?? rows.find(r => r.orders.length) ?? rows[0];
  desk.table = row.table;
  const saved = sales(state)[0];
  const labels = {free: idle, ready, open: t('用餐中', 'Dining')};
  return `<div class="counter-grid">
    <section class="floor">
      <div class="between section-title"><h3>${t('內用桌況', 'Dining room')}</h3>
      <span>${ready} · ${rows.filter(r => r.status === 'ready').length}</span></div>
      <div class="tables">${rows.map(({table, total, status, orders}) =>
        `<button data-counter="table" data-key="table-${table}" data-id="${table}" class="seat status-${status}" aria-pressed="${row.table === table}">
          <strong>${number(table)}</strong><span>${labels[status]}</span>
          <small>${orders.length ? money(total) : '—'}</small>
        </button>`).join('')}</div>
      ${saved && (saved.table !== row.table || row.orders.length) ?
        `<details class="recent"><summary>${t('最近一筆收款', 'Latest payment')} · ${tableLabel(saved.table)} · ${money(saved.total)}</summary>${receiptSummary(saved)}</details>` : ''}
    </section>
    <section class="counter-paper" id="bill" tabindex="-1">
      ${bill(row, desk.till, saved, busy)}<small>${localOnly}</small>
    </section>
  </div>`;
}

function editor(state, desk, busy) {
  const item = state.menu.find(dish => dish.id === desk.selected) ?? state.menu[0];
  const [zh, english] = originals[item.id];
  const form = desk.form ??= {
    id: item.id, revision: item.revision ?? 0, name: item.name ?? zh, nameEn: item.nameEn ?? english,
    price: String(item.price), discontinued: !!item.discontinued,
  };
  const changed = form.revision !== (item.revision ?? 0);
  return `<div class="counter-grid editor">
    <ul class="catalog">${state.menu.map(dish => `<li>
      <button data-counter="dish" data-id="${dish.id}" data-key="dish-${dish.id}" aria-pressed="${dish.id === item.id}">
        <img src="${dish.id}.webp" alt=""><span>${safeName(dish)}
          <small>${dish.discontinued ? t('已停售', 'Discontinued') : dish.soldOut ? t('已售完', 'Sold out') : t('供應中', 'Available')}</small></span>
        <b>${money(dish.price)}</b>${icon('pen', 17)}
      </button></li>`).join('')}</ul>
    <form id="edit-form" class="counter-paper" tabindex="-1">
      <h3>${t('編輯品項', 'Edit dish')}</h3>
      <label>${t('中文品名', 'Chinese name')}<input name="name" data-key="name" maxlength="24" required value="${escapeText(form.name)}"></label>
      <label>${t('英文品名', 'English name')}<input name="nameEn" data-key="nameEn" maxlength="48" required value="${escapeText(form.nameEn)}"></label>
      <label>${t('單價', 'Unit price')} (NT$)<input data-key="price" name="price" required inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" value="${escapeText(form.price)}"></label>
      <label class="stop-sale"><input data-key="discontinued" name="discontinued" type="checkbox" ${form.discontinued ? 'checked' : ''}>${t('停售這道餐點', 'Discontinue this dish')}</label>
      <p>${t('只影響新訂單。暫時售完請在廚房調整。', 'Affects new orders only. Temporary sell-outs are managed in the kitchen.')}</p>
      ${changed ? `<p class="off">${t('另有新版本，請重新讀取後編輯。', 'Newer version available. Reload before editing.')}</p>` : ''}
      <button type="submit" class="primary" data-key="save-dish" data-act="updateDish" ${changed || busy ? 'disabled' : ''}>
        ${t('儲存品項', 'Save dish')}${icon('check')}</button>
      <button type="button" data-counter="reload">${t('重新讀取品項', 'Reload dish')}</button>
    </form>
  </div>`;
}

function report(state, selected) {
  const today = dayOf(Date.now());
  const days = [...new Set([today, ...sales(state).map(row => dayOf(row.paidAt))])];
  const day = days.includes(selected) ? selected : today;
  const ledger = sales(state).filter(row => dayOf(row.paidAt) === day);
  const byId = new Map(state.orders.map(row => [row.id, row]));
  const ranking = new Map();
  for (const receipt of ledger) {
    for (const id of receipt.orderIds) {
      for (const item of byId.get(id).items) {
        const row = ranking.get(item.id) ?? {item, qty: 0, total: 0};
        row.qty += item.qty;
        row.total += item.subtotal;
        ranking.set(item.id, row);
      }
    }
  }
  const sorted = [...ranking.values()].sort((a,b) => b.qty - a.qty || b.total - a.total);
  return `<div class="report-head"><div>
    <label>${t('營業日', 'Business day')} · ${t('台北時間', 'Taipei time')}
      <select id="day" data-key="day">${days.map(d => `<option ${day === d ? 'selected' : ''} value="${d}">${d}</option>`).join('')}</select>
    </label></div>
    <div><small>${t('日營收', 'Daily sales')}</small><strong>${money(sum(ledger))}</strong></div>
    <div><small>${t('已結帳', 'Payments')}</small><strong>${ledger.length}</strong></div>
    <div><small>${t('售出份數', 'Portions')}</small><strong>${sorted.reduce((n,r) => n + r.qty, 0)}</strong></div>
  </div>
  ${!ledger.length ? `<div class="blank empty"><h3>${t('本日尚無收款', 'No payments yet today')}</h3>
    <p>${t('完成結帳後，排行會依售出份數更新。', 'Paid orders appear here, ranked by portions sold.')}</p>
    <a href="#register">${t('前往收銀', 'Open till')}${icon('arrow')}</a></div>` :
    `<div class="sales-grid"><section><h3>${t('熱銷排行', 'Bestsellers')}</h3>
      <ol>${sorted.map(({item, qty, total}, i) => `<li><b>${number(i+1)}</b>
        <img src="${item.id}.webp" alt=""><span>${safeName(item)}</span><b>×${qty}</b><strong>${money(total)}</strong></li>`).join('')}</ol>
    </section><section><h3>${t('收款明細', 'Payments')}</h3>
      ${ledger.map(row => `<details><summary>${date(row.paidAt)} · ${tableLabel(row.table)} · ${money(row.total)}</summary>
        ${row.orderIds.map(id => orderSummary(byId.get(id))).join('')}${receiptSummary(row)}</details>`).join('')}
    </section></div>`}`;
}

export function createDesk(draw, send) {
  const desk = {table: null, till: {value: ''}, form: null, selected: null, day: null};
  return {
    html(state, current, owner, busy) {
      return `<section class="counter">
        <div class="page-head"><h2>${owner ? t('店務後台', 'Back office') : tabs.register}</h2>
          ${owner ? `<nav>${Object.entries(tabs).map(([key, label]) =>
            `<a href="#${key}" ${current === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>` : ''}
        </div>
        ${owner && current === 'manage' ? editor(state, desk, busy) :
          owner && current === 'report' ? report(state, desk.day) : register(state, desk, busy)}
      </section>`;
    },
    click(button, state) {
      const {counter, id} = button.dataset;
      if (counter === 'receipt') return download(sales(state).find(row => row.id === Number(id)));
      if (counter === 'amount') {
        const field = document.querySelector('#tendered');
        field.value = id;
        field.dispatchEvent(new Event('input', {bubbles: true}));
        return;
      }
      if (counter === 'table' && desk.table !== Number(id)) {
        desk.table = Number(id);
        desk.till = {value: ''};
      }
      if (counter === 'reload' || counter === 'dish' && desk.form?.id !== id) {
        if (id) desk.selected = id;
        desk.form = null;
      }
      draw();
      if (matchMedia('(max-width: 800px)').matches) {
        const panel = document.querySelector('.counter-paper');
        panel?.focus({preventScroll: true});
        panel?.scrollIntoView({block: 'start'});
      }
    },
    input(field, state) {
      if (field.id === 'day') {
        desk.day = field.value;
        draw();
      } else if (field.form?.id === 'edit-form') {
        desk.form[field.name] = field.type === 'checkbox' ? field.checked : field.value;
      } else if (field.id === 'tendered') {
        const row = tables(state)[desk.table - 1];
        desk.till = {value: field.value, signature: signature(row.orders)};
        const result = changeLine(field.value, row.total);
        document.querySelector('#change').textContent = result.text;
        document.querySelector('#bill-changed').hidden = true;
        document.querySelector('[data-act=checkout]').disabled = !result.ok;
      }
    },
    async submit(form, state, owner) {
      if (form.id === 'edit-form' && owner) {
        const editing = desk.form;
        if (await send('updateDish', {...editing, price: Number(editing.price)}) && desk.form === editing) {
          desk.form = null;
          draw();
        }
      } else if (form.id === 'cash-form') {
        const row = tables(state)[desk.table - 1];
        if (desk.till.signature !== signature(row.orders)) return;
        if (await send('checkout', {
          table: row.table, orderIds: row.orders.map(order => order.id), tendered: Number(desk.till.value),
        })) desk.till = {value: ''};
      }
    },
  };
}
