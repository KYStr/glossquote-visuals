import { randomUUID } from 'node:crypto';

const limits = { tables: 16, perLine: 12, perOrder: 36, note: 120 };

function dish(id, category, price, ...flavors) {
  return {
    id, category, price, soldOut: false, discontinued: false, revision: 0,
    flavors: flavors.map(([key, extra = 0]) => ({ key, extra })),
  };
}

function menu() {
  return [
    dish('moriawase', 'grill', 320, ['house'], ['salt'], ['spicy']),
    dish('gyudon', 'bowl', 180, ['house'], ['light'], ['spicy']),
    dish('tsukune', 'grill', 140, ['tare'], ['salt'], ['spicy']),
    dish('gyoza', 'side', 90, ['soy'], ['chili'], ['plain']),
    dish('aspara', 'grill', 120, ['pepper'], ['salt'], ['spicy']),
    dish('unagi', 'bowl', 360, ['tare'], ['light'], ['peppercorn']),
    dish('karaage', 'side', 150, ['lemon'], ['chili'], ['mayo', 15]),
    dish('ramen', 'bowl', 220, ['house'], ['light'], ['spicy']),
    dish('edamame', 'side', 70, ['salt'], ['garlic'], ['spicy']),
    dish('matcha', 'drink', 95, ['less'], ['none'], ['sweet']),
  ];
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function fields(value, allowed) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => allowed.includes(key)),
  '請檢查輸入欄位。 | Check the submitted fields.');
}

function getDish(state, id) {
  const item = state.menu.find(entry => entry.id === id);
  check(item, '找不到這道料理。 | Dish not found.');
  return item;
}

const demo = {role: 'demo', id: 'demo'};
const permissions = {
  guest: ['placeOrder'],
  staff: ['acceptOrder', 'serveOrder', 'setSoldOut', 'checkout'],
};

export function authorize(state, action, payload, actor = demo) {
  if (!actor || typeof actor.id !== 'string' || !actor.id.trim() || actor.id.length > 128) return false;
  if (actor.role === 'owner' || actor.role === 'demo') {
    return action === 'updateDish' || [...permissions.guest, ...permissions.staff].includes(action);
  }
  return (actor.role === 'staff' || actor.role === 'guest') && permissions[actor.role].includes(action);
}

export function project(state, actor = demo) {
  if (actor?.role === 'demo' || actor?.role === 'owner') return state;
  const guest = actor?.role === 'guest';
  check(authorize(state, guest ? 'placeOrder' : 'checkout', {}, actor),
    '無法讀取這個工作區。 | Access denied.');
  const orders = state.orders
    .filter(row => guest ? row.customerId === actor.id && row.customerRole === 'guest' : !row.paidAt)
    .map(({id, requestId, table, note, items, total, status, createdAt, acceptedAt, servedAt, paidAt}) => ({
      id, table, note, items, total, status, createdAt, acceptedAt, servedAt,
      ...(guest ? {requestId, paidAt: paidAt ?? null} : {}),
    }));
  const visible = {session: state.session, limits: state.limits, menu: state.menu, orders};
  // Only the last transaction by this cashier, never the daily ledger.
  if (!guest) {
    const last = state.receipts?.find(row => row.cashierId === actor.id);
    if (last) {
      const {id, table, orderIds, total, tendered, change, paidAt} = last;
      visible.lastReceipt = {id, table, orderIds, total, tendered, change, paidAt};
    }
  }
  return structuredClone(visible);
}

