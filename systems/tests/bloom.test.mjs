import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { apply, seed } from '../domains/bloom.mjs';
import { createSystemServer } from '../server.mjs';
import { nowInTaipei, plusDays, serviceById, slots } from '../public/bloom/schedule.mjs';

function setup() {
  const state = seed();
  const date = plusDays(nowInTaipei().date, 2);
  const booking = { service: 'cut', stylist: 'Mina', alias: '小樹', date, start: 600 };
  const reserve = overrides => apply(state, 'book', { ...booking, ...overrides }).events.at(-1);
  const pause = { date, stylist: 'Mina', start: 900, end: 960 };
  return { state, date, booking, reserve, pause };
}
const ref = ({ id, revision }) => ({ id, revision });
function refused(state, action, payload, message) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload), err => {
    assert.equal(err.constructor, Error);
    assert.match(err.message, /[\u4e00-\u9fff].+ \| [a-zA-Z]/);
    if (message) assert.match(err.message, message);
    return true;
  });
  assert.deepEqual(state, before, 'rejected commands must leave all data unchanged');
}

test('the sample salon is serializable and all entries occupy legal, non-overlapping intervals', () => {
  const state = seed();
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.ok(state.events.some(e => e.date === nowInTaipei().date && !e.service));
  assert.equal(new Set(state.events.map(e => e.id)).size, state.events.length);
  for (const item of state.events) {
    const duration = item.service ? serviceById(item.service).duration : 30;
    assert.equal(item.end - item.start, duration);
    const available = slots(state.events, { ...item, duration }, { date: item.date, minute: 0 });
    assert.ok(available.includes(item.start));
  }
});

test('cut, color and care use server-defined durations and accept adjacent bookings', () => {
  const { reserve } = setup();
  const first = reserve({ start: 630, service: 'color', alias: '  Rowan  ' });
  assert.equal(first.alias, 'Rowan');
  assert.equal(first.end, 780);
  const next = reserve({ start: 840, service: 'care' });
  assert.equal(next.end, 930);
  const last = reserve({ start: 930 });
  assert.equal(last.end, 990);
  assert.equal(reserve({ start: 1110 }).end, 1170);
});

test('reject duplicates, both partial overlap directions, enclosing and contained bookings', () => {
  const { reserve, booking, state } = setup();
  reserve({ start: 900, service: 'care' });
  for (const [start, service] of [[900,'care'], [870,'cut'], [960,'cut'], [840,'color'], [930,'cut']]) {
    refused(state, 'book', { ...booking, start, service }, /conflicts/);
  }
  assert.equal(reserve({ start: 900, stylist: 'Yuki' }).end, 960);
  assert.equal(reserve({ start: 900, date: plusDays(booking.date, 1) }).end, 960);
});

test('block, release and rebook protect appointments, boundaries and event types', () => {
  const { state, pause, reserve, booking } = setup();
  const block = apply(state, 'block', pause).events.at(-1);
  refused(state, 'block', pause);
  refused(state, 'block', { ...pause, start: 870, end: 930 });
  refused(state, 'book', { ...booking, start: 840, service:'color' }, /break/);
  refused(state, 'book', { ...booking, start: 930 });
  const before = reserve({ start: 840 });
  reserve({ start: 960 });
  refused(state, 'block', { ...pause, start: 840, end: 870 });
  refused(state, 'cancel', ref(block));
  refused(state, 'reschedule', { ...ref(block), date: pause.date, start: 600 });
  refused(state, 'unblock', ref(before));
  apply(state, 'unblock', ref(block));
  refused(state, 'unblock', ref(block));
  assert.equal(reserve({ start: 900 }).end, 960);
});

test('cancel retains the customer receipt and releases the slot exactly once', () => {
  const { state, date, reserve } = setup();
  const first = reserve();
  const command = ref(first);
  apply(state, 'cancel', command);
  assert.equal(first.cancelled, true);
  refused(state, 'cancel', command);
  refused(state, 'cancel', ref(first));
  refused(state, 'reschedule', { ...ref(first), start: 660, date });
  assert.notEqual(reserve().id, first.id);
});

test('failed moves keep the original, valid moves may overlap themselves and reject stale revisions', () => {
  const { state, reserve, booking, pause, date } = setup();
  const original = reserve({ service: 'care' });
  const version1 = ref(original);
  reserve({ start: 1020 });
  apply(state, 'block', pause);
  for (const start of [600, 720, 840, 900, 960, 1080 + 30]) {
    refused(state, 'reschedule', { ...version1, date, start });
    refused(state, 'book', booking);
  }
  apply(state, 'reschedule', { ...version1, date, start: 630 });
  assert.deepEqual(original, { ...original, start: 630, end: 720, revision: 2 });
  refused(state, 'cancel', version1);
  refused(state, 'reschedule', { ...version1, date, start: 600 });
  const otherDay = plusDays(date, 1);
  apply(state, 'reschedule', { ...ref(original), date: otherDay, start: 840 });
  assert.equal(original.date, otherDay);
  assert.equal(original.end, 930);
  assert.equal(original.stylist, 'Mina');
  assert.equal(original.alias, booking.alias);
  reserve();
});

