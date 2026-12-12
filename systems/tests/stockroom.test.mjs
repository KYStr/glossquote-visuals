import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply } from '../domains/stockroom.mjs';

const date = (days = 0) => new Date(Date.now() + 8 * 3600_000 + days * 86400_000).toISOString().slice(0, 10);
const order = (...items) => ({ customer: '澗邊店', due: date(), items });
const lotBy = (s, lot) => s.lots.find(l => l.id === lot);
const purchase = (lot, qty) => ({ lot, qty, due: date(1) });

function reconcile(s) {
  const balances = new Map();
  for (const m of s.moves) {
    const balance = (balances.get(m.lot) || 0) + m.delta;
    assert.equal(m.balance, balance);
    assert.ok(balance >= 0);
    balances.set(m.lot, balance);
    if (m.ref === 'OPEN') continue;
    const entry = m.delta < 0 ? s.sales.find(o => o.id === m.ref)?.items.find(i => i.lot === m.lot)
      : s.purchases.find(p => p.id === m.ref && p.lot === m.lot);
    assert.equal(entry.qty, Math.abs(m.delta));
  }
  for (const sale of s.sales) {
    assert.equal(sale.total, sale.items.reduce((v, i) => v + i.qty * lotBy(s, i.lot).price, 0));
    assert.equal(s.moves.filter(m => m.ref === sale.id).length, sale.status === 'shipped' ? sale.items.length : 0);
  }
  for (const po of s.purchases) {
    assert.equal(po.total, po.qty * lotBy(s, po.lot).cost);
    assert.equal(s.moves.filter(m => m.ref === po.id).length, Number(po.status === 'received'));
  }
  for (const l of s.lots) {
    assert.equal(balances.get(l.id), l.onHand);
    assert.equal(l.available + l.reserved, l.onHand);
    assert.ok(l.available >= 0 && l.reserved >= 0 && l.short >= 0);
    const pending = s.sales.filter(o => o.status !== 'shipped').flatMap(o => o.items).filter(i => i.lot === l.id);
    assert.equal(l.reserved, pending.reduce((v, i) => v + i.reserved, 0));
    assert.equal(l.short + l.reserved, pending.reduce((v, i) => v + i.qty, 0));
    assert.equal(l.incoming, s.purchases.filter(p => p.lot === l.id && p.status === 'open').reduce((v, p) => v + p.qty, 0));
  }
}

function reject(s, action, payload) {
  const copy = structuredClone(s);
  assert.throws(() => apply(s, action, payload), err => err.constructor === Error && /.+ \| .+/.test(err.message));
  assert.deepEqual(s, copy);
}

test('seed survives JSON storage with both blocked and ready examples, and a balanced ledger', () => {
  const s = JSON.parse(JSON.stringify(seed()));
  assert.ok(s.sales.some(o => o.status === 'short'));
  assert.ok(s.sales.some(o => o.status === 'ready'));
  assert.ok(s.purchases.some(o => o.status === 'open'));
  reconcile(s);
});

test('mixed sale → partial replenishment → full receipt → atomic shipment, exactly once', () => {
  let s = seed();
  const [a, b] = s.lots.filter(l => l.available > 30);
  const start = s.moves.length;
  const items = [{ lot: a.id, qty: a.available + 7 }, { lot: b.id, qty: 2 }];
  s = apply(s, 'sale', order(...items));
  const { id } = s.sales.at(-1);
  assert.equal(s.sales.at(-1).status, 'short');
  assert.equal(lotBy(s, a.id).short, 7);
  assert.equal(lotBy(s, b.id).available, b.available - 2);
  assert.equal(s.moves.length, start);
  reject(s, 'ship', { id });
  for (const qty of [3, 4]) {
    s = apply(s, 'purchase', purchase(a.id, qty));
    const po = { id: s.purchases.at(-1).id };
    reject(s, 'ship', { id });
    s = apply(s, 'receive', po);
    reject(s, 'receive', po);
    reconcile(s);
  }
  assert.equal(s.sales.at(-1).status, 'ready');
  s = apply(s, 'ship', { id });
  assert.equal(s.sales.at(-1).status, 'shipped');
  assert.equal(s.moves.length, start + 4);
  assert.equal(lotBy(s, a.id).onHand, a.reserved);
  assert.equal(lotBy(s, b.id).onHand, b.onHand - 2);
  reject(s, 'ship', { id });
  reconcile(s);
});

test('a later order cannot take stock already promised, even if enough remains on the shelf', () => {
  let s = seed();
  const l = s.lots.find(l => l.available > 0);
  s = apply(s, 'sale', order({ lot: l.id, qty: l.available }));
  const first = s.sales.at(-1);
  s = apply(s, 'sale', order({ lot: l.id, qty: 1 }));
  const next = s.sales.at(-1);
  assert.equal(first.status, 'ready');
  assert.equal(next.status, 'short');
  reject(s, 'ship', { id: next.id });
  s = apply(s, 'ship', { id: first.id });
  reject(s, 'ship', { id: next.id });
  reconcile(s);
});

test('input boundaries, forged totals, duplicate lines and illegal transitions', () => {
  const s = seed();
  const lot = s.lots[0].id;
  const line = { lot, qty: 1 };
  for (const qty of [0, -1, .5, '5', null, true, {}, NaN, Infinity, 10000, 1e30]) {
    reject(s, 'sale', order({ lot, qty }));
    reject(s, 'purchase', purchase(lot, qty));
  }
  for (const due of [date(-1), date(366), '2027-02-30', date() + 'T00:00', null, 0]) {
    reject(s, 'sale', { ...order(line), due });
    reject(s, 'purchase', { ...purchase(lot, 1), due });
  }
  for (const customer of ['  ', '\t', '\u200f', '\nA', 'a'.repeat(49), false, 4, {}]) {
    reject(s, 'sale', { ...order(line), customer });
  }
  for (const payload of [null, {}, [], order(), order(line, line), order(null), order({ ...line, price: 1 }),
    order({ ...line, lot: 'xxx' }), { ...order(line), total: 0 }, { ...order(line), status: 'ready' }]) {
    reject(s, 'sale', payload);
  }
  reject(s, 'purchase', { ...purchase(lot, 1), cost: -5 });
  reject(s, 'purchase', purchase('invalid', 1));
  reject(s, 'ship', { id: s.purchases[0].id });
  reject(s, 'receive', { id: s.sales[0].id });
  reject(s, 'ship', { id: s.sales.at(-1).id, qty: 1 });
  reject(s, '__reset', {});
  reconcile(apply(s, 'sale', { ...order({ lot, qty: 9999 }), customer: 'a'.repeat(48), due: date(365) }));
  reconcile(apply(s, 'purchase', purchase(lot, 9999)));
});
