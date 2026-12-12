export const partyLimit = 4;

export function phase(session, now = Date.now()) {
  const at = time => Date.parse(session.date + 'T' + time + ':00+08:00');
  if (now < at(session.start)) return 'open';
  return now < at(session.end) ? 'started' : 'ended';
}

// Booking order is the queue. Never sort, split or remove rows from the stored list.
export function roster(state, session) {
  // A guest receives aggregate capacity and their own rows only.
  if (session.availability) {
    const { free, queueCount } = session.availability;
    return { free, available: queueCount ? 0 : free, queueCount };
  }
  const all = state.bookings.filter(row => row.sessionId === session.id);
  const active = all.filter(row => row.status === 'confirmed' || row.status === 'checkedIn');
  const waiting = all.filter(row => row.status === 'waiting');
  const cancelled = all.filter(row => row.status === 'cancelled');
  const seats = rows => rows.reduce((sum, row) => sum + row.seats, 0);
  const taken = seats(active);
  const free = session.capacity - taken;
  return {
    active, waiting, cancelled, taken, free, queueCount: waiting.length,
    arrived: seats(active.filter(row => row.status === 'checkedIn')),
    available: waiting.length ? 0 : free
  };
}
export function studentKey(row) {
  return row.studentId ?? row.alias.normalize('NFKC').toLowerCase().replaceAll(' ', '');
}

export function balance(state, row) {
  if (row.balance !== undefined) return row.balance;
  return (state.transactions ?? []).reduce((sum, entry) =>
    entry.bookingId === row.id ? sum + (entry.type === 'collect' ? entry.amount : -entry.amount) : sum, 0);
}

export function totals(entries) {
  let collected = 0, refunded = 0;
  for (const entry of entries) {
    if (entry.type === 'collect') collected += entry.amount;
    else refunded += entry.amount;
  }
  return { collected, refunded, net: collected - refunded, count: entries.length };
}