function updateDish(state, payload) {
  fields(payload, ['id', 'name', 'nameEn', 'price', 'discontinued', 'revision']);
  const item = getDish(state, payload.id);
  const revision = item.revision ?? 0;
  if (Object.hasOwn(payload, 'revision')) {
    check(payload.revision === revision, '品項已更新，請重新開啟編輯。 | Reopen this dish to review recent changes.');
  }
  const patch = {};
  for (const key of ['name', 'nameEn']) {
    if (!Object.hasOwn(payload, key)) continue;
    const value = payload[key];
    check(typeof value === 'string' && value.trim() && value.length <= (key === 'name' ? 24 : 48) &&
      value.isWellFormed() && !/[\x00-\x1f\x7f]/u.test(value),
    '請輸入品名，中文限 24 字，英文限 48 字。 | Enter a name, up to 24 Chinese or 48 English characters.');
    patch[key] = value.trim();
  }
  if (Object.hasOwn(payload, 'price')) {
    check(Number.isSafeInteger(payload.price) && payload.price >= 1 && payload.price <= 9999,
      '價格限 1 至 9,999 元整數。 | Enter a whole price from 1 to 9,999.');
    patch.price = payload.price;
  }
  if (Object.hasOwn(payload, 'discontinued')) {
    check(typeof payload.discontinued === 'boolean', '請確認停售設定。 | Check the sale setting.');
    patch.discontinued = payload.discontinued;
  }
  check(Object.keys(patch).some(key => patch[key] !== item[key]),
    '尚未修改品項。 | No menu changes to save.');
  Object.assign(item, patch, {revision: revision + 1});
}

function checkout(state, payload, actor, now) {
  fields(payload, ['table', 'orderIds', 'tendered']);
  const {table, orderIds, tendered} = payload;
  check(Number.isInteger(table) && table >= 1 && table <= limits.tables,
    '請選擇有效桌號。 | Select a valid table.');
  const open = state.orders.filter(row => row.table === table && !row.paidAt);
  check(open.length && Array.isArray(orderIds) && orderIds.length === open.length &&
    open.every(row => orderIds.includes(row.id)),
  '已結帳或帳單已變更，請核對桌況。 | Already paid or the bill changed. Review this table.');
  check(open.every(row => row.status === 'served'),
    '請等本桌全部出餐再結帳。 | Serve all orders at this table before checkout.');
  const total = open.reduce((sum, row) => sum + row.items.reduce(
    (n, line) => n + line.qty * line.unitPrice, 0), 0);
  check(Number.isSafeInteger(tendered) && tendered >= total && tendered <= 99999999,
    '實收不足或無效，請輸入足額整數。 | Enter a whole cash amount that covers the bill.');
  const receipts = state.receipts ??= [];
  const id = (receipts[0]?.id ?? 0) + 1;
  receipts.unshift({
    id, table, orderIds: open.map(row => row.id), total, tendered, change: tendered - total,
    paidAt: now, cashierId: actor.id,
  });
  for (const row of open) Object.assign(row, {paidAt: now, receiptId: id});
}

function placeOrder(state, payload, now, actor = demo) {
  fields(payload, ['requestId', 'table', 'note', 'items']);
  const { requestId, table, note = '', items } = payload;
  check(typeof requestId === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(requestId),
    '訂單識別碼無效。 | Invalid order reference.');
  check(!state.orders.some(order => order.requestId === requestId && (order.customerId ?? demo.id) === actor.id),
    '已收到這筆訂單，請查看出餐進度。 | Order already received. Check your order status.');
  check(Number.isInteger(table) && table >= 1 && table <= limits.tables,
    '請選擇有效桌號。 | Select a valid table.');
  check(typeof note === 'string' && note.length <= limits.note && note.isWellFormed() &&
    !/[\x00-\x08\x0b-\x1f\x7f]/u.test(note),
    '備註限 120 字，請移除特殊控制字元。 | Use up to 120 characters without control codes.');
  check(Array.isArray(items) && items.length >= 1 && items.length <= limits.perOrder,
    '請點選 1 到 36 份餐點。 | Order between 1 and 36 portions.');

  let portions = 0;
  const lines = [];
  for (const item of items) {
    fields(item, ['id', 'flavor', 'qty', 'revision']);
    const { id, flavor, qty } = item;
    const dish = getDish(state, id);
    check(!dish.discontinued, '餐點已停售，請從明細移除。 | Remove discontinued dishes.');
    check(!Object.hasOwn(item, 'revision') || item.revision === (dish.revision ?? 0),
      '菜單已變更，請核對最新價格。 | Menu changed. Review current prices.');
    check(!dish.soldOut, '餐點已售完，請從明細移除後再送出。 | Remove sold-out dishes before ordering.');
    const option = dish.flavors.find(entry => entry.key === flavor);
    check(option, '請重新選擇口味。 | Choose a valid flavor.');
    check(Number.isInteger(qty) && qty > 0 && qty <= limits.perLine,
      '每種口味限 1 到 12 份。 | Choose 1 to 12 portions of each flavor.');
    check(!lines.some(line => line.id === id && line.flavor === flavor),
      '同一料理與口味請合併數量。 | Combine identical dishes and flavors.');
    portions += qty;
    check(portions <= limits.perOrder, '每筆訂單限 36 份。 | Maximum 36 portions per order.');
    const unitPrice = dish.price + option.extra;
    lines.push({ id, flavor, qty, unitPrice, subtotal: unitPrice * qty,
      ...(dish.name && {name: dish.name}), ...(dish.nameEn && {nameEn: dish.nameEn}),
    });
  }

  state.orders.unshift({
    id: (state.orders[0]?.id ?? 20) + 1, requestId, customerId: actor.id, customerRole: actor.role, table, note: note.trim(), items: lines,
    total: lines.reduce((sum, line) => sum + line.subtotal, 0),
    status: 'new', createdAt: now, acceptedAt: null, servedAt: null,
  });
}

