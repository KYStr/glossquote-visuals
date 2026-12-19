import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { openDatabase, postgresConnection } from './db.mjs';
import { openWorkspace } from './workspace.mjs';

const password = randomUUID();
const account = { username: 'Owner_1', password, slug: 'ember', name: '炭町 1' };
const staff = { username: 'Staff-one', role: 'staff', password };
const guest = { username: 'Guest.one', role: 'guest', password };
const sandbox = value => createHash('sha256').update(value).digest('hex');
const wrong = (promise, status) => assert.rejects(promise, error =>
  error.status === status && error.message.includes(' | '));
const increment = version => ({ action: 'increment', payload: {}, version });
const domain = {
  seed() { return { count: 0, private: 'owner only' }; },
  run(state, command, actor) {
    if (command.action === '__reset') return this.seed();
    if (command.action === 'oversize') return { data: 'x'.repeat(1024 * 1024) };
    if (command.action !== 'increment') throw new Error('Invalid command');
    state.count++;
    state.last = actor.id;
    return state;
  },
  project(state, actor) {
    return ['staff', 'guest'].includes(actor.role) ? { count: state.count } : state;
  },
};

async function setup(t) {
  // Each test owns a new schema, never the application's public tables.
  let options;
  if (process.env.GQ_TEST_POSTGRES) {
    const postgresUrl = process.env.GQ_TEST_POSTGRES;
    const testSchema = 'gq_test_' + randomUUID().replaceAll('-', '');
    const admin = await postgresConnection(postgresUrl);
    try {
      await admin`CREATE SCHEMA ${admin(testSchema)}`;
    } finally {
      await admin.end();
    }
    options = { postgresUrl, testSchema };
  } else {
    const dir = await mkdtemp(join(tmpdir(), 'gq-workspace-'));
    options = { databasePath: join(dir, 'test.sqlite') };
  }
  const instances = new Set();
  async function connect(open = openWorkspace) {
    const instance = await open(options);
    instances.add(instance);
    return instance;
  }
  async function close(instance) {
    await instance.close();
    instances.delete(instance);
  }
  t.after(async () => {
    for (const instance of instances) await close(instance);
    if (options.testSchema) {
      const admin = await postgresConnection(options.postgresUrl);
      try {
        await admin`DROP SCHEMA ${admin(options.testSchema)} CASCADE`;
      } finally {
        await admin.end();
      }
    } else {
      await rm(options.databasePath, { force: true });
      // Remove just the newly created directory after closing the SQLite handles.
      const { rmdir } = await import('node:fs/promises');
      await rmdir(join(options.databasePath, '..'));
    }
  });
  return { ws: await connect(), connect, close };
}

test('anonymous data survives restart, remains scoped and honors previous demos rows', async t => {
  const { ws, connect, close } = await setup(t);
  const anon = sandbox('visitor');
  const store = await connect(openDatabase);
  await store.tx(q => q('INSERT INTO demos(sandbox,slug,version,data,updated) VALUES(?,?,?,?,?)',
    anon, 'ember', 3, JSON.stringify({ count: 123 }), Date.now()));
  const read = server => server.access('', anon, 'ember', domain);
  assert.deepEqual(await read(ws), { actor: { id: 'demo', role: 'demo' }, version: 3, state: { count: 123 } });
  await ws.access('', anon, 'ember', domain, increment(3));
  await close(ws);
  const fresh = await connect();
  assert.equal((await read(fresh)).state.count, 124);
  assert.equal((await fresh.access('', anon, 'proof', domain)).state.count, 0);
  assert.equal((await fresh.access('', sandbox('other'), 'ember', domain)).state.count, 0);
  await store.tx(q => q('UPDATE demos SET updated = 0 WHERE sandbox = ?', anon));
  await wrong(fresh.access('', anon, 'ember', domain, increment(4)), 409);
  assert.equal((await read(fresh)).state.count, 0);
});

