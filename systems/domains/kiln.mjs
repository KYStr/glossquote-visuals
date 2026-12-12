import { partyLimit, phase, roster } from '../public/kiln/schedule.mjs';

const day = 86_400_000;
const studio = [
  { kind: 'cup', capacity: 8, price: 1280 },
  { kind: 'vase', capacity: 6, price: 1600 },
  { kind: 'dish', capacity: 8, price: 1380 }
];
const slots = [['10:00', '12:00'], ['13:30', '16:00'], ['17:00', '19:00']];
const guests = ['阿沐', '青豆', '蘇打', '栗子', '小島', '落雨', '光年', 'Momo', '小鹿', '布丁', '柚子', '夏末'];

function add(state, session, alias, seats, status, mine) {
  state.bookings.push({
    id: state.bookings.length + 1, sessionId: session.id, alias, seats, status, mine
  });
}

export function seed() {
  const now = Date.now();
  const taipei = now + 8 * 3_600_000;
  const dateAt = offset => new Date(taipei + offset * day).toISOString().slice(0, 10);
  const state = { firstDate: dateAt(1), sessions: [], bookings: [] };
  for (let offset = -1; offset <= 19; offset++) {
    const date = dateAt(offset);
    for (const [index, [start, end]] of slots.entries()) {
      const course = studio[(offset + index + 2) % 3];
      const session = { ...course, date, start, end, id: date + '-' + course.kind };
      state.sessions.push(session);
      const first = offset === 1;
      const queueExample = offset === 2 && index === 0;
      let vacancies = (offset + index * 2 + 7) % 5;
      if (first) vacancies = [3, 0, 1][index];
      if (queueExample) vacancies = 0;
      const past = phase(session, now) === 'ended';
      let count = course.capacity - vacancies;
      let n = offset + 1 + index * 3;
      const name = () => guests[n++ % guests.length];
      if (offset === 4 && index === 1) {
        add(state, session, '小陶', 1, 'confirmed', true);
        count--;
      }
      while (count > 0) {
        const seats = Math.min(count, n % 3 === 0 ? 1 : 2);
        add(state, session, name(), seats, past ? 'checkedIn' : 'confirmed', false);
        count -= seats;
      }
      if (queueExample) {
        add(state, session, name(), 2, 'waiting', false);
        add(state, session, name(), 1, 'waiting', false);
      }
    }
  }
  return state;
}

function requireFields(payload, fields) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).length !== fields.length || !fields.every(key => Object.hasOwn(payload, key))) {
    throw new Error('欄位不完整或含有多餘資料。 | Missing or unexpected fields.');
  }
}

function validateAlias(value) {
  const name = typeof value === 'string' ? value.normalize('NFKC').trim().replace(/ +/g, ' ') : '';
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ·.\-]{0,15}$/u.test(name)) {
    throw new Error('請填 1 至 16 字的暱稱，以文字或數字開頭。 | Use a nickname of 1–16 characters starting with a letter or number.');
  }
  return name;
}

function register(state, session, action, payload) {
  const alias = validateAlias(payload.alias);
  const { seats } = payload;
  if (!Number.isSafeInteger(seats) || seats < 1 || seats > Math.min(partyLimit, session.capacity)) {
    throw new Error('每組限 1 至 4 人。 | Choose 1 to 4 people per group.');
  }
  const { active, waiting, available } = roster(state, session);
  const key = name => name.toLowerCase().replaceAll(' ', '');
  if ([...active, ...waiting].some(row => key(row.alias) === key(alias))) {
    throw new Error('這個暱稱已在本堂名冊，請查看報名或換個暱稱。 | This nickname is on the roster. Check your bookings or choose another.');
  }
  if (action === 'register' && seats > available) {
    throw new Error('目前無法整組入座，請減少人數或選擇候補。 | Too few seats for this group. Reduce your group or join the waitlist.');
  }
  if (action === 'waitlist' && seats <= available) {
    throw new Error('目前有足夠名額，可直接報名。 | Enough seats are available. Book directly.');
  }
  add(state, session, alias, seats, action === 'register' ? 'confirmed' : 'waiting', true);
}

function cancel(state, session, row) {
  if (row.status !== 'confirmed' && row.status !== 'waiting') {
    throw new Error('已簽到或已取消的組別無法取消。 | A checked-in or cancelled group cannot be cancelled.');
  }
  row.cancelledFrom = row.status;
  row.status = 'cancelled';
  // Leaving the queue can also unblock groups, even if no seat was released.
  const { waiting, free } = roster(state, session);
  let remaining = free;
  for (const group of waiting) {
    if (group.seats > remaining) break;
    group.status = 'confirmed';
    group.promotedBy = row.id;
    remaining -= group.seats;
  }
}

export function apply(state, action, payload) {
  const signup = action === 'register' || action === 'waitlist';
  if (!signup && action !== 'checkIn' && action !== 'cancel') {
    throw new Error('不支援這項操作。 | Unknown action.');
  }
  requireFields(payload, signup ? ['sessionId', 'alias', 'seats'] : ['sessionId', 'bookingId']);
  const session = state.sessions.find(item => item.id === payload.sessionId);
  if (!session) throw new Error('找不到這堂課，請重選。 | Class not found. Choose another session.');
  const stage = phase(session);
  if (stage === 'ended' || (stage === 'started' && action !== 'checkIn')) {
    throw new Error('課程已開始或結束，無法操作。 | This class has started or ended. Action unavailable.');
  }
  if (signup) {
    register(state, session, action, payload);
  } else {
    const row = state.bookings.find(item => item.id === payload.bookingId && item.sessionId === session.id);
    if (!row) throw new Error('這筆報名不在本堂名冊。 | Booking not found in this class.');
    if (action === 'cancel') {
      cancel(state, session, row);
    } else {
      if (row.status !== 'confirmed') {
        throw new Error('僅能為尚未簽到的正取組別簽到一次。 | Only confirmed groups can check in, once.');
      }
      row.status = 'checkedIn';
    }
  }
  return state;
}
