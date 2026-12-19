import { prepareBooks, preferredSupplier } from '../public/stockroom/books.mjs';

// Stock is tracked in whole kilograms. All unit prices are in whole TWD.
const dayMs = 86_400_000;
const localDay = (offset = 0) => new Date(Date.now() + 8 * 3600_000 + offset * dayMs).toISOString().slice(0, 10);

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}

function fields(obj, ...keys) {
  requireThat(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key)),
    '請檢查表單欄位，金額與狀態由系統計算。 | Check the fields. Prices and status are set by the system.');
}

function checkDate(due) {
  requireThat(typeof due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(due)
    && Number.isFinite(Date.parse(due)) && new Date(due).toISOString().startsWith(due)
    && due >= localDay() && due <= localDay(365),
    '請選今天起 365 天內的有效日期。 | Choose a valid date from today through the next 365 days.');
}

function getLot(s, id) {
  const lot = s.lots.find(l => l.id === id);
  requireThat(lot, '找不到該批次，請重新選擇。 | Batch not found. Select a batch again.');
  return lot;
}

function checkQty(qty) {
  requireThat(Number.isSafeInteger(qty) && qty >= 1 && qty <= 9999,
    '每筆數量限 1 至 9,999 公斤的整數。 | Enter a whole number from 1 to 9,999 kg per line.');
}

// Book stock moves only on opening, receipt and dispatch. Reservations are
// projected separately, in submission order, so newer orders cannot jump the queue.
function allocate(s) {
  for (const lot of s.lots) {
    Object.assign(lot, { available: lot.onHand, reserved: 0, short: 0, incoming: 0 });
  }
  for (const po of s.purchases) {
    if (po.status === 'open') getLot(s, po.lot).incoming += po.qty;
  }
  for (const sale of s.sales) {
    if (sale.status === 'shipped') continue;
    sale.status = 'ready';
    for (const item of sale.items) {
      const lot = getLot(s, item.lot);
      item.reserved = Math.min(lot.available, item.qty);
      item.short = item.qty - item.reserved;
      lot.available -= item.reserved;
      lot.reserved += item.reserved;
      lot.short += item.short;
      if (item.short) sale.status = 'short';
    }
  }
  return s;
}

function move(s, lot, delta, ref, at) {
  const balance = lot.onHand + delta;
  requireThat(Number.isSafeInteger(balance) && balance >= 0,
    '現有庫存不足，請先補貨。 | Insufficient stock. Receive more before shipping.');
  lot.onHand = balance;
  s.moves.push({ ref, lot: lot.id, delta, balance, at });
}

function addSale(s, customer, due, items, at) {
  const lines = items.map(({ lot, qty }) => {
    checkQty(qty);
    return { lot, qty, price: getLot(s, lot).price };
  });
  const total = lines.reduce((sum, line) => sum + line.qty * line.price, 0);
  const id = 'SO-' + (2041 + s.sales.length);
  s.sales.push({ id, customer, due, items: lines, total, at, status: 'open' });
  allocate(s);
  return id;
}

function addPurchase(s, lotId, qty, due, at) {
  const { cost } = getLot(s, lotId);
  checkQty(qty);
  const id = 'PO-' + (1031 + s.purchases.length);
  s.purchases.push({ id, lot: lotId, qty, cost, total: qty * cost, at, due, status: 'open' });
  return id;
}

function receive(s, id, at) {
  const po = s.purchases.find(p => p.id === id);
  requireThat(po, '查無採購單。 | Purchase order not found.');
  requireThat(po.status === 'open', '該單已入庫，不能重複收貨。 | This purchase has already been received.');
  move(s, getLot(s, po.lot), po.qty, po.id, at);
  po.status = 'received';
  po.closed = at;
}

