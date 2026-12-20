// node systems/flows/edition-teams.mjs [keyform groove pelagic]
// Defaults to an in-memory workspace. An authorized GQ_BASE_URL run creates
// one disposable team per site. Log its exact name but never tokens or logins.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';

const target = process.env.GQ_BASE_URL?.replace(/\/$/, '');
assert(!target || target === 'https://visuals.glossquote.com', 'Unexpected deployment origin');
const hex = bytes => randomBytes(bytes).toString('hex');
const credentials = () => ({username:'qa_' + hex(9), password:hex(20)});

const sites = {
  keyform: {
    initial:'placed',
    steps:[['accept','accepted'], ['assemble','built'], ['deliver','delivered']],
    create() {
      const options = {shell:'flare', caps:'mist', stem:'tactile', kit:'travel'};
      return {action:'place', payload:{nickname:'QA' + hex(5), options, requestId:randomUUID()}};
    },
    verify(row, payload) {
      assert.equal(row.nickname, payload.nickname);
      assert.deepEqual(row.options, payload.options);
      assert.equal(row.total, 4280 + 680 + 320 + 380 + 690);
    },
  },
  pelagic: {
    initial:'reserved', steps:[['checkIn','checked']],
    create({used}) {
      // The second seeded evening session starts with just one place left.
      const slot = Object.keys(used).find(key => used[key] === 23);
      assert(slot, 'Missing low-capacity session');
      const [date,time] = slot.split('T');
      return {action:'book', payload:{date, time, adult:0, concession:1, requestId:randomUUID()}};
    },
    verify(row, payload, before, after) {
      const slot = payload.date + 'T' + payload.time;
      assert.equal(row.total, 320);
      assert.equal(before.used[slot], 23);
      assert.equal(after.used[slot], 24);
    },
    soldOut:true,
  },
  groove: {
    soldOut:true, initial:'held',
    steps:[['prepare','ready'], ['collect','collected']],
    create() {
      return {action:'place', payload:{alias:'Juno', record:'red', edition:'color', qty:2, requestId:randomUUID()}};
    },
    verify(row, payload, before, after) {
      assert.equal(row.alias, payload.alias);
      assert.equal(row.total, (980 + 200) * 2);
      assert.equal(before.stock.red.color - after.stock.red.color, 2);
      assert.equal(before.stock.red.black, after.stock.red.black);
    },
  },
};

let server, origin = target;
function session(role) {
  let cookie, actor;
  const cookieName = target ? '__Host-gq_team=' : 'gq_team=';
  return async function request(path, body, expected = 200) {
    const label = role + ' ' + path + (body?.action ? ' ' + body.action : '');
    const headers = {Origin:origin, 'Content-Type':'application/json'};
    if (cookie) headers.Cookie = cookie;
    if (actor && body?.action) headers['X-GQ-Actor'] = actor;
    const response = await fetch(origin + '/api/' + path, {
      method:body ? 'POST' : 'GET', headers, body:JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(15000),
    });
    assert.equal(response.status, expected, label);
    assert.match(response.headers.get('cache-control') || '', /no-store/i, label + ' cache policy');
    const data = await response.json();
    if (expected !== 200) {
      assert(data.error && !data.state && !data.user, label + ' response exposed team data');
      return;
    }
    if (path === 'team/register' || path === 'team/login') {
      const header = response.headers.getSetCookie().find(value => value.startsWith(cookieName));
      assert(header && /; HttpOnly/i.test(header) && /; SameSite=Strict/i.test(header) &&
        (!target || /; Secure/i.test(header)), label + ' invalid session cookie');
      cookie = header.split(';')[0];
      assert(data.user?.role === role && data.user.id, label + ' wrong login');
      actor = data.user.id;
      if (role !== 'owner') assert(!data.members && !data.audit, label + ' exposed owner data');
    } else if (!path.startsWith('team/')) {
      assert(data.actor?.role === role && data.actor.id === actor, label + ' wrong actor');
    }
    return data;
  };
}

