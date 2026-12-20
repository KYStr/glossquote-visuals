import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, authorize, project, seed } from '../domains/kiln.mjs';
import { balance, phase, roster, studentKey } from '../public/kiln/schedule.mjs';

function example() {
  const state = seed();
  const [open, full, last] = state.sessions.filter(s => s.date === state.firstDate);
  const sign = (session, alias, seats, action = 'register') => {
    apply(state, action, { sessionId: session.id, alias, seats });
    return state.bookings.at(-1);
  };
  const change = (row, action = 'cancel') => apply(state, action, { sessionId: row.sessionId, bookingId: row.id });
  return { state, open, full, last, sign, change };
}

function rejects(state, action, payload) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload), error =>
    error.constructor === Error && /[\u4e00-\u9fff].* \| [A-Z]/u.test(error.message));
  assert.deepEqual(state, before);
}

test('all dates and slots are reproducible across JSON, Taipei midnight and the year boundary', t => {
  const clock = Date.UTC(2031, 11, 30, 15, 59);
  t.mock.timers.enable({ apis: ['Date'], now: clock });
  assert.equal(seed().firstDate, '2031-12-31');
  t.mock.timers.tick(60_000);
  const state = seed();
  assert.equal(state.firstDate, '2032-01-01');
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.equal(new Set(state.sessions.map(s => s.date)).size, 21);
  assert.equal(new Set(state.sessions.map(s => s.id)).size, state.sessions.length);
  for (const s of state.sessions) {
    const group = state.bookings.filter(row => row.sessionId === s.id);
    assert.equal(group.length, new Set(group.map(row => row.alias)).size);
    assert.ok(roster(state, s).free >= 0);
  }
});

test('whole group can take the final seats, admission is explicit and seats stay with that class', () => {
  const { state, open, full, last, sign } = example();
  const prior = roster(state, full);
  assert.equal(roster(state, open).available, 3);
  assert.equal(roster(state, last).available, 1);
  const booking = sign(open, ' 手心 ', 3);
  assert.equal(booking.alias, '手心');
  assert.equal(booking.status, 'confirmed');
  assert.equal(booking.mine, true);
  assert.equal(roster(state, open).taken, open.capacity);
  rejects(state, 'register', { sessionId: open.id, alias: '後來', seats: 1 });
  rejects(state, 'register', { sessionId: last.id, alias: '安安', seats: 2 });
  rejects(state, 'waitlist', { sessionId: last.id, alias: '安安', seats: 1 });
  assert.deepEqual(roster(state, full), prior);
  assert.equal(sign(last, '手心', 1).status, 'confirmed');
});

test('a partial vacancy is held for the head, with no bypass or split, then promotes in FIFO order', () => {
  const { state, full, sign, change } = example();
  const first = sign(full, '芋頭', 2, 'waitlist');
  const second = sign(full, '山雀', 1, 'waitlist');
  const one = roster(state, full).active.filter(row => row.seats === 1);
  change(one[0]);
  const hold = roster(state, full);
  assert.equal(hold.free, 1);
  assert.equal(hold.available, 0);
  assert.deepEqual(hold.waiting, [first, second]);
  assert.equal(first.seats, 2);
  rejects(state, 'register', { sessionId: full.id, alias: '新同學', seats: 1 });
  change(one[1]);
  assert.equal(first.status, 'confirmed');
  assert.equal(first.promotedBy, one[1].id);
  assert.equal(roster(state, full).taken, full.capacity);
  assert.deepEqual(roster(state, full).waiting, [second]);
  change(first);
  assert.equal(second.status, 'confirmed');
  assert.equal(roster(state, full).available, 1);
  const saved = JSON.parse(JSON.stringify(state));
  assert.equal(saved.bookings.at(-1).promotedBy, first.id);
  assert.equal(saved.bookings.at(-2).cancelledFrom, 'confirmed');
});

