import { conflict, nowInTaipei, plusDays, serviceById, started } from '../public/bloom/schedule.mjs';

const fields = new Map([
  ['book', ['service', 'stylist', 'date', 'start', 'alias']],
  ['block', ['stylist', 'date', 'start', 'end']],
  ['unblock', ['id', 'revision']],
  ['cancel', ['id', 'revision']],
  ['reschedule', ['id', 'revision', 'date', 'start']],
]);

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
  const state = { serial: 100, events: [] };
  function add(date, stylist, start, service, alias) {
    const end = start + (serviceById(service)?.duration ?? 30);
    const entry = { id: ++state.serial, revision: 1, date, stylist, start, end };
    if (service) Object.assign(entry, { service, alias });
    state.events.push(entry);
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

export function apply(state, action, payload) {
  const keys = fields.get(action);
  if (!keys || !payload || typeof payload !== 'object' || Array.isArray(payload) ||
      keys.length !== Object.keys(payload).length || !keys.every(key => Object.hasOwn(payload, key))) {
    throw new Error('操作或欄位不正確，請重新確認。 | Check the action and fields.');
  }
  const now = nowInTaipei();
  const { id, revision, date, start, stylist } = payload;
  const { events } = state;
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
    } else {
      entry.end = payload.end;
    }
    const why = conflict(events, entry, now);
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
  if (started(original, now)) throw new Error('已開始的時段無法更動。 | This time has already started.');
  if (action === 'unblock') {
    events.splice(events.indexOf(original), 1);
  } else if (action === 'cancel') {
    original.cancelled = true;
    original.revision++;
  } else {
    if (date === original.date && start === original.start) {
      throw new Error('請選擇不同的時段。 | Select a different time.');
    }
    const candidate = { date, stylist: original.stylist, start, end: start + serviceById(original.service).duration };
    // Check against every OTHER interval before changing the original appointment.
    const why = conflict(events, candidate, now, id);
    if (why) throw new Error(why);
    Object.assign(original, candidate, { revision: revision + 1 });
  }
  return state;
}