function ship(s, id, at) {
  const sale = s.sales.find(o => o.id === id);
  requireThat(sale, '查無銷貨單。 | Sales order not found.');
  requireThat(sale.status !== 'shipped', '該單已出貨，不能重複出貨。 | This order has already shipped.');
  allocate(s);
  requireThat(sale.status === 'ready', '尚有缺貨批次，請先完成補貨入庫。 | Receive the missing stock before shipping.');
  for (const item of sale.items) {
    move(s, getLot(s, item.lot), -item.qty, id, at);
    item.reserved = 0;
  }
  sale.status = 'shipped';
  sale.closed = at;
}

const demo = { role: 'demo', id: 'demo' };
const operational = ['sale', 'purchase', 'ship', 'receive'];
const management = ['addSupplier', 'editSupplier', 'settle'];

export function authorize(state, action, payload, actor = demo) {
  if (actor?.role === 'staff') return operational.includes(action);
  if (actor?.role === 'demo' || actor?.role === 'owner') return operational.includes(action) || management.includes(action);
  return false;
}

function pick(row, keys) {
  return Object.fromEntries(keys.map(k => [k, row[k]]).filter(([, v]) => v !== undefined));
}

export function project(state, actor = demo) {
  if (actor?.role === 'owner' || actor?.role === 'demo') return prepareBooks(structuredClone(state));
  if (actor?.role !== 'staff') return {};
  const s = prepareBooks(structuredClone(state), false);
  // Daily order prices are needed for order entry. Never send journals, cash
  // balances, settlement references or operator IDs to the warehouse.
  return {
    customers: s.customers,
    lots: s.lots.map(l => pick(l, ['id', 'name', 'method', 'vendor', 'supplier', 'price', 'cost', 'safety', 'onHand',
      'available', 'short', 'reserved', 'incoming'])),
    suppliers: s.suppliers.map(v => pick(v, ['id', 'name', 'contact', 'active'])),
    sales: s.sales.map(o => ({ ...pick(o, ['id', 'customer', 'due', 'total', 'at', 'status', 'closed']),
      items: o.items.map(i => pick(i, ['lot', 'qty', 'price', 'reserved', 'short'])) })),
    purchases: s.purchases.map(p => pick(p, ['id', 'lot', 'qty', 'cost', 'total', 'at', 'due', 'status', 'closed', 'vendor', 'supplier'])),
    moves: s.moves.map(m => pick(m, ['ref', 'lot', 'delta', 'balance', 'at'])),
  };
}

function updateSupplier(s, action, payload) {
  const edit = action === 'editSupplier';
  fields(payload, 'name', 'contact', 'terms', ...(edit ? ['id', 'revision', 'active'] : []));
  const { name, contact, terms, id, revision, active } = payload;
  const valid = x => typeof x === 'string' && x.trim().length && x.length <= 48 && !/[\p{Cc}\p{Cf}]/u.test(x);
  requireThat(valid(name) && (contact === '' || valid(contact)),
    '請輸入 1 至 48 字的供應商名稱，聯絡別名可留白。 | Enter a supplier name of 1–48 characters. The contact alias is optional.');
  requireThat(Number.isInteger(terms) && terms >= 0 && terms <= 180,
    '帳期請填 0 到 180 的整數。 | Terms must be 0–180 whole days.');
  const current = edit && s.suppliers.find(v => v.id === id);
  requireThat(!edit || (current && current.revision === revision && typeof active === 'boolean'),
    '名冊已變動，請重新開啟供應商資料。 | Directory changed. Reopen the supplier.');
  const key = x => x.normalize('NFKC').trim().toLowerCase();
  requireThat(!s.suppliers.some(v => v !== current && v.name.some(n => key(n) === key(name))),
    '供應商名稱已存在，請使用其他別名。 | This supplier already exists. Choose another alias.');
  const names = current && current.name.includes(name.trim()) ? current.name : [name.trim(), name.trim()];
  const data = { name: names, contact: contact.trim(), terms };
  if (!edit) {
    s.suppliers.push({ id: 'V-' + (101 + s.suppliers.length), ...data, active: true, revision: 1 });
    return;
  }
  requireThat(active || s.suppliers.some(v => v.id !== id && v.active),
    '請至少保留一家可下單的供應商。 | Keep at least one supplier active.');
  Object.assign(current, data, { active, revision: revision + 1 });
  for (const l of s.lots) if (l.supplier === id) l.vendor = [...names];
}