test('a waiting group may leave, releasing held space for several groups at once', () => {
  const { state, last, sign, change } = example();
  const head = sign(last, '竹子', 4, 'waitlist');
  const next = sign(last, '紅茶', 1, 'waitlist');
  const tail = sign(last, '白露', 2, 'waitlist');
  const pair = roster(state, last).active.find(row => row.seats === 2);
  change(pair);
  assert.equal(roster(state, last).free, 3);
  assert.equal(roster(state, last).waiting.length, 3);
  change(head);
  assert.equal(head.cancelledFrom, 'waiting');
  assert.equal(next.promotedBy, head.id);
  assert.equal(tail.promotedBy, head.id);
  assert.equal(roster(state, last).free, 0);
  assert.equal(roster(state, last).waiting.length, 0);
});

test('check-in only once, no sign-in for cancelled or waiting people, no cross-class mutation', () => {
  const { state, open, full, sign, change } = example();
  const row = sign(open, '水滴', 2);
  const waiting = sign(full, '水滴', 1, 'waitlist');
  const ids = { sessionId: open.id, bookingId: row.id };
  rejects(state, 'checkIn', { ...ids, bookingId: waiting.id });
  rejects(state, 'checkIn', { sessionId: full.id, bookingId: waiting.id });
  rejects(state, 'cancel', { ...ids, sessionId: full.id });
  rejects(state, 'checkIn', { ...ids, seats: 1 });
  rejects(state, 'cancel', { ...ids, seats: 1 });
  change(row, 'checkIn');
  assert.equal(roster(state, open).arrived, 2);
  assert.equal(roster(state, open).available, 1);
  rejects(state, 'checkIn', ids);
  rejects(state, 'cancel', ids);
  const other = sign(open, '小梅', 1);
  change(other);
  for (const action of ['checkIn', 'cancel']) rejects(state, action, { ...ids, bookingId: other.id });
  assert.equal(sign(open, '小梅', 1).status, 'confirmed');
});

test('rejects duplicate nicknames across active and waiting rows after normalization', () => {
  const { state, open, full, sign } = example();
  sign(open, ' Ｍｉ   Ａ ', 2);
  rejects(state, 'register', { sessionId: open.id, alias: 'Mia', seats: 1 });
  rejects(state, 'waitlist', { sessionId: open.id, alias: 'mi a', seats: 3 });
  sign(full, '青鳥', 1, 'waitlist');
  rejects(state, 'waitlist', { sessionId: full.id, alias: ' 青 鳥 ', seats: 1 });
});

test('strict action schema, identity and group-size checks, no client price or status overrides', () => {
  const { state, open } = example();
  const valid = { sessionId: open.id, alias: '小米', seats: 1 };
  for (const seats of [0, -1, 1.25, 5, '2', true, null, {}, NaN, Infinity, [1]]) {
    rejects(state, 'register', { ...valid, seats });
  }
  for (const alias of ['', ' ', '<script>', 'a\nb', 'a'.repeat(17), '\u200b', 42, null, [], {}]) {
    rejects(state, 'register', { ...valid, alias });
  }
  for (const payload of [null, [], {}, undefined, { ...valid, price: 0 }, { ...valid, status: 'confirmed' },
    { ...valid, mine: false }, { ...valid, sessionId: 'fake' }, { ...valid, sessionId: {} }]) {
    rejects(state, 'register', payload);
  }
  for (const action of ['__reset', 'promote', 'constructor', '']) rejects(state, action, valid);
  rejects(state, 'cancel', { sessionId: open.id, bookingId: '1' });
});

