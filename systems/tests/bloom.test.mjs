import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { calendarText } from '../public/bloom/calendar.mjs';
import { apply, authorize, project, seed } from '../domains/bloom.mjs';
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
function refused(state, action, payload, message, actor) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload, actor), err => {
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

const owner = { role:'owner', id:'o' };
const staff = { role:'staff', id:'s' };
const alice = { role:'guest', id:'a' };
const bob = { role:'guest', id:'b' };
const todayEntry = state => state.events.find(e => e.date === nowInTaipei().date && e.service);

test('authorize is a strict allowlist, including when called outside the shared HTTP guard', () => {
  const { state, booking, pause } = setup();
  const active = todayEntry(state);
  for (const actor of [null, {}, { role:'guest' }, { role:'guest', id:'' }, { role:'admin', id:'xx' }]) {
    assert.equal(authorize(state, 'book', booking, actor), false);
    assert.deepEqual(project(state, actor), { events:[] });
    refused(state, 'book', booking, null, actor);
  }
  for (const actor of [staff, alice, owner]) {
    assert.equal(authorize(state,'book',booking,actor), true);
    for (const key of ['__reset','__proto__','constructor','delete','adjustPayment']) {
      assert.equal(authorize(state,key,{},actor),false);
    }
    assert.equal(authorize(state,'book',{ ...booking, customerId: 'forged' },actor),false);
  }
  assert.equal(authorize(state,'block',pause,staff),true);
  assert.equal(authorize(state,'checkIn',ref(active),staff),true);
  for (const [action, payload] of [
    ['block', pause], ['checkIn', ref(active)], ['remind',ref(active)], ['cancel',ref(active)],
    ['unblock',ref(state.events.find(e => !e.service))],
    ['reschedule',{ ...ref(active), date:booking.date, start:600 }],
  ]) {
    assert.equal(authorize(state,action,payload,alice),false);
    refused(state, action, payload, null, alice);
  }
  for (const [action, payload] of [
    ['setRate',{ stylist:'Mina', rate:60 }], ['settle',{ stylist:'Mina', ids:[98] }],
    ['checkout',{ ...ref(active), amount:1200, method:'card' }],
  ]) {
    for (const actor of [staff,alice]) {
      assert.equal(authorize(state,action,payload,actor),false);
      refused(state,action,payload,null,actor);
    }
  }
});

test('guest projection hides identities, financials, staff notes and cancelled intervals while protecting availability', () => {
  const { state, booking, date } = setup();
  const first = apply(state,'book',booking,alice).events.at(-1);
  const second = apply(state,'book',{ ...booking, start:660 },bob).events.at(-1);
  const third = apply(state,'book',{ ...booking, start:840, alias:'New name' },alice).events.at(-1);
  assert.notEqual(first.memberId, second.memberId, 'identical aliases do not grant identity');
  assert.equal(first.memberId, third.memberId);
  const view = project(state,alice);
  assert.deepEqual(view.events.filter(e => e.service).map(e => e.id), [first.id, third.id]);
  assert.equal(view.serial,third.id);
  for (const range of view.events.filter(e => e.busy)) {
    assert.deepEqual(Object.keys(range).sort(), ['busy','date','end','start','stylist']);
  }
  assert.doesNotMatch(JSON.stringify(view), /customerId|memberId|payment|rates|settlements|小滿|reminded/);
  assert.doesNotMatch(JSON.stringify(project(state,staff)), /customerId|payment|rates|settlements|share|method/);
  const availability = events => slots(events,{ stylist:'Mina', date, duration:60 },nowInTaipei());
  assert.deepEqual(availability(view.events), availability(state.events));
  assert.ok(!availability(view.events).includes(690));
  refused(state,'book',{ ...booking, start:690 },null,alice);
  refused(state,'cancel',ref(second),null,alice);
  refused(state,'reschedule',{ ...ref(first), date, start:630 },null,alice);
  apply(state,'reschedule',{ ...ref(first), date, start:720 },alice);
  apply(state,'cancel',ref(first),alice);
  assert.equal(project(state,alice).events.find(e => e.id === first.id).cancelled,true);
  assert.ok(availability(project(state,bob).events).includes(720));
  assert.ok(!project(state,bob).events.some(e => e.id === first.id));
});

test('receiving a guest, charging and settlement are single-use and lock the rate on payment', () => {
  const state = seed();
  const e = todayEntry(state);
  const change = rate => ({ stylist:e.stylist, rate });
  const bill = () => ({ ...ref(e), amount:1200, method:'card' });
  const future = state.events.find(x => x.date > nowInTaipei().date && x.service);
  refused(state,'checkIn',ref(future),null,staff);
  refused(state,'checkout',bill(),null,owner);
  apply(state,'checkIn',ref(e),staff);
  assert.ok(e.arrived);
  refused(state,'checkIn',ref(e),null,staff);
  refused(state,'cancel',ref(e),null,staff);
  refused(state,'reschedule',{ ...ref(e), date:future.date, start:840 },null,owner);
  for (const rate of [null, -1, 44.5, 101, '60']) refused(state,'setRate',change(rate),null,owner);
  apply(state,'setRate',change(50),owner);
  for (const args of [{ amount:1199 }, { amount:'1200' }, { amount:1201 }, { method:'other' }, { share:1000 }]) {
    refused(state,'checkout',{ ...bill(), ...args },null,owner);
  }
  apply(state,'checkout',bill(),owner);
  assert.ok(e.completed);
  assert.deepEqual(e.payment, { amount:1200, method:'card', rate:50, share:600 });
  refused(state,'checkout',bill(),null,owner);
  apply(state,'setRate',change(10),owner);
  assert.equal(e.payment.rate,50);
  const due = state.events.filter(x => x.stylist === e.stylist && x.payment).map(x => x.id);
  const batch = ids => ({ stylist:e.stylist, ids });
  for (const ids of [null, [], [e.id], [e.id,e.id], [...due,999], ['98','101']]) {
    refused(state,'settle',batch(ids),null,owner);
  }
  apply(state,'settle',batch(due),owner);
  assert.equal(state.settlements[0].amount,2400);
  assert.equal(state.settlements[0].share,1140);
  assert.equal(e.payment.batch,'S1');
  refused(state,'settle',batch(due),null,owner);
  assert.doesNotMatch(JSON.stringify(project(state,staff)), /S1|payment|share|rates|settlements/);
});

test('reminders cover today and tomorrow only, are single-use and are cleared on a move', () => {
  const { state, booking } = setup();
  const e = state.events.find(x => x.service && x.date > nowInTaipei().date);
  const far = apply(state,'book',booking,alice).events.at(-1);
  refused(state,'remind',ref(far),null,staff);
  apply(state,'remind',ref(e),staff);
  assert.ok(e.reminded);
  refused(state,'remind',ref(e),null,staff);
  apply(state,'reschedule',{ ...ref(e), start:900, date:e.date },staff);
  assert.equal(e.reminded,undefined);
  apply(state,'remind',ref(e),staff);
  apply(state,'cancel',ref(e),staff);
  refused(state,'remind',ref(e),null,staff);
});

test('legacy demo state needs no migration, and iCalendar keeps UID, UTC time and one-hour reminder', () => {
  const { state, booking } = setup();
  delete state.rates;
  delete state.settlements;
  const orig = todayEntry(state);
  apply(state,'checkIn',ref(orig));
  apply(state,'checkout',{ ...ref(orig), amount:1200, method:'cash' });
  assert.equal(orig.payment.rate,40);
  const item = apply(state,'book',booking,alice).events.at(-1);
  const text = calendarText(item,'留白髮所 · 質感剪髮');
  assert.ok(text.includes('DTSTART:' + item.date.replaceAll('-','') + 'T020000Z'));
  assert.ok(text.includes('DTEND:' + item.date.replaceAll('-','') + 'T030000Z'));
  assert.match(text, /BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT1H/);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!text.includes(item.alias));
  apply(state,'reschedule',{ ...ref(item), date:item.date, start:660 },alice);
  const next = calendarText(item,'留白髮所'.repeat(12));
  assert.equal(text.match(/UID:.+/)[0],next.match(/UID:.+/)[0]);
  assert.match(next,/SEQUENCE:2/);
  assert.ok(next.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
});
