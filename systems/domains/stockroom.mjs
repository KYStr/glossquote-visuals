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

export function apply(state, action, payload) {
  const s = structuredClone(state);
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
    case 'purchase':
      fields(payload, 'lot', 'qty', 'due');
      checkDate(payload.due);
      addPurchase(s, payload.lot, payload.qty, payload.due, at);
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
  return allocate(s);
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
  return allocate(s);
}