test('registration validates fields, refuses duplicates atomically and stores digests only', async t => {
  const { ws, connect } = await setup(t);
  for (const invalid of [
    { name: ' ' }, { name: 'a'.repeat(41) }, { name: 'a\0b' }, { slug: 'invalid' }, { username: 'x' },
    { username: 'Chris@test' }, { username: 'a'.repeat(33) }, { password: 'short' }, { password: 'a'.repeat(97) },
  ]) await wrong(ws.account('register', { ...account, ...invalid }), 422);
  assert.deepEqual((await ws.account('me')).data, { user: null });
  const { data, token } = await ws.account('register', account);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(data.members, [data.user]);
  assert.deepEqual(data.team, { name: account.name, slug: account.slug });
  assert.equal(data.user.username, 'owner_1');
  assert.equal(data.user.role, 'owner');
  assert.equal(data.audit[0].action, 'register');
  assert.deepEqual((await ws.account('me', {}, token)).data, data);
  assert.equal(JSON.stringify(data).includes(password), false);
  assert.equal(JSON.stringify(data).includes(token), false);
  await wrong(ws.account('register', { ...account, username: 'OWNER_1' }), 409);
  const store = await connect(openDatabase);
  const [entry] = await store.tx(q => q(`SELECT m.password_hash, s.digest, (SELECT COUNT(*) FROM gq_teams) AS n
    FROM gq_members m JOIN gq_sessions s ON m.id = s.member_id`));
  assert.equal(Number(entry.n), 1);
  assert.notEqual(entry.password_hash, password);
  assert.equal(entry.digest, sandbox(token));
});

test('rejected Visuals login leaves existing sessions and both team histories intact', async t => {
  const { ws, connect } = await setup(t);
  const studio = await ws.account('register', account);
  const brand = { ...account, username: 'designer', slug: 'sill', name: 'Sill' };
  const visuals = await ws.account('register', brand);
  const store = await connect(openDatabase);
  const sessions = async () => Array.from(await store.tx(q => q('SELECT digest FROM gq_sessions ORDER BY digest')), row => row.digest);
  const before = await sessions();
  const login = { username: account.username, password, scope: 'visuals' };
  await wrong(ws.account('login', { ...login, password: randomUUID() }, visuals.token), 401);
  await wrong(ws.account('login', login, visuals.token), 403);
  assert.deepEqual(await sessions(), before);
  for (const result of [studio, visuals]) {
    assert.deepEqual((await ws.account('me', {}, result.token)).data, result.data);
  }
  assert.equal((await ws.account('login', { ...login, username: brand.username })).data.team.slug, brand.slug);
  assert.equal((await ws.account('login', brand)).data.team.slug, brand.slug);
  assert.equal((await ws.account('login', account)).data.team.slug, account.slug);
});

test('two application processes share a team, reject stale commands and roll back failed projections', async t => {
  const { ws, connect } = await setup(t);
  const other = await connect();
  const owner = await ws.account('register', account);
  await ws.account('add', staff, owner.token);
  const colleague = await other.account('login', staff);
  assert.equal(colleague.data.user.role, 'staff');
  assert.equal(colleague.data.members, undefined);
  assert.equal(colleague.data.audit, undefined);
  const read = token => ws.access(token, '', 'ember', domain);
  assert.equal((await read(owner.token)).state.private, 'owner only');
  assert.deepEqual((await read(colleague.token)).state, { count: 0 });
  await wrong(ws.access(colleague.token, '', 'ember', domain, { action: '__reset', version: 0 }), 403);
  await wrong(ws.access(owner.token, '', 'relay', domain), 403);
  const concurrent = await Promise.allSettled([
    ws.access(owner.token, '', 'ember', domain, increment(0)),
    other.access(colleague.token, '', 'ember', domain, increment(0)),
  ]);
  assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(concurrent.find(result => result.status === 'rejected').reason.status, 409);
  const one = await read(owner.token);
  assert.equal(one.state.count, 1);
  assert.equal(one.version, 1);
  await wrong(other.access(colleague.token, '', 'ember', domain, { action: 'oversize', version: 1 }), 422);
  const broken = { ...domain, project() { throw new Error('Projection failed'); } };
  await assert.rejects(other.access(colleague.token, '', 'ember', broken, increment(1)), /Projection failed/);
  assert.deepEqual(await read(owner.token), one);
  await other.access(colleague.token, '', 'ember', domain, increment(1));
  assert.equal((await read(owner.token)).state.last, colleague.data.user.id);
  const second = await ws.account('register', { ...account, username: 'secondOwner' });
  assert.equal((await read(second.token)).state.count, 0);
  assert.equal((await ws.access('', sandbox('private'), 'ember', domain)).state.count, 0);
  const history = (await ws.account('me', {}, owner.token)).data.audit;
  assert.equal(history.filter(event => event.action === 'app:increment').length, 2);
  assert.equal(history[0].username, colleague.data.user.username);
  assert.ok(Number.isFinite(Date.parse(history[0].at)));
});

