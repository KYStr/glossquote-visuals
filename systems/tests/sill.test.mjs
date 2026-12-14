import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply, project, authorize } from '../domains/sill.mjs';
import { dates, quote, references, times, upcoming } from '../public/sill/plan.mjs';

const guest = { role: 'guest', id: 'one' };
const other = { role: 'guest', id: 'two' };
const staff = { role: 'staff', id: 'staff' };
const owner = { role: 'owner', id: 'owner' };
const first = () => ({ reference: 'light', ...references.light, alias: '林間', slot: dates()[0] + 'T' + times[0] });
const ticket = ({ id, revision }) => ({ id, revision });
const rejects = (state, action, payload, actor) => {
  const copy = structuredClone(state);
  assert.throws(() => apply(state, action, payload, actor), / \| /);
  assert.deepEqual(state, copy);
};

test('calendar starts tomorrow in Taipei, Tuesday through Saturday, no stale dates', () => {
  const date = new Date();
  const before = Date.UTC(date.getUTCFullYear(), 2, 10, 15, 59, 59);
  for (const point of [before, before + 1000, Date.now()]) {
    const days = dates(point);
    assert.equal(days.length, 15);
    assert.deepEqual([...new Set(days)].sort(), days);
    for (const day of days) {
      const start = new Date(day + 'T00:00:00+08:00');
      assert.ok(start > point && start - point <= 21 * 86400000);
      assert.ok(new Date(day).getUTCDay() >= 2);
      assert.ok(upcoming(day + 'T10:30', point));
    }
  }
});

test('server recomputes exact price at bounds and refuses tampering', () => {
  const state = seed();
  const plan = first();
  for (const area of [5, 5.5, 200]) {
    const p = { ...plan, area };
    assert.deepEqual(quote(p), { build: [80000*area,120000*area], design: [5500*area,7000*area],
      total: [85500*area,127000*area] });
    const b = apply(seed(), 'book', p).bookings[0];
    assert.deepEqual(b.estimate, quote(p));
  }
  for (const area of [-1, 0, 4.5, 10.01, 200.5, 999999, NaN, Infinity, [], '7', null, false]) {
    rejects(state, 'book', { ...plan, area });
  }
  for (const invalid of [{estimate: {}}, {status:'confirmed'}, {customerId: other.id}, {reference:'toString'},
    {use:'__proto__'}, {level:'constructor'}, {slot:dates()[0]+'T11:30'}, {slot:'2000-02-01T14:00'},
    {slot:'9999-01-01T14:00'}, {alias:''}, {alias:'   '}, {alias:'<svg>'}, {alias:'a'.repeat(25)},
    {alias:'A\nB'}, {alias:'A123456789'}, {alias:'B\u200b'}]) {
    rejects(state, 'book', { ...plan, ...invalid });
  }
});

test('own draft becomes pending, staff confirms then completes once', () => {
  const state = apply(seed(), 'book', first(), guest);
  const b = state.bookings[0];
  assert.equal(b.status, 'pending');
  rejects(state, 'complete', ticket(b), staff);
  const stale = ticket(b);
  apply(state, 'confirm', ticket(b), staff);
  assert.equal(b.status, 'confirmed');
  rejects(state, 'confirm', ticket(b), staff);
  rejects(state, 'cancel', stale, guest);
  apply(state, 'complete', ticket(b), staff);
  assert.equal(b.status, 'completed');
  for (const action of ['complete', 'cancel', 'confirm']) rejects(state, action, ticket(b), owner);
  rejects(state, 'book', first(), other);
  assert.equal(project(state, guest).bookings[0].status, 'completed');
});

test('revision resets confirmation, collision cannot lose the old slot, cancel releases it', () => {
  const state = apply(seed(), 'book', first(), guest);
  const b = state.bookings[0];
  const slot = dates()[0] + 'T16:30';
  rejects(state, 'book', first(), guest);
  rejects(state, 'book', first(), other);
  apply(state, 'confirm', ticket(b), owner);
  rejects(state, 'revise', { ...first(), ...ticket(b), slot: state.bookings[1].slot }, guest);
  rejects(state, 'revise', { ...first(), ...ticket(b) }, guest);
  apply(state, 'revise', { ...first(), ...ticket(b), slot, area: 20, alias: '葉子' }, guest);
  assert.equal(b.status, 'pending');
  assert.equal(b.estimate.total[1], 2540000);
  assert.equal(b.alias, '葉子');
  apply(state, 'book', first(), other);
  apply(state, 'confirm', ticket(b), owner);
  apply(state, 'cancel', ticket(b), guest);
  assert.equal(b.status, 'cancelled');
  rejects(state, 'cancel', ticket(b), guest);
  assert.ok(!project(state, other).busy.includes(slot));
  apply(state, 'book', { ...first(), slot }, other);
});

test('staff receives operational data only, guests see only their own projects and unavailable slots', () => {
  const state = apply(seed(), 'book', first(), guest);
  const b = state.bookings[0];
  const viewer = project(state, other);
  assert.deepEqual(viewer.bookings, []);
  assert.ok(viewer.busy.includes(b.slot));
  assert.ok(viewer.busy.every(item => /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(item)));
  for (const secret of [b.alias, b.id, b.customerId, 'estimate', 'reference']) assert.ok(!JSON.stringify(viewer).includes(secret));
  assert.equal(project(state, guest).bookings.length, 1);
  assert.equal(project(state, staff).bookings.length, 3);
  assert.ok(!JSON.stringify(project(state, staff)).includes('customerId'));
  assert.equal(project(state, owner).bookings.length, 3);
  for (const actor of [other, staff]) {
    rejects(state, 'cancel', ticket(b), actor);
    rejects(state, 'revise', { ...ticket(b), ...first(), area: 22 }, actor);
  }
  rejects(state, 'book', first(), staff);
  for (const actor of [guest, other]) {
    for (const action of ['confirm', 'complete']) rejects(state, action, ticket(b), actor);
  }
  for (const actor of [guest, staff, other, owner, null, {}, { role:'guest',id:7 }]) {
    for (const action of ['__reset', 'remove', 'toString']) assert.equal(authorize(state, action, {}, actor), false);
    for (const payload of [null, {}, [], { ...ticket(b), alias: '假' }]) {
      assert.equal(authorize(state, 'cancel', payload, actor), false);
    }
  }
  assert.deepEqual(project(state, {role:'fake',id:'one'}), {bookings:[]});
});

test('default demo supports both sides without init or actor', () => {
  const state = apply(seed(), 'book', first());
  const b = state.bookings[0];
  assert.equal(b.customerId, 'demo');
  apply(state, 'confirm', ticket(b));
  apply(state, 'complete', ticket(b));
  assert.equal(b.status, 'completed');
});
