import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply, project, authorize } from '../domains/pogo.mjs';

const a = { id: 'a', role: 'guest' };
const b = { id: 'b', role: 'guest' };
const staff = { id: 'pack', role: 'staff' };
const owner = { id: 'boss', role: 'owner' };
const six = { size: 6, mix: { mandarin: 2, lime: 1, guava: 3 }, nickname: ' 阿樂 ' };
const twelve = { size: 12, mix: { mandarin: 0, lime: 12, guava: 0 }, nickname: 'Sky' };
const buy = { ...six, requestId: 'request_id_123' };
const ref = o => ({ id: o.id, revision: o.revision });
function rejects(state, action, payload, actor) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload, actor), /.+ \| .+/);
  assert.deepEqual(state, before, 'a rejected action changed the state');
}

test('fresh demo has sample fulfillment cases and can place and fulfill its own order', () => {
  const s = seed();
  assert.deepEqual(s.orders.map(o => o.status), ['placed', 'picked', 'shipped']);
  const stock = { ...s.stock };
  assert.equal(apply(s, 'place', buy), s);
  const o = s.orders[0];
  assert.equal(o.buyer, 'demo');
  assert.equal(o.nickname, '阿樂');
  assert.match(o.created, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  assert.deepEqual([o.subtotal, o.shipping, o.total], [390, 80, 470]);
  for (const k in stock) assert.equal(s.stock[k], stock[k] - six.mix[k]);
  const held = { ...s.stock };
  rejects(s, 'ship', ref(o));
  apply(s, 'pick', ref(o));
  rejects(s, 'pick', ref(o));
  rejects(s, 'cancel', ref(o));
  rejects(s, 'revise', { ...twelve, ...ref(o) });
  apply(s, 'ship', ref(o));
  assert.equal(o.status, 'shipped');
  rejects(s, 'ship', ref(o));
  rejects(s, 'cancel', ref(o));
  assert.deepEqual(s.stock, held);
});

test('revision replaces the whole reservation, recomputes freight and supports one cancellation', () => {
  const s = seed();
  const original = { ...s.stock };
  apply(s, 'place', buy, a);
  const o = s.orders[0], previous = ref(o);
  rejects(s, 'revise', { ...previous, ...six }, a);
  apply(s, 'revise', { ...previous, ...twelve }, a);
  assert.deepEqual([o.size, o.total, o.shipping], [12, 720, 0]);
  assert.deepEqual(s.stock, { ...original, lime: original.lime - 12 });
  rejects(s, 'cancel', previous, a);
  rejects(s, 'pick', previous, staff);
  rejects(s, 'revise', { ...previous, ...six }, a);
  apply(s, 'cancel', ref(o), a);
  assert.equal(o.status, 'cancelled');
  assert.deepEqual(s.stock, original);
  rejects(s, 'cancel', ref(o), a);
  rejects(s, 'pick', ref(o), staff);
  rejects(s, 'revise', { ...ref(o), ...six }, a);
  rejects(s, 'place', buy, a);
});

test('stock limits are atomic including an edit that keeps all held cans', () => {
  const s = seed();
  s.stock = { ...six.mix };
  apply(s, 'place', buy, a);
  assert.deepEqual(s.stock, { mandarin: 0, lime: 0, guava: 0 });
  const o = s.orders[0];
  rejects(s, 'place', buy, b);
  rejects(s, 'revise', { ...twelve, ...ref(o) }, a);
  apply(s, 'revise', { ...six, ...ref(o), nickname: 'Ocean' }, a);
  assert.equal(o.nickname, 'Ocean');
  apply(s, 'cancel', ref(o), a);
  apply(s, 'place', buy, b);
  assert.equal(s.orders[0].buyer, b.id);
});

test('reject unknown fields, forged prices and owners, malformed counts and nicknames', () => {
  const s = seed();
  for (const patch of [
    { total: 1 }, { shipping: 0 }, { buyer: 'b' }, { status: 'shipped' }, { requestId: '__proto__' },
    { size: '6' }, { size: 0 }, { size: 7 }, { size: 12 }, { mix: null }, { mix: [2, 1, 3] },
    { mix: { mandarin: 6 } }, { mix: { ...six.mix, unknown: 0 } }, { mix: { ...six.mix, guava: '3' } },
    { mix: { mandarin: 7, guava: 0, lime: -1 } }, { mix: { mandarin: 2.5, lime: 1.5, guava: 2 } },
    { mix: { ...six.mix, guava: NaN } }, { mix: { ...six.mix, lime: 0 } }, { nickname: {} },
    { nickname: ' ' }, { nickname: 'ab\ncd' }, { nickname: 'D'.repeat(21) },
    { nickname: '<b>test</b>' }, { nickname: '=1+2' }
  ]) rejects(s, 'place', { ...buy, ...patch }, a);
  rejects(s, 'place', null, a);
  rejects(s, 'place', [], owner);
  apply(s, 'place', buy, a);
  rejects(s, 'place', buy, a);
  rejects(s, 'pick', { ...ref(s.orders[0]), order: true }, staff);
  rejects(s, 'ship', { id: 'PG-unknown', revision: 1 }, owner);
});

test('actor allowlists, ownership and minimal projections are enforced by the domain too', () => {
  const s = seed();
  apply(s, 'place', buy, a);
  const mine = s.orders[0];
  apply(s, 'place', { ...buy, nickname: 'Private' }, b);
  const guest = project(s, a);
  assert.equal(guest.orders.length, 1);
  assert.equal(guest.orders[0].id, mine.id);
  assert.equal(guest.orders[0].total, 470);
  assert.equal(JSON.stringify(guest).includes('Private'), false);
  assert.equal('requestId' in guest.orders[0], false);
  assert.equal('buyer' in guest.orders[0], false);
  const ops = project(s, staff);
  assert.equal(ops.orders.length, s.orders.length);
  for (const field of ['buyer', 'requestId', 'subtotal', 'shipping', 'total']) {
    assert.equal(field in ops.orders[0], false);
  }
  assert.equal(project(s, owner).orders.length, s.orders.length);
  for (const actor of [a, staff, owner, { role: 'spoof', id: 'a' }, { role: 'guest', id: 5 }]) {
    for (const action of ['toString', '__reset', 'refund']) {
      assert.equal(authorize(s, action, {}, actor), false);
      rejects(s, action, {}, actor);
    }
  }
  for (const role of [staff, b, owner]) {
    for (const action of ['cancel', 'revise']) {
      assert.equal(authorize(s, action, ref(mine), role), false);
      rejects(s, action, ref(mine), role);
    }
  }
  for (const action of ['pick', 'ship']) rejects(s, action, ref(mine), a);
  rejects(s, 'place', buy, staff);
  rejects(s, 'place', buy, { id: 'a', role: 'other' });
  assert.throws(() => project(s, { id: 'a', role: 'other' }));
  apply(s, 'pick', ref(mine), staff);
  apply(s, 'ship', ref(mine), owner);
  assert.equal(project(s, a).orders[0].status, 'shipped');
});