test('Taipei class start closes bookings and cancellation, class end also closes check-in', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { state, open, sign } = example();
  const start = Date.parse(open.date + 'T' + open.start + ':00+08:00');
  const end = Date.parse(open.date + 'T' + open.end + ':00+08:00');
  t.mock.timers.setTime(start - 1);
  assert.equal(phase(open), 'open');
  const row = sign(open, '小青', 1);
  const ids = { sessionId: open.id, bookingId: row.id };
  t.mock.timers.tick(1);
  assert.equal(phase(open), 'started');
  rejects(state, 'register', { sessionId: open.id, alias: '晚到', seats: 1 });
  rejects(state, 'waitlist', { sessionId: open.id, alias: '晚到', seats: 3 });
  rejects(state, 'cancel', ids);
  const another = roster(state, open).active[0];
  apply(state, 'checkIn', { sessionId: open.id, bookingId: another.id });
  t.mock.timers.setTime(end);
  assert.equal(phase(open), 'ended');
  rejects(state, 'checkIn', ids);
  rejects(state, 'cancel', ids);
  rejects(state, 'register', { sessionId: open.id, alias: '雨辰', seats: 1 });
});
const owner = { id: 'owner-account', role: 'owner' };
const staff = { id: 'daily-account', role: 'staff' };
const guest = { id: 'guest-a', role: 'guest' };
const other = { id: 'guest-b', role: 'guest' };
const sample = s => ({ kind: 'cup', date: s.firstDate, start: '19:00', end: '21:00', capacity: 3, price: 1350 });
function blocked(state, action, payload, actor) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload, actor), / \| /);
  assert.deepEqual(state, before);
}

test('strict role allowlists including direct domain calls and malformed identity', () => {
  const { state, open } = example();
  const data = { sessionId: open.id, alias: 'A', seats: 1 };
  assert.ok(authorize(state, 'register', data, guest));
  assert.ok(authorize(state, 'waitlist', data, guest));
  for (const action of ['cancel', 'checkIn', 'createSession', 'collect', 'refund', 'settle', '__reset', 'constructor', 'toString']) {
    assert.equal(authorize(state, action, data, guest), false);
    blocked(state, action, data, guest);
  }
  for (const action of ['createSession', 'register', 'waitlist', 'cancel', 'checkIn', 'collect', 'refund']) {
    assert.equal(authorize(state, action, {}, staff), true);
  }
  for (const action of ['settle', 'approve', '__reset', 'toString']) {
    assert.equal(authorize(state, action, {}, staff), false);
    blocked(state, action, { through: 2 }, staff);
  }
  for (const actor of [null, {}, { role: 'guest' }, { ...staff, id: '' }, { ...owner, role: 'root' }]) {
    assert.deepEqual(project(state, actor), {});
    assert.equal(authorize(state, 'register', data, actor), false);
    blocked(state, 'register', data, actor);
  }
  blocked(state, 'register', { ...data, guestId: other.id }, guest);
  blocked(state, 'register', { ...data, mine: true }, staff);
});

test('guest account ownership, no cross-student alias lookup, accurate queue and availability without a roster', () => {
  const { state, full, open } = example();
  const data = { sessionId: full.id, alias: 'Same', seats: 2 };
  assert.deepEqual(project(state, guest).bookings, []);
  apply(state, 'waitlist', data, guest);
  blocked(state, 'waitlist', { ...data, alias: 'Again' }, guest);
  apply(state, 'waitlist', { ...data, seats: 1 }, other);
  apply(state, 'register', { ...data, sessionId: open.id, alias: 'New alias' }, guest);
  assert.equal(studentKey(state.bookings.at(-3)), studentKey(state.bookings.at(-1)));
  assert.notEqual(studentKey(state.bookings.at(-3)), studentKey(state.bookings.at(-2)));
  const mine = project(state, guest);
  assert.deepEqual(mine.bookings.map(b => b.status), ['waiting', 'confirmed']);
  const theirs = project(state, other);
  assert.equal(theirs.bookings.length, 1);
  assert.equal(theirs.bookings[0].rank, 2);
  assert.equal(roster(theirs, theirs.sessions.find(s => s.id === open.id)).available, 1);
  assert.doesNotMatch(JSON.stringify(theirs), /New alias|guest-a|guest-b|transactions|settlements|balance|阿沐|promotedBy/);
  const one = roster(state, full).active.filter(row => row.seats === 1);
  const release = b => apply(state, 'cancel', { sessionId: full.id, bookingId: b.id }, staff);
  release(one[0]);
  const held = project(state, other);
  assert.equal(roster(held, held.sessions.find(s => s.id === full.id)).available, 0);
  release(one[1]);
  assert.equal(project(state, guest).bookings[0].promoted, true);
  assert.equal(project(state, other).bookings[0].rank, 1);
  assert.equal(project(state, guest).bookings[0].promotedBy, undefined);
  assert.equal(project(state, owner).bookings.length, state.bookings.length);
});

