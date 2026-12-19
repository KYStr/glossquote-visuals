// Shared by the desk and domain. Billing periods use the actual Taipei closing time.
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' });
export const monthOf = job => day.format(job.history.at(-1).at).slice(0,7);
export function statement(state, month) {
  const rows = state.jobs.filter(job => job.status === 'closed' && monthOf(job) === month)
    .sort((a,b) => a.history.at(-1).at - b.history.at(-1).at)
    .map(job => {
      let labor = 0, parts = 0;
      for (const item of job.items) {
        if (item.kind === 'labor') labor += item.qty * item.price;
        else parts += item.qty * item.price;
      }
      return { job, labor, parts, total: labor + parts };
    });
  const labor = rows.reduce((a,b) => a + b.labor, 0);
  const parts = rows.reduce((a,b) => a + b.parts, 0);
  const stamp = state.reconciled?.[month];
  return { rows, count: rows.length, labor, parts, total: labor + parts, stamp,
    verified: stamp?.count === rows.length && stamp.total === labor + parts };
}

// Old orders have no account id. A service location needs both an alias and a full address.
const normalize = value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function contactKey(job) {
  const text = value => normalize(Array.isArray(value) ? value[0] : value);
  return JSON.stringify([text(job.customer),job.area,text(job.address)]);
}

export function csvCell(value) {
  let text = String(value);
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}
