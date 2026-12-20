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

import { authorize, project } from '../domains/stockroom.mjs';
const owner = { id: 'owner-id', role: 'owner' };
const staff = { id: 'staff-id', role: 'staff' };
const guest = { id: 'guest-id', role: 'guest' };
const payment = (id, amount, expectedPaid = 0) => ({ id, amount, method: 'transfer', expectedPaid });

test('role allowlist, denied writes, and a detached warehouse projection', () => {
  const s = seed();
  for (const a of ['sale','purchase','receive','ship']) {
    assert.equal(authorize(s, a, {}, staff), true);
    assert.equal(authorize(s, a, {}, guest), false);
  }
  for (const a of ['settle','addSupplier','editSupplier','__reset','constructor','',null]) {
    assert.equal(authorize(s, a, {}, staff), false);
  }
  for (const actor of [guest, {role:'STAFF'}, {}, null]) {
    assert.deepEqual(project(s, actor), {});
    assert.equal(authorize(s, 'sale', {}, actor), false);
    assert.throws(() => apply(s, 'receive', {id: s.purchases.at(-1).id}, actor));
  }
  assert.throws(() => apply(s, 'settle', payment('SO-2042', 1), staff));
  assert.throws(() => apply(s, 'addSupplier', {name:'X', contact:'', terms:1}, staff));
  assert.deepEqual(project(s), project(s, owner));
  const redacted = project(s, staff);
  assert.equal(redacted.accounts, undefined);
  assert.equal(redacted.payments, undefined);
  assert.equal(redacted.suppliers[0].terms, undefined);
  assert.equal(redacted.purchases[0].terms, undefined);
  redacted.lots[0].onHand = -1;
  assert.ok(s.lots[0].onHand >= 0);
  const posted = apply(s, 'settle', payment('SO-2042', 1), owner);
  assert.deepEqual(project(s, staff), project(posted, staff));
  assert.equal(posted.payments.at(-1).by, owner.id);
});

test('supplier edits only affect future purchases and archived vendors cannot take new orders', () => {
  let s = seed();
  const info = {name: '試用原豆', contact: 'A', terms: 10};
  s = apply(s, 'addSupplier', info, owner);
  const {id, revision} = s.suppliers.at(-1);
  const po = {...purchase(s.lots[1].id, 2), supplier:id};
  s = apply(s, 'purchase', po, staff);
  const ref = s.purchases.at(-1).id;
  const changed = { ...info, id, revision, active:false, name:'供應商乙', terms:60 };
  assert.throws(() => apply(s, 'editSupplier', changed, staff));
  s = apply(s, 'editSupplier', changed, owner);
  reject(s, 'editSupplier', changed);
  reject(s, 'purchase', po);
  reject(s, 'purchase', {...po,supplier:'V-unknown'});
  s = apply(s, 'receive', {id:ref}, staff);
  const invoice = s.accounts.at(-1);
  assert.equal(s.purchases.at(-1).vendor[0], info.name);
  assert.equal(invoice.kind, 'ap');
  assert.equal(invoice.total, s.purchases.at(-1).total);
  assert.equal(invoice.due, date(10));
  for (const input of [{...info,name:' '},{...info,contact:null},{...info,name:changed.name},{...info,terms:-1},
    {...info,terms:181},{...info,terms:1.5},{...info,name:'a'.repeat(49)},{...info, cost:12}]) reject(s,'addSupplier',input);
});

test('warehouse posts once per order, partial payments reject replay and overpayment, books reconcile', () => {
  let s = seed();
  const records = s.accounts.length;
  const l = s.lots[2];
  s = apply(s, 'purchase', purchase(l.id, 3), staff);
  s = apply(s, 'sale', order({lot:l.id,qty:3}, {lot:s.lots[3].id,qty:2}), staff);
  const po = s.purchases.at(-1), so = s.sales.at(-1);
  assert.equal(s.accounts.length, records);
  for (const o of [po, so]) reject(s, 'settle', payment(o.id, 1));
  s = apply(s, 'receive', {id:po.id}, staff);
  s = apply(s, 'ship', {id:so.id}, staff);
  assert.equal(s.accounts.length, records + 2);
  assert.equal(s.accounts.at(-1).kind, 'ar');
  const original = structuredClone(s.moves);
  for (const o of [po, so]) {
    const first = payment(o.id, 100);
    s = apply(s, 'settle', first, owner);
    reject(s, 'settle', first);
    for (const amount of [o.total-99, '50', 2.5, 0, -1, Infinity, null, true]) reject(s,'settle',payment(o.id,amount,100));
    reject(s, 'settle', {...payment(o.id,1,100),method:'wire'});
    reject(s, 'settle', {...payment(o.id,1,100),balance:0});
    const last = payment(o.id,o.total-100,100);
    s = apply(s, 'settle', last);
    reject(s,'settle',last);
    assert.equal(s.accounts.find(a => a.id === o.id).balance, 0);
  }
  for (const a of s.accounts) {
    assert.equal(a.balance + a.paid, a.total);
    assert.equal(a.paid, s.payments.filter(p => p.ref === a.id).reduce((v,p)=>v+p.amount,0));
  }
  assert.deepEqual(s.moves,original);
  reconcile(s);
});

test('legacy snapshot receives one account per closed order and keeps original inventory', () => {
  const s = seed();
  delete s.suppliers;
  delete s.accounts;
  delete s.payments;
  for (const l of s.lots) delete l.supplier;
  for (const p of s.purchases) {delete p.supplier; delete p.vendor; delete p.terms;}
  const upgraded = project(s,owner);
  assert.equal(upgraded.accounts.length,4);
  assert.ok(upgraded.accounts.every(a => a.paid === 0));
  const next = apply(s, 'settle', payment(upgraded.accounts[0].id,1));
  assert.equal(next.accounts.length,4);
  assert.deepEqual(next.moves,s.moves);
  assert.deepEqual(project(next,owner), next);
  assert.equal(s.accounts,undefined);
});
