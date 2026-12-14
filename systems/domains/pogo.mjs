import { flavors, quote, nicknamePattern } from '../public/pogo/range.mjs';

const demo = { role: 'demo', id: 'demo' };
const localTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
const now = () => localTime.format(new Date());
const validActor = actor => typeof actor?.id === 'string' && actor.id.length > 0;
const isManager = actor => actor.role === 'demo' || actor.role === 'owner';
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function exact(value, names) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
}
const invalid = '請確認箱型、口味和欄位。 | Check the box size, flavors and fields.';
const denied = '無權執行這項操作。 | This action is not available.';
const stale = '訂單已變動，請重新核對。 | The order changed. Review it again.';

export function authorize(state, action, payload, actor = demo) {
  if (!validActor(actor)) return false;
  const customer = isManager(actor) || actor.role === 'guest';
  if (action === 'place') return customer;
  if (action === 'revise' || action === 'cancel') {
    return customer && state.orders.some(o => o.id === payload?.id && o.buyer === actor.id);
  }
  if (action === 'pick' || action === 'ship') return isManager(actor) || actor.role === 'staff';
  return false;
}

export function project(state, actor = demo) {
  check(validActor(actor), denied);
  if (isManager(actor)) return state;
  check(actor.role === 'staff' || actor.role === 'guest', denied);
  const orders = state.orders.filter(o => actor.role === 'staff' || o.buyer === actor.id)
    .map(({ id, revision, size, mix, nickname, status, created, changed, subtotal, shipping, total }) => {
      const visible = { id, revision, size, mix: { ...mix }, nickname, status, created, changed };
      if (actor.role === 'guest') Object.assign(visible, { subtotal, shipping, total });
      return visible;
    });
  return { stock: { ...state.stock }, orders };
}

function readBox({ size, mix, nickname }) {
  check((size === 6 || size === 12) && exact(mix, flavors), invalid);
  check(flavors.every(k => Number.isInteger(mix[k]) && mix[k] >= 0 && mix[k] <= size) &&
    flavors.reduce((n, k) => n + mix[k], 0) === size,
    '請剛好裝滿一箱。 | Fill exactly one box.');
  check(typeof nickname === 'string' && nickname.length <= 80 && nicknamePattern.test(nickname.trim()),
    '暱稱限 1 至 20 字，以文字或數字開頭。 | Use a nickname of 1–20 characters starting with a letter or number.');
  return { size, mix: { ...mix }, nickname: nickname.trim(), ...quote(size) };
}

// Compute every balance first. A failed substitution must preserve the entire old reservation.
function reserve(state, next, previous) {
  const stock = {};
  for (const key of flavors) {
    stock[key] = state.stock[key] + (previous?.[key] ?? 0) - (next?.[key] ?? 0);
    check(stock[key] >= 0, '所選口味庫存不足，請調整數量。 | Not enough stock. Adjust your mix.');
  }
  state.stock = stock;
}

export function apply(state, action, payload, actor = demo) {
  check(authorize(state, action, payload, actor), denied);
  if (action === 'place') {
    check(exact(payload, ['size', 'mix', 'nickname', 'requestId']), invalid);
    const { requestId } = payload;
    check(typeof requestId === 'string' && /^[A-Za-z0-9_-]{12,64}$/.test(requestId), invalid);
    check(!state.orders.some(o => o.buyer === actor.id && o.requestId === requestId),
      '這一箱已送出，請查看我的訂單。 | Already submitted. Check My orders.');
    const box = readBox(payload);
    const time = now();
    reserve(state, box.mix);
    state.orders.unshift({
      id: 'PG-' + state.next++, buyer: actor.id, requestId, ...box,
      created: time, changed: time, revision: 1, status: 'placed'
    });
    return state;
  }

  const fields = ['id', 'revision'];
  if (action === 'revise') fields.push('size', 'mix', 'nickname');
  check(exact(payload, fields) && typeof payload.id === 'string', invalid);
  const order = state.orders.find(o => o.id === payload.id);
  check(order && payload.revision === order.revision, stale);
  check(order.status === (action === 'ship' ? 'picked' : 'placed'),
    '請確認揀貨及出貨進度。 | Check the current packing status.');
  if (action === 'revise') {
    const box = readBox(payload);
    check(box.nickname !== order.nickname || flavors.some(k => box.mix[k] !== order.mix[k]),
      '這一箱沒有變更。 | This box is unchanged.');
    reserve(state, box.mix, order.mix);
    Object.assign(order, box);
  } else if (action === 'cancel') {
    reserve(state, null, order.mix);
    order.status = 'cancelled';
  } else if (action === 'pick') {
    order.status = 'picked';
  } else if (action === 'ship') {
    order.status = 'shipped';
  }
  order.revision++;
  order.changed = now();
  return state;
}

export function seed() {
  const state = { stock: { mandarin: 72, lime: 66, guava: 60 }, orders: [], next: 3101 };
  for (const [nickname, mandarin, lime, guava, status] of [
    ['Momo', 2, 2, 2, 'shipped'], ['浪花', 3, 5, 4, 'picked'], ['Kiki', 4, 0, 2, 'placed']
  ]) {
    apply(state, 'place', {
      size: mandarin + lime + guava, mix: { mandarin, lime, guava }, nickname,
      requestId: 'sample-order-' + state.next
    }, { id: 'sample-' + state.next, role: 'guest' });
    const order = state.orders[0];
    if (status !== 'placed') apply(state, 'pick', { id: order.id, revision: 1 });
    if (status === 'shipped') apply(state, 'ship', { id: order.id, revision: 2 });
  }
  return state;
}
