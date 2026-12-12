import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, seed } from '../domains/kiln.mjs';
import { phase, roster } from '../public/kiln/schedule.mjs';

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
