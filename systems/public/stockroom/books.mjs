// First-generation snapshots have no directory or accounts. Keep historical
// names on orders even after a supplier is renamed or retired.
export function prepareBooks(s, financial = true) {
  if (!s.suppliers) {
    s.suppliers = [];
    for (const l of s.lots) {
      let supplier = s.suppliers.find(v => v.name[0] === l.vendor[0]);
      if (!supplier) {
        supplier = {id: 'V-' + (101 + s.suppliers.length), name: [...l.vendor], contact: '', terms: 30, active: true, revision: 1};
        s.suppliers.push(supplier);
      }
      l.supplier = supplier.id;
    }
  }
  for (const p of s.purchases) {
    if (p.supplier) continue;
    const l = s.lots.find(item => item.id === p.lot);
    Object.assign(p, { supplier: l.supplier, vendor: [...l.vendor], terms: 30 });
  }
  if (!financial) return s;
  s.accounts ??= [];
  s.payments ??= [];
  const posted = new Set(s.accounts.map(a => a.id));
  const closed = [...s.sales, ...s.purchases].filter(o => o.closed && !posted.has(o.id));
  for (const o of closed.sort((a, b) => a.closed.localeCompare(b.closed))) {
    const at = Date.parse(o.closed) + ((o.terms ?? 30) * 24 + 8) * 3600_000;
    s.accounts.push({ id: o.id, kind: o.items ? 'ar' : 'ap', at: o.closed, due: new Date(at).toISOString().slice(0, 10),
      total: o.total, paid: 0, balance: o.total });
  }
  return s;
}

export function preferredSupplier(s, l) {
  return s.suppliers.find(v => v.id === l.supplier && v.active) ?? s.suppliers.find(v => v.active);
}
