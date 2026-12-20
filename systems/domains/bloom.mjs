import { randomUUID } from 'node:crypto';
import { canArrive, conflict, nowInTaipei, pendingSales, plusDays, serviceById, started, stylists, time, totals, upcoming } from '../public/bloom/schedule.mjs';

const fields = new Map([
  ['book', ['service', 'stylist', 'date', 'start', 'alias']],
  ['block', ['stylist', 'date', 'start', 'end']],
  ['unblock', ['id', 'revision']],
  ['cancel', ['id', 'revision']],
  ['reschedule', ['id', 'revision', 'date', 'start']],
  ['remind', ['id', 'revision']],
  ['checkIn', ['id', 'revision']],
  ['checkout', ['id', 'revision', 'amount', 'method']],
  ['setRate', ['stylist', 'rate']],
  ['settle', ['stylist', 'ids']],
]);

const demo = { role: 'demo', id: 'demo' };
const managers = new Set(['owner', 'demo']);
const staffActions = new Set(['book', 'block', 'unblock', 'cancel', 'reschedule', 'remind', 'checkIn']);
const validActor = actor => typeof actor?.id === 'string' && Boolean(actor.id.trim());
const ownBooking = (e, actor) => Boolean(e.service && e.customerId === actor.id);

function matches(action, payload) {
  const keys = fields.get(action);
  return Boolean(keys && payload && typeof payload === 'object' && !Array.isArray(payload) &&
    keys.length === Object.keys(payload).length && keys.every(key => Object.hasOwn(payload, key)));
}

export function authorize(state, action, payload, actor = demo) {
  if (!validActor(actor) || !matches(action, payload)) return false;
  if (managers.has(actor.role)) return true;
  if (actor.role === 'staff') return staffActions.has(action);
  if (actor.role !== 'guest') return false;
  if (action === 'book') return true;
  return (action === 'cancel' || action === 'reschedule') && state.events.some(e =>
    e.id === payload.id && ownBooking(e, actor) && !e.cancelled && !e.arrived && !e.completed);
}

function publicEntry(e) {
  const result = { id: e.id, revision: e.revision, date: e.date, start: e.start, end: e.end, stylist: e.stylist };
  for (const key of ['service', 'alias', 'cancelled', 'moved', 'arrived', 'completed', 'calendarId']) {
    if (Object.hasOwn(e, key)) result[key] = e[key];
  }
  if (e.service) result.moved = e.moved ?? (e.revision > 1 && !e.reminded && !e.arrived);
  return result;
}

export function project(state, actor = demo) {
  if (!validActor(actor)) return { events: [] };
  if (managers.has(actor.role)) return state;
  if (actor.role === 'staff') {
    return { serial: state.serial, events: state.events.map(e => ({
      ...publicEntry(e), ...(e.memberId && { memberId: e.memberId }), ...(e.reminded && { reminded: e.reminded }),
    })) };
  }
  if (actor.role !== 'guest') return { events: [] };
  // Only owned receipts have IDs. Merge adjacent busy cells so booking boundaries,
  // cancelled bookings, breaks, other customers and sales stay private.
  const events = [], busy = [];
  const now = nowInTaipei();
  let serial = 0;
  for (const e of state.events) {
    if (ownBooking(e, actor)) {
      events.push(publicEntry(e));
      serial = Math.max(serial, e.id);
    } else if (!e.cancelled && (e.date > now.date || (e.date === now.date && e.end > now.minute))) {
      busy.push({ date: e.date, start: e.start, end: e.end, stylist: e.stylist, busy: true });
    }
  }
  busy.sort((a,b) => a.date.localeCompare(b.date) || a.stylist.localeCompare(b.stylist) || a.start - b.start);
  for (const range of busy) {
    const last = events.at(-1);
    if (last?.busy && last.stylist === range.stylist && last.date === range.date && last.end === range.start) {
      last.end = range.end;
    } else events.push(range);
  }
  return { serial, events };
}

function validateAlias(alias) {
  if (typeof alias !== 'string' || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(alias) ||
      !/[\p{L}\p{N}]/u.test(alias) || [...alias.trim()].length > 24) {
    throw new Error('請輸入 1 至 24 字的別名，至少含一個文字或數字。 | Use a nickname of 1–24 characters including a letter or number.');
  }
  return alias.trim();
}

export function seed() {
  const today = nowInTaipei().date;
  const tomorrow = plusDays(today, 1);
  const state = { serial: 97, events: [], rates: { Mina: 45, Ren: 40, Yuki: 42 }, settlements: [] };
  function add(date, stylist, start, service, alias) {
    const end = start + (serviceById(service)?.duration ?? 30);
    const entry = { id: ++state.serial, revision: 1, date, stylist, start, end };
    if (service) Object.assign(entry, { service, alias });
    state.events.push(entry);
  }
  add(plusDays(today, -6), 'Mina', 840, 'cut', '小滿');
  add(plusDays(today, -3), 'Ren', 600, 'color', '杏子');
  add(plusDays(today, -1), 'Yuki', 900, 'care', '小滿');
  for (const e of state.events) {
    e.arrived = e.date + ' ' + time(e.start);
    e.completed = e.date + ' ' + time(e.end);
    e.payment = paymentFor(e, state.rates[e.stylist], 'cash');
  }
  add(today, 'Mina', 600, 'cut', 'Lin');
  add(today, 'Ren', 630, 'color', 'Jamie');
  add(today, 'Yuki', 660, 'care', '竹子');
  add(today, 'Mina', 690, 'cut', '小米');
  add(today, 'Ren', 840, 'cut', 'Ash');
  add(today, 'Mina', 840, 'color', 'Nini');
  add(today, 'Yuki', 900);
  add(today, 'Yuki', 960, 'care', 'Jo');
  add(today, 'Ren', 1020, 'cut', 'Ollie');
  add(tomorrow, 'Mina', 630, 'care', '杏子');
  add(tomorrow, 'Ren', 900, 'color', 'Yuna');
  add(tomorrow, 'Yuki', 870);
  add(tomorrow, 'Yuki', 990, 'cut', '小滿');
  return state;
}

