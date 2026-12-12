export const partyLimit = 4;

export function phase(session, now = Date.now()) {
  const at = time => Date.parse(session.date + 'T' + time + ':00+08:00');
  if (now < at(session.start)) return 'open';
  return now < at(session.end) ? 'started' : 'ended';
}

// Booking order is the queue. Never sort, split or remove rows from the stored list.
export function roster(state, session) {
  const all = state.bookings.filter(row => row.sessionId === session.id);
  const active = all.filter(row => row.status === 'confirmed' || row.status === 'checkedIn');
  const waiting = all.filter(row => row.status === 'waiting');
  const cancelled = all.filter(row => row.status === 'cancelled');
  const seats = rows => rows.reduce((sum, row) => sum + row.seats, 0);
  const taken = seats(active);
  const free = session.capacity - taken;
  return {
    active, waiting, cancelled, taken, free,
    arrived: seats(active.filter(row => row.status === 'checkedIn')),
    available: waiting.length ? 0 : free
  };
}
