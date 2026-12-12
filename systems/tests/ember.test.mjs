import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply } from '../domains/ember.mjs';

const line = (id = 'gyudon', flavor = 'house', qty = 2) => ({ id, flavor, qty });
const order = changes => ({
  requestId: 'test-order-0001', table: 8, items: [line(), line('karaage', 'mayo', 1)],
  note: '  醬汁另放\n不要蔥  ', ...changes,
});

function invalid(state, action, payload) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload), error =>
    error.constructor === Error && /[\u3400-\u9fff].+ \| [A-Za-z]/.test(error.message));
  assert.deepEqual(state, before);
}

test('seed is isolated, serializable and ready to operate', () => {
  const state = seed();
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.ok(state.menu.length >= 6);
  assert.equal(new Set(state.menu.map(row => row.id)).size, state.menu.length);
  assert.deepEqual(state.orders.map(row => row.status), ['new', 'cooking', 'served']);
  assert.ok(state.orders.every(row => Number.isFinite(Date.parse(row.createdAt))));
  const another = seed();
  assert.notEqual(state.session, another.session);
  state.menu[0].soldOut = true;
  assert.equal(another.menu[0].soldOut, false);
});

test('every flavor is orderable and billed from server menu prices', () => {
  const state = seed();
  for (const dish of state.menu) {
    assert.ok(dish.flavors.length >= 2);
    for (const {key, extra} of dish.flavors) {
      apply(state, 'placeOrder', order({
        requestId: `sample_${dish.id}_${key}`, items: [line(dish.id, key, 3)],
      }));
      assert.equal(state.orders[0].total, (dish.price + extra) * 3);
    }
  }
});

test('new order snapshots prices, trims notes and survives the kitchen lifecycle', () => {
  const state = seed();
  const input = order();
  const placed = apply(state, 'placeOrder', input).orders[0];
  input.items[0].qty = 99;
  assert.equal(placed.table, 8);
  assert.equal(placed.status, 'new');
  assert.equal(placed.total, 525);
  assert.equal(placed.items[0].subtotal, 360);
  assert.equal(placed.items[1].unitPrice, 165);
  assert.equal(placed.note, '醬汁另放\n不要蔥');
  const {id} = placed;
  const next = JSON.parse(JSON.stringify(state));
  apply(next, 'setSoldOut', {id: 'gyudon', soldOut: true});
  apply(next, 'acceptOrder', {id});
  assert.equal(next.orders[0].status, 'cooking');
  assert.ok(next.orders[0].acceptedAt);
  assert.equal(next.orders[0].servedAt, null);
  apply(next, 'serveOrder', {id});
  assert.equal(next.orders[0].status, 'served');
  assert.ok(next.orders[0].servedAt);
  assert.equal(next.orders[0].total, 525);
});

test('no duplicate requests or skipped, repeated or reversed kitchen actions', () => {
  const state = apply(seed(), 'placeOrder', order());
  const {id} = state.orders[0];
  invalid(state, 'placeOrder', order({table: 7}));
  invalid(state, 'serveOrder', {id});
  invalid(state, 'acceptOrder', {id: String(id)});
  invalid(state, 'acceptOrder', {id: 999999});
  apply(state, 'acceptOrder', {id});
  invalid(state, 'acceptOrder', {id});
  apply(state, 'serveOrder', {id});
  invalid(state, 'serveOrder', {id});
  invalid(state, 'acceptOrder', {id});
  invalid(state, 'placeOrder', order());
  assert.equal(state.orders.length, 4);
});

test('an unavailable line blocks the whole draft until stock returns', () => {
  const state = seed();
  const payload = order();
  const id = 'karaage';
  apply(state, 'setSoldOut', {id, soldOut: true});
  invalid(state, 'placeOrder', payload);
  invalid(state, 'setSoldOut', {id, soldOut: true});
  invalid(state, 'setSoldOut', {id, soldOut: 0});
  invalid(state, 'setSoldOut', {id: 'no-dish', soldOut: false});
  apply(state, 'setSoldOut', {id, soldOut: false});
  assert.equal(apply(state, 'placeOrder', payload).orders[0].total, 525);
});

test('reject client pricing, invalid dishes, incorrect flavors and malformed input atomically', () => {
  const state = seed();
  for (const payload of [
    null, [], false, {}, order({total: 1}), order({status: 'served'}), order({items: [{...line(), price: -1}]}),
    order({items: [{...line(), unitPrice: 1}]}), order({items: [line('invalid')]}),
    order({items: [line('gyudon', 'mayo')]}), order({items: [line(), line()]}),
    order({items: []}), order({items: null}), order({items: [null]}), order({items: [[line()]]}),
    order({note: 123}), order({note: 'x\u0000'}), order({note: '\ud800'}), order({note: '炭'.repeat(121)}),
    order({requestId: ''}), order({requestId: 'a'.repeat(65)}), order({requestId: {}}),
  ]) invalid(state, 'placeOrder', payload);
  for (const invalidValue of [0, -1, 1.5, '1', null, false, {}, Infinity, NaN, 17]) {
    invalid(state, 'placeOrder', order({table: invalidValue}));
    invalid(state, 'placeOrder', order({items: [line('gyudon', 'house', invalidValue)]}));
  }
  invalid(state, 'placeOrder', order({items: [line('gyudon', 'house', 13)]}));
  invalid(state, 'placeOrder', order({items: [
    line('gyudon', 'house', 12), line('gyudon', 'light', 12), line('gyudon', 'spicy', 12), line('gyoza', 'soy', 1),
  ]}));
  invalid(state, '__reset', {});
  invalid(state, 'unknown', {});
  invalid(state, 'acceptOrder', null);
});

test('one portion, maximum quantities, table and note boundaries, and different flavors', () => {
  const state = seed();
  apply(state, 'placeOrder', order({table: 1, items: [line('matcha', 'less', 1)]}));
  assert.equal(state.orders[0].total, 95);
  apply(state, 'placeOrder', order({
    table: 16, requestId: 'x'.repeat(64), note: '炭'.repeat(120),
    items: [line('gyudon', 'house', 12), line('gyudon', 'light', 12), line('gyudon', 'spicy', 12)],
  }));
  assert.equal(state.orders[0].total, 6480);
  assert.equal(state.orders[0].table, 16);
  assert.equal(state.orders[0].note.length, 120);
});