export function seed() {
  const state = { session: randomUUID(), limits: { ...limits }, menu: menu(), orders: [], receipts: [] };
  const now = Date.now();
  const earlier = minutes => new Date(now - minutes * 60000).toISOString();
  const sample = (table, minutes, items) => placeOrder(state, {
    table, requestId: randomUUID(), items: items.map(([id, flavor, qty]) => ({ id, flavor, qty })),
  }, earlier(minutes));

  sample(3, 22, [['unagi', 'light', 1], ['matcha', 'none', 1]]);
  Object.assign(state.orders[0], { status: 'served', acceptedAt: earlier(21), servedAt: earlier(9) });
  sample(11, 8, [['moriawase', 'salt', 1], ['gyoza', 'chili', 2], ['edamame', 'garlic', 1]]);
  Object.assign(state.orders[0], { status: 'cooking', acceptedAt: earlier(7) });
  sample(6, 2, [['gyudon', 'house', 2], ['karaage', 'mayo', 1]]);
  return state;
}

export function apply(state, action, payload, actor = demo) {
  check(authorize(state, action, payload, actor), '無權執行此操作。 | Action not permitted.');
  const now = new Date().toISOString();
  switch (action) {
    case 'placeOrder':
      placeOrder(state, payload, now, actor);
      break;
    case 'checkout':
      checkout(state, payload, actor, now);
      break;
    case 'updateDish':
      updateDish(state, payload);
      break;
    case 'acceptOrder':
    case 'serveOrder': {
      fields(payload, ['id']);
      const order = state.orders.find(entry => entry.id === payload.id);
      check(order, '找不到這張訂單。 | Order not found.');
      const accept = action === 'acceptOrder';
      check(order.status === (accept ? 'new' : 'cooking'),
        '訂單狀態已變更，請確認出餐進度。 | Order status changed. Check its progress.');
      order.status = accept ? 'cooking' : 'served';
      order[accept ? 'acceptedAt' : 'servedAt'] = now;
      break;
    }
    case 'setSoldOut': {
      fields(payload, ['id', 'soldOut']);
      const item = getDish(state, payload.id);
      check(!item.discontinued, '此品項已停售，請聯絡負責人。 | Discontinued. Contact the owner.');
      check(typeof payload.soldOut === 'boolean', '請指定供應狀態。 | Specify availability.');
      check(item.soldOut !== payload.soldOut, '供應狀態已更新。 | Availability is already up to date.');
      item.soldOut = payload.soldOut;
      break;
    }
    default:
      throw new Error('無此操作。 | Unknown action.');
  }
  return state;
}