async function exercise(slug) {
  const site = sites[slug];
  const owner = session('owner');
  const name = 'EditionQA-' + hex(8);
  if (target) console.log('Disposable fixture', slug, name);
  const team = await owner('team/register', {slug, name, ...credentials()});
  assert(team.team.slug === slug && team.team.name === name && team.members.length === 1, 'New team scope');

  async function invite(role) {
    const login = credentials();
    const roster = await owner('team/add', {role, ...login});
    const request = session(role);
    const {user} = await request('team/login', login);
    assert(roster.members.some(row => row.id === user.id && row.role === role), 'Roster membership');
    return {request, id:user.id};
  }
  const {request:staff, id:staffId} = await invite('staff');
  const {request:guest, id:guestId} = await invite('guest');
  const {request:other} = await invite('guest');
  const rows = data => data.state.orders;
  const initial = await guest(slug);
  assert.equal(rows(initial).length, 0, 'Guest can see seeded orders');
  const create = {version:initial.version, ...site.create(initial.state)};
  const placed = await guest(slug, create);
  assert.equal(placed.version, initial.version + 1);
  assert.equal(rows(placed).length, 1);
  const [record] = rows(placed);
  const id = record.id;
  assert(id, 'Missing record ID');
  const ref = row => ({id:row.id, revision:row.revision});
  function check(data, status) {
    const match = rows(data).filter(row => row.id === id);
    assert.equal(match.length, 1);
    assert.equal(match[0].stage ?? match[0].status, status);
    return match[0];
  }
  async function isolated() {
    const data = await other(slug);
    const json = JSON.stringify(data);
    assert(!rows(data).length && !json.includes(guestId) && !json.includes(id),
      'Second guest received private data');
  }
  check(placed, site.initial);
  site.verify(record, create.payload, initial.state, placed.state);
  const received = await staff(slug);
  const picked = check(received, site.initial);
  assert(!('total' in picked) && !('requestId' in picked), 'Staff received private order fields');
  assert(!JSON.stringify(received.state).includes(guestId), 'Internal guest ID disclosed');
  await isolated();

  // No rejected write may consume a version, reserve capacity or enter the audit.
  let version = placed.version;
  let payload = ref(record);
  await guest(slug, create, 409);
  await guest(slug, {...create, version}, 422);
  if (site.soldOut) {
    await other(slug, {...create, version, payload:{...create.payload, requestId:randomUUID()}}, 422);
  }
  await staff(slug, {...create, version}, 403);
  await guest('morrow', undefined, 403);
  await staff('team/add', {role:'staff', ...credentials()}, 403);
  for (const who of [guest, staff]) await who(slug, {version, action:'__reset'}, 403);
  await guest(slug, {version, action:site.steps[0][0], payload}, 403);
  await other(slug, {version, action:'cancel', payload}, 403);
  assert.deepEqual((await guest(slug)).state, placed.state, 'Rejected write changed the booking or stock');

  for (const [action, status] of site.steps) {
    const updated = await staff(slug, {version, action, payload});
    assert.equal(updated.version, ++version, action + ' version');
    check(updated, status);
    const visible = await guest(slug);
    assert.equal(visible.version, version, action + ' not synced');
    payload = ref(check(visible, status));
  }
  await staff(slug, {version, action:site.steps.at(-1)[0], payload}, 422);
  const fulfilled = await owner(slug);
  assert.equal(fulfilled.version, version);
  check(fulfilled, site.steps.at(-1)[1]);
  await isolated();
  const {audit} = await owner('team/me');
  const actions = audit.map(event => event.action).filter(op => op.startsWith('app:')).reverse();
  assert.deepEqual(actions, [create.action, ...site.steps.map(([op]) => op)].map(op => 'app:' + op));
  await owner('team/remove', {id:staffId});
  await staff(slug, undefined, 401);
  await staff(slug, {version, action:site.steps[0][0], payload}, 401);
  console.log('PASS', slug, [site.initial, ...site.steps.map(([,status]) => status)].join(' -> '),
    'guest isolation, role checks, stale and duplicate requests, audit, revocation');
}

const selected = process.argv.slice(2);
const tests = selected.length ? [...new Set(selected)] : Object.keys(sites);
assert(tests.every(slug => Object.hasOwn(sites, slug)), 'Expected ' + Object.keys(sites).join(', '));
try {
  if (!target) {
    const {createSystemServer} = await import('../server.mjs');
    server = createSystemServer({databasePath:':memory:'});
    assert(await server.ready, 'In-memory workspace failed');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  // Nine auth POSTs per fixture. Keep headroom under 30/min and five
  // registrations per 10 min. Never retry a POST if the network times out.
  const start = Date.now();
  for (const [index, slug] of tests.entries()) {
    if (target && index === 2) await wait(Math.max(0, start + 62000 - Date.now()));
    await exercise(slug);
  }
} finally {
  server?.close();
}
