// node systems/flows/brand-teams.mjs [morrow pogo sill]
// Defaults to isolated SQLite in memory. An authorized GQ_BASE_URL run creates
// one disposable ArtQA1214- team per selected site. Never persist account data.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';

const target = process.env.GQ_BASE_URL?.replace(/\/$/, '');
assert(!target || target === 'https://demo.glossquote.com', 'Unexpected deployment origin');
const hex = bytes => randomBytes(bytes).toString('hex');
const credentials = () => ({username:'qa_' + hex(9), password:hex(20)});

const sites = {
  morrow: {
    rows:'orders', initial:'requested',
    steps:[['accept','accepted'], ['arrange','making'], ['ready','ready'], ['collect','collected']],
    create(_, alias) {
      const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Taipei'}).format(Date.now() + 2 * 86400000);
      return {action:'place', payload:{flower:'velvet', size:'classic', day,
        alias, message:'花和月光，送給你。', requestId:randomUUID()}};
    },
    verify(row) {
      assert(row.total === 3480 && row.message === '花和月光，送給你。', 'Bouquet price and card');
    },
  },
  pogo: {
    rows:'orders', initial:'placed', steps:[['pick','picked'], ['ship','shipped']],
    create:(_, nickname) => ({action:'place', payload:{
      size:6, mix:{mandarin:1, lime:2, guava:3}, nickname, requestId:randomUUID(),
    }}),
    verify(row, before, after) {
      assert(row.subtotal === 390 && row.shipping === 80 && row.total === 470, 'Mixed box price');
      for (const [flavor, count] of Object.entries(row.mix)) {
        assert.equal(before.stock[flavor] - after.stock[flavor], count, 'Reserved stock');
      }
    },
  },
  sill: {
    rows:'bookings', initial:'pending', steps:[['confirm','confirmed'], ['complete','completed']],
    create({busy}, alias) {
      // Take a free late-afternoon slot on a studio day from the public calendar.
      const slot = busy.map(value => value.slice(0, 10) + 'T16:30').find(value => !busy.includes(value));
      assert(slot, 'Missing available studio day');
      return {action:'book', payload:{reference:'tide', use:'home', level:'light', area:18, alias, slot}};
    },
    verify(row) {
      assert.deepEqual(row.estimate.total, [882000,1260000], 'Design and construction estimate');
    },
  },
};

