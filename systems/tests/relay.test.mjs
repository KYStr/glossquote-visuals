import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply } from '../domains/relay.mjs';

const dateAt = date => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(date);
const today = dateAt(new Date());
const tomorrow = dateAt(new Date(Date.now() + 86400000));
const order = { date: today, slot: '13:00', area: 'daan', customer: ' 林太太 ', address: '示範街 7 號', device: 'ac', issue: ' 無冷風 ', urgent: false };
const labor = { kind: 'labor', name: ' 檢測 ', qty: 1, price: 750 };
const part = { kind: 'part', name: '濾網', qty: 2, price: 325 };
const work = { summary: ' 更換濾網，運轉正常 ', items: [labor, part] };
const byStatus = (state, status) => state.jobs.find(job => job.status === status);
const ref = ({ id, tech }) => ({ id, tech });

function reject(state, action, payload, pattern = /.+ \| .+/) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload), pattern);
  assert.deepEqual(state, before, 'reject before writing');
}

test('Taipei seed can be serialized and all reservations are distinct', () => {
  const state = seed();
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.ok(state.jobs.every(job => job.date === today));
  const booked = state.jobs.filter(job => job.tech).map(job => job.tech + job.date + job.slot);
  assert.equal(booked.length, new Set(booked).size);
  for (const status of ['pending', 'assigned', 'accepted', 'onsite', 'review', 'closed']) {
    assert.ok(byStatus(state, status));
  }
});

test('create → assign → accept → arrive → finish → close preserves the quote and one invoice across loads', () => {
  let state = JSON.parse(JSON.stringify(apply(seed(), 'create', order)));
  const job = state.jobs[0];
  assert.equal(job.customer, '林太太');
  assert.equal(job.issue, '無冷風');
  assert.equal(job.status, 'pending');
  const actor = { tech: 'lin', id: job.id };
  for (const [action, payload] of [
    ['assign', { ...actor, date: tomorrow, slot: '09:00' }], ['accept', actor], ['arrive', actor],
    ['finish', { ...actor, ...work }], ['close', { id: job.id, total: 1400 }],
  ]) {
    state = JSON.parse(JSON.stringify(apply(state, action, payload)));
    reject(state, action, payload);
  }
  const result = state.jobs[0];
  assert.equal(result.total, 1400);
  assert.equal(result.invoice, 'INV-' + job.id);
  assert.equal(result.summary, work.summary.trim());
  assert.equal(result.items[0].name, '檢測');
  assert.equal(result.date, tomorrow);
  assert.deepEqual(result.history.map(event => event.status), ['pending', 'assigned', 'accepted', 'onsite', 'review', 'closed']);
  assert.deepEqual(result.history.slice(0, 2).map(event => event.date), [today, tomorrow]);
  reject(state, 'finish', { ...actor, ...work }, /Already closed/);
});

test('reject invalid fields, malformed commands, old and impossible dates', () => {
  const state = seed();
  for (const patch of [{ customer: ' ' }, { issue: '\n' }, { issue: 'a'.repeat(201) }, { address: null },
    { area: 'constructor' }, { area: ['daan'] }, { device: 'unknown' }, { urgent: 'true' },
    { slot: '10:00' }, { date: '2099-02-29' }, { date: '2099-11-31' }, { date: '2099-13-01' },
    { date: dateAt(new Date(Date.now() - 86400000)) }, { total: 1 }, { status: 'closed' }]) {
    reject(state, 'create', { ...order, ...patch });
  }
  for (const action of ['__reset', 'toString', 'other', null]) reject(state, action, {});
  for (const payload of [null, [], 1, {}, { id: 'x', tech: 'lin' }]) reject(state, 'accept', payload);
});

test('reserves a full slot even after closure, allows a different day or technician', () => {
  const state = seed();
  const { id } = byStatus(state, 'pending');
  const request = { id, tech: 'lin', slot: '09:00', date: today };
  reject(state, 'assign', request, /booked/);
  reject(state, 'assign', { ...request, tech: '__proto__' });
  reject(state, 'assign', { ...request, slot: '11:30' });
  reject(state, 'assign', { ...request, date: 'bogus' });
  apply(state, 'assign', { ...request, tech: 'huang' });
  apply(state, 'assign', { ...request, id: byStatus(state, 'pending').id, date: tomorrow });
  reject(state, 'assign', { ...request, id: byStatus(state, 'pending').id, date: tomorrow }, /booked/);
});

test('cannot skip stages, impersonate another technician, or work two sites at once', () => {
  const state = seed();
  const actor = ref(byStatus(state, 'assigned'));
  reject(state, 'arrive', actor);
  reject(state, 'accept', { ...actor, tech: actor.tech === 'chen' ? 'lin' : 'chen' });
  reject(state, 'finish', { ...actor, ...work });
  reject(state, 'close', { id: actor.id, total: 0 });
  const current = byStatus(state, 'onsite');
  const second = state.jobs.find(job => job.tech === current.tech && job.status === 'accepted');
  reject(state, 'arrive', ref(second), /on-site/);
  apply(state, 'finish', { ...ref(current), ...work });
  apply(state, 'arrive', ref(second));
  assert.equal(second.status, 'onsite');
});

test('strict report schema, item limits, integer prices and server totals', () => {
  const state = seed();
  const actor = ref(byStatus(state, 'onsite'));
  const report = { ...actor, ...work };
  for (const patch of [{ summary: ' ' }, { summary: 'a'.repeat(501) }, { total: 0 }, { items: [] }, { items: {} },
    { items: Array(13).fill(labor) }, { items: [part, null] }, { tech: 'lin' }]) {
    reject(state, 'finish', { ...report, ...patch });
  }
  for (const patch of [{ kind: 'x' }, { name: ' ' }, { price: '600' }, { price: 0 }, { qty: 0 },
    { qty: -1 }, { qty: 1.1 }, { price: 1.2 }, { price: NaN }, { qty: 100 }, { price: 100000 }, { subtotal: 7 }]) {
    reject(state, 'finish', { ...report, items: [part, { ...labor, ...patch }] });
  }
  const items = Array(12).fill({ ...part, qty: 99, price: 99999 });
  apply(state, 'finish', { ...report, items });
  const { total } = state.jobs.find(job => job.id === actor.id);
  assert.equal(total, 12 * 99 * 99999);
  for (const invalid of [String(total), 0, total + 1, null]) reject(state, 'close', { id: actor.id, total: invalid });
  apply(state, 'close', { id: actor.id, total });
});
