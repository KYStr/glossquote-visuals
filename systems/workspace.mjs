import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { openDatabase } from './db.mjs';

const day = 86400000;
const week = 7 * day;
const month = 30 * day;
const visuals = new Set(['morrow', 'pogo', 'sill', 'keyform', 'pelagic', 'groove', 'halo', 'foldwood', 'aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom']);
const systems = new Set(['ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof', 'loaf', 'stay', ...visuals]);
const guestSystems = new Set(['ember', 'bloom', 'kiln', 'proof', 'loaf', ...visuals]);
const digest = token => createHash('sha256').update(token).digest('hex');
const opaque = () => randomBytes(32).toString('base64url');
const userFields = ({ id, username, role }) => ({ id, username, role });

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const denied = () => fail(403, '無權執行這項操作。 | Access denied.');
const expired = () => fail(401, '登入已失效，請重新登入。 | Session expired. Sign in again.');
const invalid = () => fail(422, '請檢查輸入欄位。 | Check the fields and try again.');
const conflict = () => fail(409, '資料已變動，請重新整理後再試。 | Data changed. Refresh and retry.');
const credentials = () => fail(401, '帳號或密碼錯誤。 | Incorrect username or password.');

function usernameOf(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_.-]{3,32}$/.test(value.trim())) {
    fail(422, '帳號限 3–32 個英數字或 . _ -。 | Use 3–32 letters, numbers, dots, underscores or hyphens.');
  }
  return value.trim().toLowerCase();
}

function passwordOf(value) {
  if (typeof value !== 'string' || !value.isWellFormed() || !value.trim() ||
      [...value].length < 12 || [...value].length > 96) {
    fail(422, '密碼長度須為 12–96 字。 | Use a password of 12–96 characters.');
  }
  return value;
}

function teamNameOf(value) {
  if (typeof value !== 'string' || !value.isWellFormed() || !value.trim() ||
      /[\p{Cc}\p{Cf}]/u.test(value) || [...value.trim()].length > 40) {
    fail(422, '請輸入 1–40 字的團隊名稱。 | Enter a team name of 1–40 characters.');
  }
  return value.trim();
}