let server, base = target;
function session(role) {
  let cookie, actor;
  const authCookie = target ? '__Host-gq_team=' : 'gq_team=';
  return async (path, body, status = 200) => {
    const label = role + ' ' + path + (body?.action ? ' ' + body.action : '');
    const headers = {Origin:base, 'Content-Type':'application/json'};
    if (cookie) headers.Cookie = cookie;
    if (actor && body?.action) headers['X-GQ-Actor'] = actor;
    const res = await fetch(base + '/api/' + path, {
      method:body ? 'POST' : 'GET', headers, body:JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(15000),
    });
    assert.equal(res.status, status, label + ' (expected ' + status + ', got ' + res.status + ')');
    const data = await res.json().catch(() => assert.fail(label + ' returned invalid JSON'));
    if (status !== 200) {
      assert(data.error && !data.state && !data.user, label + ' disclosed data on failure');
      return;
    }
    if (path === 'team/register' || path === 'team/login') {
      const header = res.headers.getSetCookie().find(value => value.startsWith(authCookie));
      assert(header && /; HttpOnly/i.test(header) && /; SameSite=Strict/i.test(header) &&
        (!target || /; Secure/i.test(header)), label + ' session cookie');
      cookie = header.split(';')[0];
      assert(data.user?.role === role && data.user.id, label + ' role');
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
  const name = 'ArtQA1214-' + hex(8);
  const team = await owner('team/register', {slug, name, ...credentials()});
  if (target) console.log('Disposable fixture',slug,name);
  assert(team.team.slug === slug && team.members.length === 1, 'New team');
  async function add(role) {
    const login = credentials();
    const roster = await owner('team/add', {role, ...login});
    const request = session(role);
    const {user} = await request('team/login', login);
    assert(roster.members.some(row => row.id === user.id && row.role === role), 'Roster membership');
    return {request, id:user.id};
  }
  const {request:staff, id:staffId} = await add('staff');
  const {request:guest, id:guestId} = await add('guest');
  const {request:other} = await add('guest');
  const initial = await guest(slug);
  const marker = 'QA' + hex(2) + 'x' + hex(2);
  const create = {version:initial.version, ...site.create(initial.state, marker)};
  const placed = await guest(slug, create);
  const rows = data => data.state[site.rows];
  assert(rows(placed).length === 1, 'Guest must see exactly their own record');
  const [record] = rows(placed);
  const key = row => row.code ?? row.id;
  const targetRow = row => row.code ? {code:row.code} : {id:row.id, revision:row.revision};
  const id = key(record);
  assert(id && (record.alias ?? record.nickname) === marker, 'New record missing');
  const check = (data, status) => {
    const found = rows(data).filter(row => key(row) === id);
    assert(found.length === 1 && (found[0].stage ?? found[0].status) === status,
      'Expected single record at ' + status);
    return found[0];
  };
  const isolated = async () => {
    const data = await other(slug);
    const payload = JSON.stringify(data);
    assert(!rows(data).length && !payload.includes(marker) && !payload.includes(guestId) && !payload.includes(id),
      'Second guest received private data');
  };
  check(placed, site.initial);
  site.verify(record, initial.state, placed.state);
  const received = await staff(slug);
  check(received, site.initial);
  assert(!JSON.stringify(received.state).includes(guestId), 'Internal guest ID disclosed');
  await isolated();
  await guest(slug, create, 409);
  let version = placed.version;
  let payload = targetRow(record);
  await guest(slug, {...create, version}, 422);
  await staff(slug, {...create, version}, 403);
  await guest('ember', undefined, 403);
  await staff('team/add', {role:'staff', ...credentials()}, 403);
  for (const request of [guest, staff]) await request(slug, {version, action:'__reset'}, 403);
  await guest(slug, {version, action:site.steps[0][0], payload}, 403);
  await other(slug, {version, action:'cancel', payload}, 403);
  for (const [action, status] of site.steps) {
    const updated = await staff(slug, {version, action, payload});
    assert.equal(updated.version, ++version, action + ' version');
    const visible = await guest(slug);
    assert.equal(visible.version, version, action + ' not synced');
    payload = targetRow(check(visible, status));
  }
  check(await owner(slug), site.steps.at(-1)[1]);
  await isolated();
  const {audit} = await owner('team/me');
  for (const action of [create.action, ...site.steps.map(([op]) => op)]) {
    assert(audit.some(event => event.action === 'app:' + action), 'Missing owner audit entry for ' + action);
  }
  await owner('team/remove', {id:staffId});
  await staff(slug, undefined, 401);
  await staff(slug, {version, action:site.steps[0][0], payload}, 401);
  return {slug, statuses:[site.initial, ...site.steps.map(step => step[1])],
    guestIsolation:true, roleChecks:true, staleWriteBlocked:true, duplicateBlocked:true, audit:true, revocation:true};
}

const selected = process.argv.slice(2);
const tests = selected.length ? [...new Set(selected)] : Object.keys(sites);
assert(tests.every(slug => Object.hasOwn(sites, slug)), 'Expected morrow, pogo or sill');
const checks = [];
try {
  if (!target) {
    const {createSystemServer} = await import('../server.mjs');
    server = createSystemServer({databasePath:':memory:'});
    assert(await server.ready, 'In-memory workspace failed');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  for (const slug of tests) {
    console.log('Checking', slug);
    checks.push(await exercise(slug));
    console.log('PASS', slug);
  }
  const dir = new URL('../../.runs/brands/qa-team/', import.meta.url);
  await mkdir(dir, {recursive:true});
  const source = target ? 'deployment' : 'memory';
  await writeFile(new URL(source + '-' + tests.join('-') + '.json', dir),
    JSON.stringify({when:new Date().toISOString(), source, checks}, null, 2) + '\n');
} finally {
  server?.close();
}