test('both booking and break commands validate dates, lunch, business hours and grid alignment', () => {
  const { state, pause, booking } = setup();
  const today = nowInTaipei().date;
  for (const date of [plusDays(today, -1), plusDays(today, 31), today.slice(0,4) + '-02-31',
      booking.date + 'T00:00', null, 20, ['today'], '__proto__']) {
    refused(state, 'book', { ...booking, date });
    refused(state, 'block', { ...pause, date });
  }
  for (const start of [570, 601, 660.5, 750, 780, 810, 1140, '600', null, { toString: null }]) {
    refused(state, 'book', { ...booking, start });
  }
  refused(state, 'book', { ...booking, service: 'color', start: 720 });
  for (const [start, end] of [[570,630], [600,600], [690,630], [750,870], [780,810], [905,930],
      [900,'930'], [900,931], [1140,1200]]) {
    refused(state, 'block', { ...pause, start, end });
  }
  apply(state, 'book', { ...booking, date: plusDays(today, 30) });
});

test('malformed input, fake duration and price, unknown commands and wrong references fail safely', () => {
  const { state, booking, reserve } = setup();
  for (const alias of [null, 5, {}, '    ', 'x'.repeat(25), 'a\nb', '🎲', 'a\u200bb']) {
    refused(state, 'book', { ...booking, alias });
  }
  for (const change of [{ stylist:'Lou' }, { service:'__proto__' }, { service:['cut'] },
      { duration: 30 }, { price: 1 }, { id: 123 }, { end: 630 }]) {
    refused(state, 'book', { ...booking, ...change });
  }
  for (const body of [null, undefined, 1, 'cut', [], {}, { ...booking, alias: undefined }]) refused(state, 'book', body);
  for (const name of ['__reset', 'delete', 'constructor']) refused(state, name, booking);
  const first = reserve();
  for (const cmd of [{ id: first.id }, { id: -3, revision: 1 }, { ...ref(first), id: String(first.id) }]) {
    refused(state, 'cancel', cmd);
  }
});

test('Taipei rollover, exact start cutoff and expired appointments use the current clock', t => {
  const day = plusDays(nowInTaipei().date, 2);
  const epoch = Date.parse(day + 'T00:00:00+08:00');
  t.mock.timers.enable({ apis:['Date'], now: epoch - 1 });
  assert.deepEqual(nowInTaipei(), { date: plusDays(day,-1), minute: 1439 });
  t.mock.timers.tick(1);
  assert.deepEqual(nowInTaipei(), { date: day, minute: 0 });
  const { state, booking, pause } = setup();
  t.mock.timers.tick(600 * 60000);
  refused(state, 'book', { ...booking, stylist: 'Yuki', date: day }, /future/);
  refused(state, 'block', { ...pause, start: 600, end: 630, date: day });
  const old = state.events.find(e => e.date === day && e.start === 600);
  refused(state, 'cancel', ref(old));
  refused(state, 'reschedule', { ...ref(old), date: booking.date, start: 1080 });
  t.mock.timers.tick(330 * 60000);
  refused(state, 'book', { ...booking, date: day, start: 840 }, /future/);
  refused(state, 'unblock', ref(state.events.find(e => !e.service)));
});

test('concurrent HTTP writes cannot double-book and failed moves do not advance the saved version', async t => {
  const server = createSystemServer({ databasePath: ':memory:' });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port + '/api/bloom';
  const initial = await fetch(url);
  const cookie = initial.headers.get('set-cookie').split(';')[0];
  const { version } = await initial.json();
  const { booking } = setup();
  const post = (action, payload, version) => fetch(url, {
    method:'POST', headers: { cookie, 'Content-Type':'application/json' },
    body: JSON.stringify({ action, payload, version }),
  });
  const pair = await Promise.all([post('book', booking, version), post('book', booking, version)]);
  assert.deepEqual(pair.map(r => r.status).sort(), [200,409]);
  const result = await pair.find(r => r.ok).json();
  const saved = result.state.events.at(-1);
  assert.equal(saved.alias, booking.alias);
  const rejected = await post('reschedule', { ...ref(saved), date: saved.date, start: 750 }, result.version);
  assert.equal(rejected.status, 422);
  const refreshed = await fetch(url, { headers:{ cookie } });
  assert.deepEqual(await refreshed.json(), result);
});