// Keep expensive derivations outside transactions. Bound concurrent work so
// traffic cannot allocate an unbounded number of scrypt scratch buffers.
const deriveKey = promisify(scrypt);
let active = 0;
async function derive(password, salt) {
  if (active >= 2) fail(429, '登入服務忙碌，請稍後再試。 | Sign-in is busy. Try again shortly.');
  active++;
  try {
    return await deriveKey(passwordOf(password), salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  } finally {
    active--;
  }
}

async function passwordHash(password) {
  const salt = opaque();
  return 's1:' + salt + ':' + (await derive(password, salt)).toString('hex');
}

async function verify(password, stored) {
  const [scheme, salt, expected] = (stored || '').split(':');
  const result = await derive(password, salt || opaque());
  if (scheme !== 's1' || !timingSafeEqual(result, Buffer.from(expected, 'hex'))) credentials();
}

// All authenticated mutations lock the team before re-reading membership and
// session validity. Removal, password rotation and domain writes are ordered
// even across server processes connected to the same PostgreSQL database.
async function session(q, token, required = true) {
  if (token) {
    const key = digest(token);
    const [team] = await q(`SELECT id, slug, name, audit FROM gq_teams WHERE id = (
      SELECT m.team_id FROM gq_sessions s JOIN gq_members m ON m.id = s.member_id
      WHERE s.digest = ? AND s.expires_at > ?
    ) AND active_at > ? FOR UPDATE`, key, Date.now(), Date.now() - month);
    if (team) {
      const [member] = await q(`SELECT m.id, m.role, m.username, m.password_hash
        FROM gq_sessions s JOIN gq_members m ON m.id = s.member_id
        WHERE s.digest = ? AND m.team_id = ? AND s.expires_at > ?`, key, team.id, Date.now());
      if (member) return { team, member };
    }
  }
  if (required) expired();
  return null;
}

async function audit(q, { team, member }, action) {
  const now = Date.now();
  const event = { username: member.username, action, at: new Date(now).toISOString() };
  team.audit = JSON.stringify([event, ...JSON.parse(team.audit).slice(0, 49)]);
  await q('UPDATE gq_teams SET active_at = ?, audit = ? WHERE id = ?', now, team.audit, team.id);
}

async function roster(q, id) {
  const rows = await q(`SELECT id, username, role FROM gq_members WHERE team_id = ?
    ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'staff' THEN 1 ELSE 2 END, username`, id);
  return Array.from(rows, userFields);
}

async function profile(q, { team, member }) {
  const data = { user: userFields(member), team: { name: team.name, slug: team.slug } };
  if (member.role === 'owner') {
    data.members = await roster(q, team.id);
    data.audit = JSON.parse(team.audit);
  }
  return data;
}

async function createMember(q, teamId, username, hash, role) {
  const [member] = await q(`INSERT INTO gq_members (id, team_id, username, password_hash, role)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (username) DO NOTHING RETURNING id, username, role`,
  randomUUID(), teamId, username, hash, role);
  if (!member) fail(409, '此帳號已有人使用，請換一個。 | That username is already taken.');
  return member;
}

async function issue(q, viewer, action, oldToken) {
  const { member } = viewer;
  if (oldToken) await q('DELETE FROM gq_sessions WHERE digest = ?', digest(oldToken));
  await q(`DELETE FROM gq_sessions WHERE member_id = ? AND digest NOT IN
    (SELECT digest FROM gq_sessions WHERE member_id = ? ORDER BY expires_at DESC, digest LIMIT 15)`,
  member.id, member.id);
  const token = opaque();
  await q('INSERT INTO gq_sessions (digest, member_id, expires_at) VALUES (?, ?, ?)',
    digest(token), member.id, Date.now() + week);
  await audit(q, viewer, action);
  return { data: await profile(q, viewer), token };
}

async function register(db, body, token) {
  const username = usernameOf(body.username);
  const name = teamNameOf(body.name);
  if (!systems.has(body.slug)) invalid();
  const hash = await passwordHash(body.password);
  return db.tx(async q => {
    const team = { id: randomUUID(), slug: body.slug, name, audit: '[]' };
    await q('INSERT INTO gq_teams (id, slug, name, active_at) VALUES (?, ?, ?, ?)',
      team.id, team.slug, team.name, Date.now());
    const member = await createMember(q, team.id, username, hash, 'owner');
    return issue(q, { team, member }, 'register', token);
  });
}

async function login(db, body, token) {
  const username = usernameOf(body.username);
  const [old] = await db.tx(q => q(
    'SELECT id, team_id, password_hash FROM gq_members WHERE username = ?', username));
  await verify(body.password, old?.password_hash);
  return db.tx(async q => {
    const [team] = await q(`SELECT id, slug, name, audit FROM gq_teams
      WHERE id = ? AND active_at > ? FOR UPDATE`, old.team_id, Date.now() - month);
    if (!team) credentials();
    const [member] = await q(`SELECT id, username, role FROM gq_members
      WHERE id = ? AND team_id = ? AND password_hash = ?`, old.id, team.id, old.password_hash);
    if (!member) credentials();
    // A direct Studio login remains compatible with existing brand teams.
    if (body.scope === 'visuals' && !visuals.has(team.slug)) {
      fail(403, '請到 Studio 登入這個團隊。 | Sign in to this team on Studio.');
    }
    return issue(q, { team, member }, 'login', token);
  });
}

async function changePassword(db, body, token) {
  const { member } = await db.tx(q => session(q, token));
  await verify(body.current, member.password_hash);
  if (body.password === body.current) fail(422, '請使用不同的新密碼。 | Choose a different password.');
  const hash = await passwordHash(body.password);
  return db.tx(async q => {
    const viewer = await session(q, token);
    if (viewer.member.password_hash !== member.password_hash) expired();
    await q('UPDATE gq_members SET password_hash = ? WHERE id = ?', hash, member.id);
    await q('DELETE FROM gq_sessions WHERE member_id = ?', member.id);
    return issue(q, viewer, 'password');
  });
}

async function manageMembers(db, op, body, token) {
  async function owner(q) {
    const viewer = await session(q, token);
    if (viewer.member.role !== 'owner') denied();
    return viewer;
  }
  let username, hash;
  if (op === 'add') {
    const { team } = await db.tx(owner);
    if (body.role !== 'staff' && !(body.role === 'guest' && guestSystems.has(team.slug))) denied();
    username = usernameOf(body.username);
    hash = await passwordHash(body.password);
  } else if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/.test(body.id)) {
    invalid();
  }
  return db.tx(async q => {
    const viewer = await owner(q);
    const { team } = viewer;
    const current = await roster(q, team.id);
    if (op === 'add') {
      if (current.length >= 10) fail(409, '每個試用團隊最多 10 人。 | A team can have up to 10 members.');
      if (team.slug === 'proof' && body.role === 'guest' && current.some(user => user.role === 'guest')) {
        fail(409, '每份報價僅限一位客戶。 | This quote already has a client.');
      }
      await createMember(q, team.id, username, hash, body.role);
    } else {
      const target = current.find(user => user.id === body.id);
      if (!target || target.role === 'owner') denied();
      username = target.username;
      await q('DELETE FROM gq_members WHERE team_id = ? AND id = ?', team.id, target.id);
    }
    await audit(q, viewer, op + ':' + username);
    return { data: await profile(q, viewer) };
  });
}