test('teachers can open non-overlapping classes and use smaller capacities, rejecting invalid schedule and prices', () => {
  const { state } = example();
  const valid = sample(state);
  for (const invalid of [{ date: state.sessions[0].date }, { date: '2032-02-31' }, { kind: 'new' }, { start: '18:59' },
    { start: '23:15' }, { end: '24:00' }, { end: '19:29' }, { end: '23:01' }, { start: 1900 },
    { capacity: 0 }, { capacity: 13 }, { capacity: 1.1 }, { price: '3' }, { price: 0 }, { price: 50001 }, { id: 'override' }]) {
    blocked(state, 'createSession', { ...valid, ...invalid }, staff);
  }
  apply(state, 'createSession', valid, staff);
  blocked(state, 'createSession', valid, owner);
  const added = state.sessions.find(s => s.date === valid.date && s.start === valid.start);
  assert.equal(added.price, valid.price);
  assert.notEqual(added.id, valid.date + '-cup');
  const signup = { sessionId: added.id, alias: '苔', seats: 3 };
  blocked(state, 'waitlist', { ...signup, seats: 4 }, guest);
  apply(state, 'register', signup, guest);
  assert.equal(roster(state, added).available, 0);
});

test('partial receipts, cancellation, refund and settled totals stay reconciled across periods on legacy data', () => {
  const { state, open, full, sign } = example();
  delete state.transactions;
  delete state.settlements;
  const row = sign(open, '木紋', 2);
  const queued = sign(full, '小莓', 1, 'waitlist');
  const id = { sessionId: open.id, bookingId: row.id };
  const pay = { ...id, method: 'cash', amount: 500 };
  for (const invalid of [{ amount: 0 }, { amount: -1 }, { amount: 1.5 }, { amount: '500' }, { method: 'invalid' },
    { amount: 2561 }, { sessionId: full.id }, { sessionId: full.id, bookingId: queued.id }]) {
    blocked(state, 'collect', { ...pay, ...invalid }, staff);
  }
  apply(state, 'collect', pay, staff);
  blocked(state, 'refund', pay, owner);
  blocked(state, 'settle', { through: 1 }, staff);
  apply(state, 'collect', { ...pay, method: 'transfer', amount: 2060 }, owner);
  blocked(state, 'collect', pay, staff);
  const limited = project(state, staff);
  assert.equal(limited.bookings.find(b => b.id === row.id).balance, 2560);
  assert.equal(limited.transactions, undefined);
  assert.equal(limited.settlements, undefined);
  blocked(state, 'settle', { through: 1 }, owner);
  apply(state, 'settle', { through: 2 }, owner);
  const first = structuredClone(state.settlements[0]);
  assert.equal(first.net, 2560);
  blocked(state, 'settle', { through: 2 }, owner);
  apply(state, 'cancel', id, staff);
  assert.equal(balance(state, row), 2560);
  blocked(state, 'collect', pay, owner);
  blocked(state, 'refund', { ...pay, amount: 2561 }, staff);
  apply(state, 'refund', pay, staff);
  apply(state, 'refund', { ...pay, amount: 2060 }, staff);
  blocked(state, 'refund', pay, owner);
  apply(state, 'settle', { through: 4 });
  assert.equal(state.settlements[1].net, -2560);
  assert.equal(state.settlements[1].from, 3);
  assert.deepEqual(state.settlements[0], first);
  assert.equal(balance(state, row), 0);
  assert.doesNotMatch(JSON.stringify(project(state, staff)), /transactions|settlements|through|transfer/);
});
