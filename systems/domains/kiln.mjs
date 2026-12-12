import { balance, partyLimit, phase, roster, totals } from '../public/kiln/schedule.mjs';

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
  const sample = state.bookings.filter(row => row.sessionId === state.firstDate + '-cup');
  state.transactions = sample.slice(0, 2).map((row, index) => ({
    id: index + 1, bookingId: row.id, type: 'collect', method: index ? 'transfer' : 'cash',
    amount: row.seats * studio[0].price, at: new Date(now).toISOString()
  }));
  state.settlements = [];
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

function register(state, session, action, payload, actor) {
  const alias = validateAlias(payload.alias);
  const { seats } = payload;
  if (!Number.isSafeInteger(seats) || seats < 1 || seats > Math.min(partyLimit, session.capacity)) {
    throw new Error('每組限 1 至 4 人。 | Choose 1 to 4 people per group.');
  }
  const { active, waiting, available } = roster(state, session);
  const key = name => name.toLowerCase().replaceAll(' ', '');
  const guest = actor.role === 'guest';
  // Guest identities belong to accounts, never to a supplied nickname.
  if (guest && [...active, ...waiting].some(row => row.guestId === actor.id)) {
    throw new Error('你已報名或候補這堂課，請查看我的報名。 | This class is already in My bookings.');
  }
  if (!guest && [...active, ...waiting].some(row => !row.guestId && key(row.alias) === key(alias))) {
    throw new Error('這個暱稱已在本堂名冊，請查看報名或換個暱稱。 | This nickname is on the roster. Check your bookings or choose another.');
  }
  if (action === 'register' && seats > available) {
    throw new Error('目前無法整組入座，請減少人數或選擇候補。 | Too few seats for this group. Reduce your group or join the waitlist.');
  }
  if (action === 'waitlist' && seats <= available) {
    throw new Error('目前有足夠名額，可直接報名。 | Enough seats are available. Book directly.');
  }
  add(state, session, alias, seats, action === 'register' ? 'confirmed' : 'waiting', !guest);
  const row = state.bookings.at(-1);
  if (guest) {
    row.guestId = actor.id;
    row.studentId = state.bookings.find(b => b.guestId === actor.id).id;
  } else if (actor.role === 'staff') {
    row.staffId = actor.id;
    row.mine = false;
  }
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

export function apply(state, action, payload, actor = demo) {
  if (!authorize(state, action, payload, actor)) {
    throw new Error('沒有權限或操作無效。 | Action invalid or not allowed.');
  }
  requireFields(payload, fields[action]);
  if (action === 'createSession') return createSession(state, payload);
  if (action === 'settle') return closePeriod(state, payload);
  const signup = action === 'register' || action === 'waitlist';
  const session = state.sessions.find(item => item.id === payload.sessionId);
  if (!session) throw new Error('找不到這堂課，請重選。 | Class not found. Choose another session.');
  if (action === 'collect' || action === 'refund') return record(state, session, action, payload);
  const stage = phase(session);
  if (stage === 'ended' || (stage === 'started' && action !== 'checkIn')) {
    throw new Error('課程已開始或結束，無法操作。 | This class has started or ended. Action unavailable.');
  }
  if (signup) {
    register(state, session, action, payload, actor);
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
const demo = { role: 'demo', id: 'demo' };
const identity = ['sessionId', 'bookingId'];
const fields = {
  register: ['sessionId', 'alias', 'seats'], waitlist: ['sessionId', 'alias', 'seats'],
  checkIn: identity, cancel: identity,
  createSession: ['date', 'start', 'end', 'kind', 'capacity', 'price'],
  collect: [...identity, 'amount', 'method'], refund: [...identity, 'amount', 'method'],
  settle: ['through']
};
const daily = new Set(['register', 'waitlist', 'checkIn', 'cancel', 'createSession', 'collect', 'refund']);
const validActor = actor => typeof actor?.id === 'string' && actor.id.trim().length > 0;

export function authorize(state, action, payload, actor = demo) {
  if (!validActor(actor) || typeof action !== 'string' || !Object.hasOwn(fields, action)) return false;
  if (actor.role === 'owner' || actor.role === 'demo') return true;
  if (actor.role === 'staff') return daily.has(action);
  if (actor.role !== 'guest' || !['register', 'waitlist'].includes(action)) return false;
  return !!payload && typeof payload === 'object' && !Array.isArray(payload) &&
    Object.keys(payload).length === 3 && fields[action].every(k => Object.hasOwn(payload, k)) &&
    !state.bookings.some(row => row.sessionId === payload.sessionId && row.status !== 'cancelled' && row.guestId === actor.id);
}

export function project(state, actor = demo) {
  if (!validActor(actor)) return {};
  if (actor.role === 'demo' || actor.role === 'owner') return state;
  if (actor.role !== 'guest' && actor.role !== 'staff') return {};
  const guest = actor.role === 'guest';
  const ranks = new Map();
  const sessions = state.sessions.map(({ id, date, start, end, kind, price, capacity }) => {
    const session = { id, date, start, end, kind, price, capacity };
    if (guest) {
      const { free, waiting } = roster(state, session);
      session.availability = { free, queueCount: waiting.length };
      waiting.forEach((row, i) => ranks.set(row.id, i + 1));
    }
    return session;
  });
  const bookings = [];
  for (const row of state.bookings) {
    if (guest && row.guestId !== actor.id) continue;
    const { id, sessionId, alias, seats, status } = row;
    const item = { id, sessionId, alias, seats, status, mine: guest || row.staffId === actor.id };
    if (guest) {
      if (status === 'waiting') item.rank = ranks.get(id);
      if (row.promotedBy) item.promoted = true;
    } else {
      item.balance = balance(state, row);
      if (row.studentId) item.studentId = row.studentId;
      if (row.promotedBy) item.promotedBy = row.promotedBy;
      if (row.cancelledFrom) item.cancelledFrom = row.cancelledFrom;
    }
    bookings.push(item);
  }
  return { firstDate: state.firstDate, sessions, bookings };
}

function createSession(state, data) {
  const { date, start, end, kind, capacity, price } = data;
  const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!studio.some(course => course.kind === kind) || typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date || !validTime(start) || !validTime(end)) {
    throw new Error('請確認課程、日期與時段格式。 | Check the course, date and time.');
  }
  const begin = Date.parse(date + 'T' + start + ':00+08:00');
  const finish = Date.parse(date + 'T' + end + ':00+08:00');
  const today = Date.now();
  if (begin <= today || begin > today + 365 * day || finish - begin < 30 * 60_000 || finish - begin > 4 * 3_600_000) {
    throw new Error('限未來一年內，同日上課 30 分鐘至 4 小時。 | Choose a future class within a year, lasting 30 minutes to 4 hours on the same day.');
  }
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 12 ||
      !Number.isSafeInteger(price) || price < 1 || price > 50000) {
    throw new Error('名額限 1–12 人，學費限 1–50,000 元整數。 | Set 1–12 seats and a whole price of NT$1–50,000.');
  }
  if (state.sessions.some(s => s.date === date && s.start < end && start < s.end)) {
    throw new Error('這段時間教室已有課程，請改選其他時段。 | The studio is occupied. Choose another time.');
  }
  const id = date + '-' + kind + '-' + start.replace(':', '');
  state.sessions.push({ id, date, start, end, kind, capacity, price });
  state.sessions.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return state;
}

function record(state, session, type, { bookingId, amount, method }) {
  const row = state.bookings.find(b => b.sessionId === session.id && b.id === bookingId);
  if (!row || (type === 'collect' ? !['confirmed', 'checkedIn'].includes(row.status)
    : row.status !== 'cancelled' || row.cancelledFrom !== 'confirmed')) {
    throw new Error('只有正取或已簽到可收款，取消正取後才可退款。 | Collect only for confirmed or checked-in groups. Refund only after cancellation.');
  }
  const paid = balance(state, row);
  const limit = type === 'collect' ? session.price * row.seats - paid : paid;
  if (!['cash', 'transfer'].includes(method) || !Number.isSafeInteger(amount) || amount <= 0 || amount > limit) {
    throw new Error('請核對方式與金額，不得超過未收或可退餘額。 | Check the method and amount against the remaining balance.');
  }
  const entries = state.transactions ??= [];
  entries.push({ id: entries.length + 1, bookingId, type, method, amount, at: new Date().toISOString() });
  return state;
}

function closePeriod(state, { through }) {
  const all = state.transactions ?? [];
  const from = (state.settlements?.at(-1)?.through ?? 0) + 1;
  if (!Number.isSafeInteger(through) || through !== all.length || through < from) {
    throw new Error('本期無新明細或已有變動，請重新核對。 | No new entries or the ledger changed. Review it again.');
  }
  const periods = state.settlements ??= [];
  periods.push({ id: periods.length + 1, from, through, at: new Date().toISOString(),
    ...totals(all.slice(from - 1, through)) });
  return state;
}
