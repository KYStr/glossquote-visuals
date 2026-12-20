import { randomInt, randomUUID } from 'node:crypto';
import {
  breads, shops, maxLine, maxOrder, dates, dayAt, stock, plan, qty, amount, available, phase
} from '../public/loaf/bakery.mjs';

const demo = { role:'demo', id:'demo' };
const customer = ['placeOrder', 'reviseOrder', 'cancelOrder'];
const bakery = ['startBatch', 'finishBatch', 'readyShop', 'collectOrder', 'closeExpired'];
const denied = '沒有執行權限。 | Access denied.';
const invalid = '請檢查欄位。 | Check the fields.';
const stale = '訂單有變動，請重新核對。 | Orders changed. Review the latest details.';
const closed = '預購已截止或已開始製作，請選其他日期。 | Orders are closed or in production. Choose another date.';
const check = (ok, why = invalid) => { if (!ok) throw new Error(why); };
function object(data) {
  return !!data && typeof data === 'object' && !Array.isArray(data) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(data));
}
function fields(data, keys) {
  check(object(data) && Object.keys(data).length === keys.length && keys.every(k=>Object.hasOwn(data,k)));
}
const owns = (o, actor) => o && !o.sample && o.by === actor.id;
function orderFor(state, id) {
  return state.orders.find(o=>o.id === id);
}
function touch(state, date) {
  state.changes[date] = (state.changes[date] || 0) + 1;
}
function create(state, date, shop, items, by, key, sample = false) {
  const id = 'L' + (++state.sequence);
  state.orders.push({ id, by, sample, key, date, shop, items, total:amount(items), rev:1,
    code:String(randomInt(1000,10000)) });
  touch(state,date);
}

export function seed() {
  const now = Date.now();
  const state = { epoch:randomUUID(), sequence:100, orders:[], batches:{}, changes:{} };
  const sets = [
    [2,1,0,1], [1,0,1,2], [3,0,0,1], [0,2,1,1], [1,0,1,2], [2,1,0,1],
    [1,1,1,1], [2,0,0,2], [0,1,1,2], [2,0,1,1], [2,1,0,1], [2,1,0,1]
  ];
  for (const [i, count] of [7,12,6,5,9,3,4,2].entries()) {
    const date = dayAt(i,now);
    for (let j=0;j<count;j++) {
      const values = sets[(j+i-1+sets.length)%sets.length];
      const items = Object.fromEntries(breads.map((b,k)=>[b.id,values[k]]).filter(([,q])=>q));
      create(state,date,j % 2 ? 'minsheng' : 'daan',items,null,null,true);
    }
  }
  const today = dayAt(0,now);
  state.batches[today] = { started:now, finished:now, ready:{ daan:now }, sheet:plan(state,today).lines };
  state.orders[0].collected = now;
  return state;
}

export function authorize(state, action, payload, actor = demo) {
  if (!actor || typeof actor.id !== 'string' || !actor.id.trim() || actor.id.length>128) return false;
  if (bakery.includes(action)) return ['demo','owner','staff'].includes(actor.role);
  if (customer.includes(action) && ['demo','owner','guest'].includes(actor.role)) {
    return action === 'placeOrder' || !!owns(orderFor(state,payload?.id),actor);
  }
  return false;
}

export function project(state, actor = demo) {
  check(authorize(state,'placeOrder',{},actor) || authorize(state,'startBatch',{},actor),denied);
  if (actor.role === 'demo' || actor.role === 'owner') return state;
  if (actor.role === 'staff') {
    const orders = state.orders.map(({ id, date, shop, items, sample, code, cancelled, closed, collected }) =>
      ({ id, date, shop, items, sample, ...(sample ? {code} : {}), cancelled, closed, collected }));
    return { epoch:state.epoch, orders, batches:state.batches, changes:state.changes };
  }
  const orders = state.orders.filter(o=>owns(o,actor)).map(o=>({...o, phase:phase(state,o)}));
  const range = dates();
  return { epoch:state.epoch, orders, batches:Object.fromEntries(range.filter(d=>state.batches[d]).map(d=>[d,true])),
    free:Object.fromEntries(range.map(d=>[d,stock(state,d)])) };
}

