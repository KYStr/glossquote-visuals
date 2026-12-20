// Grams per piece. A partial tray uses exactly the dough needed for the order.
export const breads = [
  { id:'croissant', zh:'法式奶油可頌', en:'Butter croissant', price:75, tray:6, capacity:36,
    recipe:{ flour:46, milk:21, butter:24, sugar:5, yeast:1, salt:1 } },
  { id:'milk', zh:'北海道生吐司', en:'Hokkaido milk loaf', price:160, tray:4, capacity:20,
    recipe:{ flour:250, milk:175, butter:25, sugar:24, yeast:4, salt:4 } },
  { id:'country', zh:'鄉村酸種麵包', en:'Country sourdough', price:180, tray:3, capacity:15,
    recipe:{ flour:270, water:195, starter:60, salt:6 } },
  { id:'bagel', zh:'白芝麻貝果', en:'Sesame bagel', price:65, tray:8, capacity:40,
    recipe:{ flour:70, water:37, sugar:4, yeast:1, salt:1, sesame:5 } }
];
export const ingredients = {
  flour:['高筋麵粉','Bread flour'], milk:['鮮乳','Whole milk'], water:['水','Water'], butter:['無鹽奶油','Unsalted butter'],
  starter:['天然酵種','Starter'], sugar:['細砂糖','Caster sugar'], sesame:['白芝麻','Sesame seeds'], salt:['海鹽','Sea salt'], yeast:['速發酵母','Instant yeast']
};
export const shops = {
  daan:['大安店','Da’an'], minsheng:['民生店','Minsheng']
};
export const maxLine = 8, maxOrder = 12, horizon = 7;
export const dayAt = (offset = 0, now = Date.now()) => new Date(now + 28800000 + offset * 86400000).toISOString().slice(0,10);
export const dates = (now = Date.now()) => Array.from({length:horizon+1}, (_, n) => dayAt(n, now));
export const cutoff = date => Date.parse(date + 'T06:00:00+08:00');
export function available(state, date, now = Date.now()) {
  return dates(now).includes(date) && now < cutoff(date) && !state.batches[date];
}
export const qty = items => Object.values(items).reduce((a,b) => a+b, 0);
export const amount = items => breads.reduce((sum,b)=>sum + (items[b.id] || 0) * b.price, 0);
export const dayOrders = (state,date) => state.orders.filter(o => o.date === date && !o.cancelled && !o.closed);
export function stock(state, date, replacing) {
  const orders = dayOrders(state, date);
  const excluded = orders.find(o=>o.id === replacing);
  const free = state.free?.[date];
  return Object.fromEntries(breads.map(b => [b.id, (free?.[b.id] ??
    b.capacity - orders.reduce((n,o)=>n + (o.items[b.id] || 0),0)) + (excluded?.items[b.id] || 0)]));
}
export function phase(state, o) {
  if (o.closed) return 'closed';
  if (o.cancelled) return 'cancelled';
  if (o.collected) return 'collected';
  if (o.phase) return o.phase; // Customer projection
  const batch = state.batches[o.date];
  return !batch ? (o.date<dayAt() ? 'expired' : 'open') : !batch.finished ? 'baking' : batch.ready[o.shop] ? 'ready' : 'baked';
}
export function plan(state, date) {
  const orders = dayOrders(state,date);
  const totals = {}, lines = [];
  for (const b of breads) {
    const byShop = Object.fromEntries(Object.keys(shops).map(shop=>[shop,0]));
    for (const o of orders) byShop[o.shop] += o.items[b.id] || 0;
    const count = qty(byShop);
    if (!count) continue;
    const grams = {};
    for (const [name, g] of Object.entries(b.recipe)) {
      grams[name] = g * count;
      totals[name] = (totals[name] || 0) + grams[name];
    }
    lines.push({ ...b, byShop, grams, count, trays:Math.ceil(count/b.tray) });
  }
  return { orders, lines, totals, pieces:lines.reduce((n,b)=>n+b.count,0), trays:lines.reduce((n,b)=>n+b.trays,0) };
}
