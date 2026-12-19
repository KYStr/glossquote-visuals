import { randomUUID } from 'node:crypto';
import { dates, isOpen, quote, references, times, upcoming } from '../public/sill/plan.mjs';

const demo = { role: 'demo', id: 'demo' };
const fields = ['reference', 'use', 'area', 'level', 'alias', 'slot'];
const target = ['id', 'revision'];
const schema = new Map([
  ['book', fields], ['revise', [...target, ...fields]], ['cancel', target],
  ['confirm', target], ['complete', target],
]);
const validActor = actor => typeof actor?.id === 'string' && actor.id.trim().length > 0;
const manager = actor => actor.role === 'demo' || actor.role === 'owner';
const occupied = booking => booking.status !== 'cancelled';

function getPlan(payload, now) {
  const { reference, use, area, level, slot, alias } = payload;
  if (typeof reference !== 'string' || !Object.hasOwn(references, reference)) {
    throw new Error('請重新選擇參考作品。 | Choose a reference project.');
  }
  const estimate = quote({ use, area, level });
  if (typeof alias !== 'string' || !/^[\p{L}\p{M}\p{N} .·_-]{1,24}$/u.test(alias)
    || !/[\p{L}]/u.test(alias) || /\p{N}{6}/u.test(alias)) {
    throw new Error('請用 1 至 24 字的別名，含至少一個文字，勿填聯絡資料。 | Use a nickname of 1–24 characters with a letter and no contact details.');
  }
  if (typeof slot !== 'string' || !dates(now).some(date => times.some(time => slot === date + 'T' + time))) {
    throw new Error('請選擇明天起三週內的開放時段。 | Choose an available slot within the next three weeks, starting tomorrow.');
  }
  return { reference, use, area, level, slot, alias: alias.trim(), estimate };
}

export function seed() {
  const now = Date.now();
  const calendar = dates(now);
  const examples = [
    ['light', '木子', calendar[1] + 'T14:00', 'pending'],
    ['kiln', 'Mori', calendar[3] + 'T10:30', 'confirmed'],
  ];
  return { bookings: examples.map(([reference, alias, slot, status]) => ({
    id: randomUUID(), revision: 1, customerId: 'example-' + reference, status,
    ...getPlan({ reference, alias, slot, ...references[reference] }, now),
  })) };
}

export function authorize(state, action, payload, actor = demo) {
  const required = schema.get(action);
  if (!validActor(actor) || !required || !payload || typeof payload !== 'object' || Array.isArray(payload)
    || required.length !== Object.keys(payload).length || !required.every(key => Object.hasOwn(payload, key))) return false;
  if (manager(actor)) return true;
  if (actor.role === 'staff') return action === 'confirm' || action === 'complete';
  if (actor.role !== 'guest') return false;
  if (action === 'book') return true;
  return (action === 'revise' || action === 'cancel') &&
    state.bookings.some(b => b.id === payload.id && b.customerId === actor.id);
}

export function project(state, actor = demo) {
  if (!validActor(actor)) return { bookings: [] };
  if (manager(actor)) return state;
  const visible = b => ({
    id: b.id, revision: b.revision, status: b.status, alias: b.alias, reference: b.reference,
    use: b.use, level: b.level, area: b.area, slot: b.slot, estimate: { ...b.estimate },
  });
  if (actor.role === 'staff') return { bookings: state.bookings.map(visible) };
  if (actor.role !== 'guest') return { bookings: [] };
  const now = Date.now();
  return {
    bookings: state.bookings.filter(b => b.customerId === actor.id).map(visible),
    busy: state.bookings.filter(b => b.customerId !== actor.id && occupied(b) && upcoming(b.slot, now))
      .map(b => b.slot).sort(),
  };
}

export function apply(state, action, payload, actor = demo) {
  if (!authorize(state, action, payload, actor)) {
    throw new Error('請確認欄位及操作權限。 | Check your fields and access rights.');
  }
  const now = Date.now();
  const current = action === 'book' ? null : state.bookings.find(b => b.id === payload.id);
  if (action !== 'book' && (!current || current.revision !== payload.revision || !isOpen(current))) {
    throw new Error('紀錄已變更，請重新檢視。 | This booking has changed. Review it again.');
  }
  if (action === 'book' || action === 'revise') {
    if (current && !upcoming(current.slot, now)) throw new Error('初談時間已過。 | This session has started.');
    const plan = getPlan(payload, now);
    if (state.bookings.some(b => b !== current && occupied(b) && b.slot === plan.slot)) {
      throw new Error('此時段已有人預約，請改選。 | That slot is taken. Please choose another.');
    }
    if (!current) {
      state.bookings.unshift({ ...plan, id: randomUUID(), revision: 1, customerId: actor.id, status: 'pending' });
      return state;
    }
    if (fields.every(key => plan[key] === current[key])) {
      throw new Error('內容未變更。 | No changes to save.');
    }
    Object.assign(current, plan, { status: 'pending' });
  } else if (action === 'cancel') {
    if (!upcoming(current.slot, now)) throw new Error('初談時間已過。 | This session has started.');
    current.status = 'cancelled';
  } else if (action === 'confirm' && current.status === 'pending') {
    current.status = 'confirmed';
  } else if (action === 'complete' && current.status === 'confirmed') {
    current.status = 'completed';
  } else {
    throw new Error('請先確認待處理的初談，再標記完成。 | Confirm a pending session before marking it complete.');
  }
  current.revision++;
  return state;
}