function checkBasket(state, data, now, replacing) {
  const { date, shop, items } = data;
  check(available(state,date,now),closed);
  check(typeof shop === 'string' && Object.hasOwn(shops,shop));
  check(object(items));
  const remaining = stock(state,date,replacing);
  for (const [id,n] of Object.entries(items)) {
    check(Object.hasOwn(remaining,id));
    check(Number.isSafeInteger(n) && n>0 && n<=maxLine,
      '每款限 1 至 8 個。 | Choose 1–8 of each bread.');
    check(n<=remaining[id],'剩餘數量不足，請調整數量。 | Not enough left. Reduce the quantity.');
  }
  check(qty(items)>0 && qty(items)<=maxOrder,'每單限 1 至 12 個。 | Choose 1–12 pieces per order.');
}

function changeOrder(state, action, p, actor, now) {
  if (action === 'placeOrder') {
    fields(p,['key','date','shop','items']);
    check(typeof p.key==='string' && /^[a-zA-Z0-9_-]{12,64}$/.test(p.key));
    check(!state.orders.some(o=>owns(o,actor) && o.key === p.key),
      '這筆預購已收到，請查看我的訂單。 | Already received. Check My orders.');
    check(state.orders.length<1800, '試用資料已滿。 | Demo order limit reached.');
    checkBasket(state,p,now);
    create(state,p.date,p.shop,{...p.items},actor.id,p.key);
    return;
  }
  const cancel = action === 'cancelOrder';
  fields(p,cancel ? ['id','rev'] : ['id','rev','date','shop','items']);
  const o = orderFor(state,p.id);
  check(!o.cancelled && o.rev === p.rev,stale);
  check(available(state,o.date,now),closed);
  if (!cancel) checkBasket(state,p,now,o.id);
  touch(state,o.date);
  o.rev++;
  if (cancel) {
    o.cancelled = now;
  } else {
    if (p.date !== o.date) touch(state,p.date);
    Object.assign(o,{ date:p.date, shop:p.shop, items:{...p.items}, total:amount(p.items) });
  }
}

function produce(state, action, p, now) {
  const { date, shop } = p;
  check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date));
  const batch = state.batches[date];
  if (action === 'closeExpired') {
    fields(p,['date','revision']);
    check(date<dayAt(0,now) && !batch && state.changes[date]===p.revision,stale);
    const pending=state.orders.filter(o=>o.date===date && !o.cancelled && !o.closed);
    check(pending.length,stale);
    for (const o of pending) { o.closed=now; o.rev++; }
    touch(state,date);
    return;
  }
  if (action === 'startBatch') {
    fields(p,['date','revision']);
    check(dates(now).includes(date) && !batch,'日期已過或已開工。 | Date expired or batch already started.');
    const { lines } = plan(state,date);
    check(lines.length,'沒有待製作的品項。 | No bread to bake.');
    check(state.changes[date] === p.revision,stale);
    state.batches[date] = { started:now, ready:{}, sheet:lines };
    return;
  }
  check(batch,'請先開始製作。 | Start the batch first.');
  if (action === 'finishBatch') {
    fields(p,['date']);
    check(!batch.finished,'本批已出爐。 | Already baked.');
    batch.finished = now;
    return;
  }
  check(batch.finished,'請先確認出爐。 | Finish the batch first.');
  check(typeof shop === 'string' && Object.hasOwn(shops,shop));
  if (action === 'readyShop') {
    fields(p,['date','shop']);
    check(!batch.ready[shop] && batch.sheet.some(b=>b.byShop[shop]),
      '此店已備妥或沒有訂單。 | Already ready or no orders for this shop.');
    batch.ready[shop] = now;
    return;
  }
  fields(p,['date','shop','id','code']);
  const o = orderFor(state,p.id);
  check(batch.ready[shop] && o && o.date===date && o.shop===shop && phase(state,o)==='ready',
    '請核對門市及訂單狀態。 | Check the shop and order status.');
  check(o.code===p.code,'取貨碼不符，請再核對。 | Incorrect pickup code. Check again.');
  o.collected = now;
}

export function apply(state, action, payload, actor = demo) {
  check(authorize(state,action,payload,actor),denied);
  check(object(payload));
  // Forms can outlive a reset in a different tab. IDs, dates and revisions
  // can then match seeded data again. Pin the whole command to its snapshot.
  const {epoch,...body}=payload;
  check(epoch===state.epoch,stale);
  const now = Date.now();
  if (customer.includes(action)) changeOrder(state,action,body,actor,now);
  else produce(state,action,body,now);
  return state;
}
