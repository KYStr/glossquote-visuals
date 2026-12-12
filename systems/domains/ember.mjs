import { randomUUID } from 'node:crypto';

const limits = { tables: 16, perLine: 12, perOrder: 36, note: 120 };

function dish(id, category, price, ...flavors) {
  return {
    id, category, price, soldOut: false,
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

function placeOrder(state, payload, now) {
  fields(payload, ['requestId', 'table', 'note', 'items']);
  const { requestId, table, note = '', items } = payload;
  check(typeof requestId === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(requestId),
    '訂單識別碼無效。 | Invalid order reference.');
  check(!state.orders.some(order => order.requestId === requestId),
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
    fields(item, ['id', 'flavor', 'qty']);
    const { id, flavor, qty } = item;
    const dish = getDish(state, id);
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
    lines.push({ id, flavor, qty, unitPrice, subtotal: unitPrice * qty });
  }

  state.orders.unshift({
    id: (state.orders[0]?.id ?? 20) + 1, requestId, table, note: note.trim(), items: lines,
    total: lines.reduce((sum, line) => sum + line.subtotal, 0),
    status: 'new', createdAt: now, acceptedAt: null, servedAt: null,
  });
}

export function seed() {
  const state = { session: randomUUID(), limits: { ...limits }, menu: menu(), orders: [] };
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

export function apply(state, action, payload) {
  const now = new Date().toISOString();
  switch (action) {
    case 'placeOrder':
      placeOrder(state, payload, now);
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
