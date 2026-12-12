// The salon uses local calendar dates and minutes after midnight in Taipei.
export const OPEN = 600, CLOSE = 1170, LUNCH = 780, REOPEN = 840, STEP = 30, HORIZON = 30;
export const services = [
  { id: 'cut', duration: 60, price: 1200 },
  { id: 'color', duration: 150, price: 3200 },
  { id: 'care', duration: 90, price: 1800 },
];
export const stylists = ['Mina', 'Ren', 'Yuki'];
export const serviceById = id => services.find(service => service.id === id);
export const pad = n => String(n).padStart(2, '0');
export const time = min => pad(Math.floor(min / 60)) + ':' + pad(min % 60);

export function nowInTaipei() {
  const local = new Date(Date.now() + 8 * 3600000);
  return { date: local.toISOString().slice(0, 10), minute: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

export function plusDays(date, n) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + n);
  return day.toISOString().slice(0, 10);
}

export const started = ({ date, start }, now) =>
  date < now.date || (date === now.date && start <= now.minute);

// All reservations and breaks are half-open intervals. The same checks run
// on untrusted commands in the domain and on candidate times in the browser.
export function conflict(events, { date, stylist, start, end }, now, exceptId) {
  if (!stylists.includes(stylist)) return '請選擇設計師。 | Select a stylist.';
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || plusDays(date, 0) !== date ||
      date < now.date || date > plusDays(now.date, HORIZON)) {
    return '請選今天至 30 天內的有效日期。 | Choose a valid date within the next 30 days.';
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) ||
      start % STEP || end % STEP || start >= end || start < OPEN || end > CLOSE) {
    return '請在營業時間內以半小時為單位安排完整時段。 | Use half-hour increments within business hours.';
  }
  if (started({ date, start }, now)) return '時間已過，請改選稍後的時段。 | Choose a future time.';
  if (start < REOPEN && end > LUNCH) return '時段跨到午休，請換個時間。 | This overlaps the lunch break. Choose another time.';
  const busy = events.find(e => (exceptId == null || e.id !== exceptId) && !e.cancelled && e.stylist === stylist &&
    e.date === date && start < e.end && e.start < end);
  if (busy?.busy) return '這個時段已無空檔，請換個時間。 | This time is unavailable. Choose another time.';
  if (busy) return busy.service
    ? '與現有預約重疊，請換個時段。 | This conflicts with another appointment. Choose another time.'
    : '設計師正在休息，請換個時段。 | The stylist is on a break. Choose another time.';
  return '';
}

export function slots(events, { date, stylist, duration, id }, now) {
  const times = [];
  for (let start = OPEN; start <= CLOSE - duration; start += STEP) {
    const range = { date, stylist, start, end: start + duration };
    if (!conflict(events, range, now, id)) times.push(start);
  }
  return times;
}

export const canArrive = (item, now) => Boolean(item.service && !item.cancelled && !item.arrived && !item.completed && item.date === now.date);
export const upcoming = (item, now) => Boolean(item.service && !item.cancelled && !item.arrived &&
  !item.completed && !started(item, now) && item.date <= plusDays(now.date, 1));
export const memberKey = item => item.memberId || 'alias:' + item.alias.normalize('NFKC').toLowerCase();
export const pendingSales = (events, name) => events.filter(e => e.stylist === name && e.payment && !e.payment.batch);
export const totals = entries => entries.reduce((sum, e) => ({
  amount: sum.amount + e.payment.amount, share: sum.share + e.payment.share,
}), { amount: 0, share: 0 });