test('member management enforces owner, team and guest constraints and invalidates removed sessions', async t => {
  const { ws } = await setup(t);
  const first = await ws.account('register', { ...account, slug: 'proof' });
  const second = await ws.account('register', { ...account, slug: 'relay', username: 'other' });
  const add = (user, token) => ws.account('add', user, token);
  const remove = (id, token) => ws.account('remove', { id }, token);
  await wrong(add(guest, second.token), 403);
  await wrong(add({ ...guest, role: 'owner' }, first.token), 403);
  await wrong(remove(first.data.user.id, first.token), 403);
  const attempts = await Promise.allSettled([
    add(guest, first.token), add({ ...guest, username: 'alternate' }, first.token),
  ]);
  assert.equal(attempts.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(attempts.find(r => r.status === 'rejected').reason.status, 409);
  const user = attempts.find(r => r.status === 'fulfilled').value.data.members[1];
  const login = { username: user.username, password };
  const client = await ws.account('login', login);
  await wrong(add(staff, client.token), 403);
  await wrong(remove(first.data.user.id, client.token), 403);
  await wrong(remove(user.id, second.token), 403);
  await remove(user.id, first.token);
  assert.deepEqual(await ws.account('me', {}, client.token), { data: { user: null }, token: null });
  await wrong(ws.access(client.token, sandbox('anonymous'), 'proof', domain), 401);
  await wrong(ws.account('login', login), 401);
  const again = await add({ ...login, role: 'guest' }, first.token);
  assert.notEqual(again.data.members[1].id, user.id);
  await wrong(ws.access(client.token, '', 'proof', domain), 401);
});

test('password change rotates the token, ends previous sessions and rejects obsolete credentials', async t => {
  const { ws } = await setup(t);
  const owner = await ws.account('register', account);
  const phone = await ws.account('login', account);
  const next = randomUUID();
  await wrong(ws.account('password', { current: randomUUID(), password: next }, phone.token), 401);
  const changed = await ws.account('password', { current: password, password: next }, phone.token);
  assert.notEqual(changed.token, phone.token);
  await wrong(ws.access(phone.token, '', 'ember', domain), 401);
  await wrong(ws.access(owner.token, '', 'ember', domain), 401);
  assert.equal((await ws.account('me', {}, changed.token)).data.user.id, phone.data.user.id);
  await wrong(ws.account('login', account), 401);
  const login = await ws.account('login', { ...account, password: next });
  assert.deepEqual(await ws.account('logout', {}, login.token), { data: { user: null }, token: null });
  await wrong(ws.access(login.token, '', 'ember', domain), 401);
});

test('audit is bounded, and inactive teams and expired sessions are rejected', async t => {
  const { ws, connect } = await setup(t);
  const owner = await ws.account('register', account);
  const access = cmd => ws.access(owner.token, '', 'ember', domain, cmd);
  await access();
  for (let i = 0; i < 51; i++) await access(increment(i));
  assert.equal((await ws.account('me', {}, owner.token)).data.audit.length, 50);
  const store = await connect(openDatabase);
  await store.tx(q => q('UPDATE gq_sessions SET expires_at = 0'));
  await wrong(access(), 401);
  const fresh = await ws.account('login', account);
  await store.tx(q => q('UPDATE gq_teams SET active_at = 0'));
  await wrong(ws.access(fresh.token, '', 'ember', domain), 401);
  await wrong(ws.account('login', account), 401);
  const restarted = await connect();
  assert.deepEqual((await restarted.account('me', {}, fresh.token)).data, { user: null });
  assert.equal((await store.tx(q => q('SELECT id FROM gq_members'))).length, 0);
  assert.equal((await store.tx(q => q('SELECT digest FROM gq_sessions'))).length, 0);
});
