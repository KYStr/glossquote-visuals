import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply, authorize, project } from '../domains/ember.mjs';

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

const owner = {role: 'owner', id: 'alice'};
const staff = {role: 'staff', id: 'bob'};
const guest = {role: 'guest', id: 'cora'};
const other = {role: 'guest', id: 'dora'};

test('role whitelist rejects unknown operations and direct apply bypasses', () => {
  const state = seed();
  const ops = ['placeOrder', 'acceptOrder', 'serveOrder', 'setSoldOut', 'updateDish', 'checkout'];
  for (const actor of [guest, staff, owner, undefined, {role:'helper', id:'bad'}, {role:'guest'}, null]) {
    for (const action of [...ops, 'report', '__reset', 'constructor', 'toString']) {
      const allowed = actor === guest ? action === 'placeOrder' :
        actor === staff ? ['acceptOrder', 'serveOrder', 'setSoldOut', 'checkout'].includes(action) :
        (actor === owner || actor === undefined) && ops.includes(action);
      assert.equal(authorize(state, action, {}, actor), allowed, String(actor?.role) + '/' + action);
      if (!allowed) assert.throws(() => apply(state, action, {}, actor), /Action not permitted/);
    }
  }
  assert.throws(() => project(state, {role:'guest'}));
  assert.throws(() => project(state, {role:'unknown', id:'x'}));
  assert.throws(() => apply(state, 'updateDish', {id:'gyudon',price:1}, staff));
  assert.throws(() => apply(state, 'placeOrder', order({customerId:'dora'}), guest));
  assert.equal(state.menu[1].price, 180);
  assert.equal(state.orders.length, 3);
});

test('same table and request ID remain private across guests, staff and paid history', () => {
  const state = seed();
  assert.deepEqual(project(state, guest).orders, []);
  apply(state, 'placeOrder', order({note:'private A'}), guest);
  apply(state, 'placeOrder', order({note:'private B'}), other);
  assert.throws(() => apply(state, 'placeOrder', order(), guest));
  const [a,b] = [guest,other].map(actor => project(state,actor));
  assert.deepEqual(a.orders.map(row => row.note), ['private A']);
  assert.deepEqual(b.orders.map(row => row.note), ['private B']);
  assert.equal(a.orders[0].customerId, undefined);
  assert.equal(a.orders[0].requestId, 'test-order-0001');
  assert.equal(a.receipts, undefined);
  a.menu[0].price = 1;
  assert.equal(state.menu[0].price, 320);
  const kitchen = project(state,staff);
  assert.equal(kitchen.orders.length, 5);
  assert.ok(kitchen.orders.every(row => !('customerId' in row || 'requestId' in row)));
  for (const id of [24,25]) {
    apply(state, 'acceptOrder', {id}, staff);
    apply(state, 'serveOrder', {id}, staff);
  }
  apply(state,'checkout',{table:8,orderIds:[24,25],tendered:1100},staff);
  const cashier = project(state,staff);
  assert.equal(cashier.receipts, undefined);
  assert.equal(cashier.lastReceipt.change, 50);
  assert.equal(cashier.lastReceipt.cashierId, undefined);
  assert.equal(project(state,{role:'staff',id:'other'}).lastReceipt, undefined);
  assert.equal(cashier.orders.length, 3);
  assert.equal(project(state,owner).receipts[0].total,1050);
  assert.ok(project(state,guest).orders[0].paidAt);
  assert.equal(project(state,guest).orders[0].receiptId,undefined);
  assert.equal(project(state,guest).lastReceipt,undefined);
  assert.equal(project(state,guest).orders.length,1);
});

test('cash uses served snapshots, checks exact set, prevents duplicate payments and allows table reuse', () => {
  const state = seed();
  const pay = {table:3, orderIds:[21], tendered:500};
  for (const props of [
    {table:0}, {table:'3'}, {table:11,orderIds:[22]}, {orderIds:[21,21]}, {orderIds:['21']}, {orderIds:[]},
    {tendered:454}, {tendered:1.5}, {tendered:'500'}, {tendered:1e8}, {tendered:NaN}, {change:1}, {total:1},
  ]) invalid(state,'checkout',{...pay,...props});
  apply(state,'placeOrder',order({table:3}),guest);
  invalid(state,'checkout',pay);
  invalid(state,'checkout',{...pay,orderIds:[21,24],tendered:1000});
  apply(state,'acceptOrder',{id:24},staff);
  apply(state,'serveOrder',{id:24},staff);
  invalid(state,'checkout',{...pay,orderIds:[21,21],tendered:1000});
  apply(state,'updateDish',{id:'gyudon',price:500},owner);
  const combined = {table:3,orderIds:[24,21],tendered:1000};
  apply(state,'checkout',combined,staff);
  assert.equal(state.receipts[0].total, 980);
  assert.equal(state.receipts[0].change, 20);
  invalid(state,'checkout',combined);
  apply(state,'placeOrder',order({table:3,requestId:'other-request-1'}),guest);
  invalid(state,'checkout',combined);
  apply(state,'acceptOrder',{id:25},staff);
  apply(state,'serveOrder',{id:25},staff);
  apply(state,'checkout',{table:3,orderIds:[25],tendered:1165},staff);
  assert.equal(state.receipts[0].change,0);
  assert.equal(state.receipts.length,2);
});

test('owner edits both names and prices, revisions and discontinuation block old carts independently of sell-out', () => {
  const state = seed();
  const id = 'gyudon';
  for (const patch of [
    {price:0},{price:1.5},{price:10000},{price:'1'},{name:'  '},{name:'x'.repeat(25)},
    {nameEn:'x'.repeat(49)},{name:'x\n'},{discontinued:'yes'},{soldOut:false},{revision:7,price:2},
  ]) invalid(state,'updateDish',{id,...patch});
  const initial = {id,name:'新牛丼',nameEn:'Beef bowl',price:210,revision:0};
  apply(state,'updateDish',initial,owner);
  invalid(state,'updateDish',initial);
  invalid(state,'placeOrder',order({items:[{...line(),revision:0}]}));
  apply(state,'placeOrder',order({items:[{...line(),revision:1}]}),guest);
  apply(state,'updateDish',{id,name:'特製牛丼',price:280,discontinued:true},owner);
  assert.equal(state.orders[0].items[0].name,'新牛丼');
  assert.equal(state.orders[0].items[0].nameEn,'Beef bowl');
  assert.equal(state.orders[0].total,420);
  invalid(state,'placeOrder',order());
  invalid(state,'setSoldOut',{id,soldOut:true});
  apply(state,'updateDish',{id,discontinued:false},owner);
  apply(state,'setSoldOut',{id,soldOut:true},staff);
  invalid(state,'placeOrder',order());
  apply(state,'setSoldOut',{id,soldOut:false},staff);
  apply(state,'placeOrder',order(),owner);
  assert.equal(state.orders[0].total,725);
});

test('legacy saved state keeps prior orders private and supports first checkout', () => {
  const state = seed();
  delete state.receipts;
  for (const row of state.orders) { delete row.customerId; delete row.customerRole; }
  for (const dish of state.menu) { delete dish.discontinued; delete dish.revision; }
  assert.equal(project(state,guest).orders.length,0);
  apply(state,'checkout',{table:3,orderIds:[21],tendered:455});
  assert.equal(state.receipts[0].total,455);
  apply(state,'updateDish',{id:'gyudon',price:100,revision:0});
  apply(state,'placeOrder',order());
  assert.equal(state.orders[0].total,365);
});