function settle(s, payload, actor, at) {
  fields(payload, 'id', 'amount', 'method', 'expectedPaid');
  const { id, amount, method, expectedPaid } = payload;
  const account = s.accounts.find(a => a.id === id);
  requireThat(account, '僅已入庫或已出貨單據可核銷。 | Only received or shipped orders can be settled.');
  requireThat(account.balance > 0, '此單已結清，請勿重複核銷。 | This account has already been settled.');
  requireThat(expectedPaid === account.paid, '已核銷金額有變，請重新開啟單據核對。 | Payments changed. Reopen and review the balance.');
  requireThat(Number.isSafeInteger(amount) && amount > 0 && amount <= account.balance,
    '請輸入正整數，金額不可超過未結餘額。 | Enter a positive whole amount within the balance.');
  requireThat(['transfer', 'cash', 'check'].includes(method), '請選擇有效的收付方式。 | Select a valid payment method.');
  account.paid += amount;
  account.balance -= amount;
  s.payments.push({ id: 'TX-' + (1001 + s.payments.length), ref: id, amount, method, at, by: actor.id });
}

export function apply(state, action, payload, actor = demo) {
  requireThat(authorize(state, action, payload, actor), '無權執行此操作。 | This action is not permitted.');
  const s = prepareBooks(structuredClone(state));
  const at = new Date().toISOString();
  switch (action) {
    case 'sale': {
      fields(payload, 'customer', 'due', 'items');
      const { customer, due, items } = payload;
      requireThat(typeof customer === 'string' && customer.trim().length > 0 && customer.length <= 48
        && !/[\p{Cc}\p{Cf}]/u.test(customer), '請填寫 1 至 48 字的客戶別名。 | Enter a customer alias of 1–48 characters.');
      checkDate(due);
      requireThat(Array.isArray(items) && items.length >= 1 && items.length <= s.lots.length,
        '請至少選擇一個有效批次。 | Select at least one valid batch.');
      for (const item of items) fields(item, 'lot', 'qty');
      requireThat(new Set(items.map(i => i.lot)).size === items.length,
        '同批次請合併數量。 | Combine quantities for the same batch.');
      addSale(s, customer.trim(), due, items, at);
      break;
    }
    case 'purchase': {
      const selected = Object.hasOwn(payload ?? {}, 'supplier');
      fields(payload, 'lot', 'qty', 'due', ...(selected ? ['supplier'] : []));
      checkDate(payload.due);
      const l = getLot(s, payload.lot);
      const supplier = selected ? s.suppliers.find(v => v.id === payload.supplier) : preferredSupplier(s, l);
      requireThat(supplier?.active, '請選擇啟用中的供應商。 | Select an active supplier.');
      addPurchase(s, payload.lot, payload.qty, payload.due, at);
      Object.assign(s.purchases.at(-1), { supplier: supplier.id, vendor: [...supplier.name], terms: supplier.terms });
      break;
    }
    case 'addSupplier':
    case 'editSupplier':
      updateSupplier(s, action, payload);
      break;
    case 'settle':
      settle(s, payload, actor, at);
      break;
    case 'ship':
    case 'receive':
      fields(payload, 'id');
      if (action === 'ship') ship(s, payload.id, at);
      else receive(s, payload.id, at);
      break;
    default:
      throw new Error('不支援此操作。 | Unsupported action.');
  }
  return prepareBooks(allocate(s));
}

