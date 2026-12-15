// A stay occupies [arrival, departure). Operational room condition is separate
// from the booking calendar, so a handover can never hide the next arrival.
export const types = {
  double: { beds: 1, capacity: 2, area: 24, rate: 3200 },
  twin: { beds: 2, capacity: 2, area: 27, rate: 3600 },
  suite: { beds: 1, capacity: 2, area: 36, rate: 4800 },
  family: { beds: 2, capacity: 4, area: 42, rate: 5600 },
};
export const locks = ['water','power','ac','fixture'];
export const returns = ['linen','bath','supplies','floor'];
export const day = (at = Date.now()) => new Date(at + 8 * 3600000).toISOString().slice(0,10);
export const plus = (d, delta) => new Date(Date.parse(d) + delta * 86400000).toISOString().slice(0,10);
export const nights = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000;
export const valid = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && plus(value,0) === value;
export const validPeriod = (start, end, now = day()) => valid(start) && valid(end)
  && start >= now && end <= plus(now,365) && end > start && nights(start,end) <= 30;
export const lapsed = (b, today = day()) => b.status === 'booked' && b.end <= today;
export const active = b => b.status === 'in' || (b.status === 'booked' && !lapsed(b));
export const overlaps = (b, start, end) => active(b) && b.start < end && b.end > start;
export const occupant = (s,room) => s.bookings.find(b => b.room === room && b.status === 'in');
export const reservations = (s,room) => s.bookings.filter(b => b.room === room && b.status === 'booked' && !lapsed(b)).sort((a,b) => a.start.localeCompare(b.start));
export const conflict = (s,room,start,end,exclude) => s.bookings.some(b => b.room === room && b.id !== exclude && overlaps(b,start,end));
export function roomView(s, r, date, today = day()) {
  const pending = reservations(s,r.id);
  const staying = occupant(s,r.id);
  const arrival = pending.find(b => b.start <= date && b.end > date);
  const current = date === today;
  const next = arrival || pending.find(b => b.start > date);
  if (r.condition === 'locked') return { status:'locked', next };
  if (staying && (current || staying.end > date)) return { status:'occupied', next, booking: staying };
  if (current && r.condition !== 'ready') return { status:r.condition, next };
  if (arrival) return { status:'booked', booking:arrival, next };
  return { status:'ready', next };
}