function encode(state) {
  if (!state || typeof state !== 'object' || typeof state.then === 'function') throw new Error('Invalid domain state');
  const data = JSON.stringify(state);
  if (Buffer.byteLength(data) > 1024 * 1024) {
    fail(422, '展示空間已滿。 | Demo storage is full.');
  }
  return data;
}

async function accessState(q, token, sandbox, slug, domain, command) {
  const viewer = token ? await session(q, token) : null;
  if (!systems.has(slug) || (viewer && viewer.team.slug !== slug)) denied();
  if (!viewer && (!sandbox || typeof sandbox !== 'string')) invalid();
  const actor = viewer ? { id: viewer.member.id, role: viewer.member.role } : { id: 'demo', role: 'demo' };
  let row;
  if (viewer) {
    [row] = await q('SELECT version, data FROM gq_teams WHERE id = ?', viewer.team.id);
    if (row.data === null) {
      if (command) conflict();
      row.data = encode(domain.seed());
      await q('UPDATE gq_teams SET data = ? WHERE id = ?', row.data, viewer.team.id);
    }
  } else {
    [row] = await q('SELECT data, version, updated FROM demos WHERE sandbox = ? AND slug = ?', sandbox, slug);
    if (!row || Number(row.updated) <= Date.now() - week) {
      if (command) conflict();
      const now = Date.now();
      await q(`INSERT INTO demos (sandbox, slug, version, data, updated)
        VALUES (?, ?, 0, ?, ?) ON CONFLICT (sandbox, slug) DO UPDATE
        SET data = excluded.data, version = 0, updated = excluded.updated WHERE demos.updated <= ?`,
      sandbox, slug, encode(domain.seed()), now, now - week);
      [row] = await q('SELECT data, version FROM demos WHERE sandbox = ? AND slug = ?', sandbox, slug);
    }
  }
  let state = JSON.parse(row.data);
  if (command) {
    if (row.version !== command.version) conflict();
    if (typeof command.action !== 'string' || command.action.length > 80 || !command.action.trim()) invalid();
    if (command.action === '__reset' && !['owner', 'demo'].includes(actor.role)) denied();
    state = domain.run(state, command, actor);
    const data = encode(state);
    const [saved] = viewer
      ? await q(`UPDATE gq_teams SET version = version + 1, data = ?
        WHERE id = ? AND version = ? RETURNING version`, data, viewer.team.id, row.version)
      : await q(`UPDATE demos SET version = version + 1, data = ?, updated = ?
        WHERE sandbox = ? AND slug = ? AND version = ? RETURNING version`,
      data, Date.now(), sandbox, slug, row.version);
    if (!saved) conflict();
    row.version = saved.version;
    if (viewer) await audit(q, viewer, 'app:' + command.action);
  }
  return { state: domain.project(state, actor), version: row.version, actor };
}

export async function openWorkspace(options = {}) {
  const db = await openDatabase({ databasePath: ':memory:', ...options });
  let nextCleanup = 0;
  async function clean() {
    const now = Date.now();
    if (now < nextCleanup) return;
    nextCleanup = now + 3600000;
    await db.tx(async q => {
      await q('DELETE FROM gq_sessions WHERE expires_at <= ?', now);
      await q('DELETE FROM gq_teams WHERE active_at <= ?', now - month);
      await q('DELETE FROM demos WHERE updated <= ?', now - week);
    });
  }
  async function account(op, body = {}, token = '') {
    if (!body || typeof body !== 'object' || Array.isArray(body)) invalid();
    await clean();
    if (op === 'register') return register(db, body, token);
    if (op === 'login') return login(db, body, token);
    if (op === 'password') return changePassword(db, body, token);
    if (op === 'add' || op === 'remove') return manageMembers(db, op, body, token);
    if (op !== 'me' && op !== 'logout') fail(404, '無此操作。 | Operation not found.');
    if (!token) return { data: { user: null } };
    return db.tx(async q => {
      const viewer = await session(q, token, false);
      if (viewer && op === 'me') return { data: await profile(q, viewer) };
      if (viewer) {
        await q('DELETE FROM gq_sessions WHERE digest = ?', digest(token));
        await audit(q, viewer, 'logout');
      }
      return { data: { user: null }, token: null };
    });
  }
  async function access(token, sandbox, slug, domain, command) {
    await clean();
    return db.tx(q => accessState(q, token, sandbox, slug, domain, command));
  }
  return { account, access, close: db.close };
}