export function seed() {
  const customers = [
    ['森序咖啡', 'Grove Coffee'], ['日嶼烘焙', 'Sun Isle Roasters'], ['拾光咖啡所', 'Lumen Coffee'],
    ['北岸製造', 'North Shore'], ['山角小室', 'Hillcorner'], ['暮色商行', 'Dusk Supply'],
    ['小徑咖啡', 'Trail Coffee'], ['港邊食堂', 'Harbor Kitchen'],
  ];
  const africa = ['原野咖啡貿易', 'Field Coffee Trading'];
  const latin = ['青岬生豆', 'Cape Green Coffee'];
  const asia = ['島川洋行', 'Island River Trading'];
  const catalog = [
    ['ET-042', '衣索比亞 耶加雪菲', 'Ethiopia Yirgacheffe', '水洗', 'Washed', africa, 380, 620, 30, 12],
    ['CO-018', '哥倫比亞 薇拉', 'Colombia Huila', '水洗', 'Washed', latin, 295, 480, 25, 45],
    ['BR-036', '巴西 喜拉朵', 'Brazil Cerrado', '日曬', 'Natural', latin, 220, 390, 50, 156],
    ['GT-021', '瓜地馬拉 安提瓜', 'Guatemala Antigua', '水洗', 'Washed', latin, 340, 560, 40, 56],
    ['ET-039', '衣索比亞 古吉', 'Ethiopia Guji', '日曬', 'Natural', africa, 420, 680, 20, 4],
    ['KE-015', '肯亞 涅里 AA', 'Kenya Nyeri AA', '水洗', 'Washed', africa, 460, 720, 20, 56],
    ['ID-008', '印尼 曼特寧', 'Indonesia Mandheling', '濕剝', 'Wet-hulled', asia, 320, 540, 30, 72],
    ['CR-024', '哥斯大黎加 塔拉珠', 'Costa Rica Tarrazú', '蜜處理', 'Honey', latin, 375, 590, 25, 68],
  ];
  const lots = catalog.map(([id, zh, en, process, method, vendor, cost, price, safety]) =>
    ({ id, name: [zh, en], method: [process, method], vendor, cost, price, safety, onHand: 0 }));
  const s = { customers, lots, sales: [], purchases: [], moves: [] };
  const ago = days => new Date(Date.now() - dayMs * days).toISOString();
  const item = (n, qty) => ({ lot: lots[n].id, qty });
  catalog.forEach((row, i) => move(s, lots[i], row.at(-1), 'OPEN', ago(14)));
  const first = addPurchase(s, lots[2].id, 26, localDay(-6), ago(10));
  const second = addPurchase(s, lots[3].id, 40, localDay(-3), ago(8));
  receive(s, first, ago(6));
  const a = addSale(s, customers[6][0], localDay(-4), [item(2, 14), item(6, 8)], ago(5));
  ship(s, a, ago(4));
  receive(s, second, ago(3));
  const b = addSale(s, customers[7][0], localDay(-1), [item(7, 12)], ago(2));
  ship(s, b, ago(1));
  addSale(s, customers[5][0], localDay(3), [item(5, 12)], ago(.95));
  addSale(s, customers[4][0], localDay(2), [item(4, 10)], ago(.87));
  addSale(s, customers[3][0], localDay(2), [item(3, 32)], ago(.73));
  addSale(s, customers[2][0], localDay(1), [item(1, 27)], ago(.65));
  addSale(s, customers[1][0], localDay(), [item(2, 36)], ago(.24));
  addSale(s, customers[0][0], localDay(), [item(0, 24)], ago(.14));
  addPurchase(s, lots[1].id, 50, localDay(2), ago(.11));
  addPurchase(s, lots[4].id, 30, localDay(), ago(.08));
  prepareBooks(allocate(s));
  s.suppliers.forEach((v, i) => { v.contact = ['Ren', 'Milo', 'Kay'][i]; });
  settle(s, { id: first, amount: s.purchases[0].total, expectedPaid: 0, method: 'transfer' }, demo, ago(5));
  settle(s, { id: a, amount: 4000, expectedPaid: 0, method: 'cash' }, demo, ago(2));
  return s;
}