function paymentFor(e, rate, method) {
  const amount = serviceById(e.service).price;
  return { amount, method, rate, share: Math.round(amount * rate / 100) };
}

function settle(state, { stylist, ids }, stamp) {
  const sales = pendingSales(state.events, stylist);
  const selected = Array.isArray(ids) ? new Set(ids) : new Set();
  if (!sales.length || selected.size !== sales.length || selected.size !== ids.length ||
      !sales.every(e => selected.has(e.id))) {
    throw new Error('待結算明細已變動或已結清，請重新核對。 | Review the current unsettled receipts.');
  }
  const batches = state.settlements ??= [];
  const batch = { id: 'S' + (batches.length + 1), stylist, stamp, ids: sales.map(e => e.id), ...totals(sales) };
  batches.push(batch);
  for (const e of sales) e.payment.batch = batch.id;
  return state;
}

export function apply(state, action, payload, actor = demo) {
  if (!authorize(state, action, payload, actor)) {
    throw new Error('無法執行這項操作，請檢查權限及欄位。 | Check permissions and fields.');
  }
  const keys = fields.get(action);
  const now = nowInTaipei();
  const { id, revision, date, start, stylist } = payload;
  const { events } = state;
  const stamp = now.date + ' ' + time(now.minute);
  if (action === 'setRate' || action === 'settle') {
    if (!stylists.includes(stylist)) throw new Error('請選擇設計師。 | Select a stylist.');
    if (action === 'settle') return settle(state, payload, stamp);
    const { rate } = payload;
    if (!Number.isInteger(rate) || rate < 0 || rate > 100) {
      throw new Error('抽成須為 0 至 100 的整數。 | Enter a whole percentage from 0 to 100.');
    }
    if ((state.rates?.[stylist] ?? 40) === rate) throw new Error('抽成沒有變更。 | The rate is unchanged.');
    state.rates = { ...state.rates, [stylist]: rate };
    return state;
  }
  if (keys.includes('start') && !Number.isInteger(start)) {
    throw new Error('請選擇有效的開始時間。 | Choose a valid start time.');
  }
  if (action === 'book' || action === 'block') {
    const entry = { id: state.serial + 1, revision: 1, date, stylist, start };
    if (action === 'book') {
      const service = serviceById(payload.service);
      if (!service) throw new Error('請選擇服務項目。 | Select a service.');
      entry.service = service.id;
      entry.alias = validateAlias(payload.alias);
      entry.end = start + service.duration;
      entry.calendarId = randomUUID();
      if (actor.role === 'guest') {
        entry.customerId = actor.id;
        entry.memberId = events.find(e => ownBooking(e, actor))?.memberId || 'M' + entry.id;
      }
    } else {
      entry.end = payload.end;
    }
    const why = conflict(events, entry, now);
    if (why && actor.role === 'guest') throw new Error('時段無法預約，請重新選取。 | Choose an available time.');
    if (why) throw new Error(why);
    events.push(entry);
    state.serial = entry.id;
    return state;
  }

  const original = events.find(e => e.id === id);
  if (!original || original.cancelled || original.revision !== revision ||
      Boolean(original.service) === (action === 'unblock')) {
    throw new Error('排程已變動或項目不符，請重新選取。 | The schedule has changed or the item does not match. Select it again.');
  }
  if (original.completed || (original.arrived && action !== 'checkout')) {
    throw new Error('已到店或完工，無法重複處理。 | Already checked in or completed.');
  }
  if (action === 'checkIn') {
    if (!canArrive(original, now)) throw new Error('只能為今天的預約辦理到店。 | Only today’s bookings can check in.');
    original.arrived = stamp;
    original.revision++;
    return state;
  }
  if (action === 'checkout') {
    if (!original.arrived || original.payment) throw new Error('請先辦理到店，已收款的預約無法重收。 | Check in first. Payments cannot be repeated.');
    if (payload.amount !== serviceById(original.service).price || !['cash','card','transfer'].includes(payload.method)) {
      throw new Error('請核對應收金額與付款方式。 | Verify the exact amount and payment method.');
    }
    original.payment = paymentFor(original, state.rates?.[original.stylist] ?? 40, payload.method);
    original.completed = stamp;
    original.revision++;
    return state;
  }
  if (action === 'remind') {
    if (!upcoming(original, now) || original.reminded) {
      throw new Error('僅能標記今明兩天尚未提醒的預約。 | Choose an unmarked upcoming visit today or tomorrow.');
    }
    original.reminded = stamp;
    original.revision++;
    return state;
  }
  if (started(original, now)) throw new Error('已開始的時段無法更動。 | This time has already started.');
  if (action === 'unblock') {
    events.splice(events.indexOf(original), 1);
  } else if (action === 'cancel') {
    delete original.reminded;
    original.cancelled = true;
    original.revision++;
  } else {
    if (date === original.date && start === original.start) {
      throw new Error('請選擇不同的時段。 | Select a different time.');
    }
    const candidate = { date, stylist: original.stylist, start, end: start + serviceById(original.service).duration };
    // Check against every OTHER interval before changing the original appointment.
    const why = conflict(events, candidate, now, id);
    if (why && actor.role === 'guest') throw new Error('時段無法預約，請重新選取。 | Choose an available time.');
    if (why) throw new Error(why);
    delete original.reminded;
    Object.assign(original, candidate, { revision: revision + 1, moved: true });
  }
  return state;
}
