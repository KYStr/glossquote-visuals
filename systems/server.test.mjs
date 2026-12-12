import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';
import { createSystemServer } from './server.mjs';

const fixtureDomain = `
  export function seed() { return { count: 0 }; }
  export function apply(state, action, payload) {
    if (action === 'oversize') return { data: 'a'.repeat(1024 * 1024) };
    state.count += payload.count;
    if (action !== 'increment' || !Number.isSafeInteger(payload.count)) {
      throw new Error('請輸入整數。 / Enter an integer.');
    }
    return state;
  }
`;

async function setup(t) {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'gq-systems-fixture-'));
  const databasePath = join(root, 'state.sqlite');
  let server;
  async function stop() {
    if (server?.listening) {
      server.close();
      await once(server, 'close');
    }
  }
  t.after(async () => {
    await stop();
    const target = await realpath(root);
    assert.equal(dirname(target), parent);
    assert.match(basename(target), /^gq-systems-fixture-[a-z0-9]+$/i);
    await rm(target, { recursive: true, maxRetries: 3 });
  });
  await mkdir(join(root, 'public', 'ember'), { recursive: true });
  await mkdir(join(root, 'domains'));
  await writeFile(join(root, 'public', 'index.html'), '<h1>Demo</h1>');
  await writeFile(join(root, 'public', 'ember', 'index.html'), '<h1>Ember</h1>');
  await writeFile(join(root, 'public', 'app.mjs'), 'export const x = 1;');
  await writeFile(join(root, 'public', '.hidden.js'), 'hidden');
  await writeFile(join(root, 'public', 'private.sqlite'), 'private');
  for (const name of ['ember', 'relay']) await writeFile(join(root, 'domains', name + '.mjs'), fixtureDomain);
  await symlink(join(root, 'domains'), join(root, 'public', 'outside'), 'junction');

  async function restart() {
    await stop();
    server = createSystemServer({ root, databasePath });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  await restart();
  const get = (path, cookie = '', options = {}) => fetch('http://127.0.0.1:' + server.address().port + path, {
    ...options,
    headers: { cookie, ...options.headers },
  });
  const post = (cookie, command, headers = {}) => get('/api/ember', cookie, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(command),
  });
  return { get, post, restart, port: server.address().port };
}

const increment = { version: 0, action: 'increment', payload: { count: 5 } };
const initial = { state: { count: 0 }, version: 0 };
const updated = { state: { count: 5 }, version: 1 };
const cookieFor = result => result.headers.get('set-cookie').split(';')[0];

test('HTML and API establish an isolated cookie, scoped to each project and persisted on restart', async t => {
  const { get, post, restart } = await setup(t);
  const page = await get('/');
  assert.equal(await page.text(), '<h1>Demo</h1>');
  assert.match(page.headers.get('set-cookie'), /HttpOnly; SameSite=Strict; Max-Age=604800/);
  const first = cookieFor(page);
  const second = cookieFor(await get('/api/ember'));
  assert.notEqual(first, second);
  const reads = await Promise.all([get('/api/ember', first), get('/api/ember', first)]);
  for (const result of reads) {
    assert.equal(result.headers.get('set-cookie'), null);
    assert.deepEqual(await result.json(), initial);
  }
  assert.deepEqual(await (await post(first, increment)).json(), updated);
  assert.deepEqual(await (await get('/api/ember', second)).json(), initial);
  assert.deepEqual(await (await get('/api/relay', first)).json(), initial);
  await restart();
  assert.deepEqual(await (await get('/api/ember', first)).json(), updated);
  const reset = await post(first, { version: 1, action: '__reset' });
  assert.deepEqual(await reset.json(), { state: initial.state, version: 2 });
  assert.equal((await post(first, increment)).status, 409);
});

test('concurrent writes apply once and invalid commands leave the saved state intact', async t => {
  const { get, post } = await setup(t);
  const cookie = cookieFor(await get('/api/ember'));
  const writes = await Promise.all([post(cookie, increment), post(cookie, increment)]);
  assert.deepEqual(writes.map(w => w.status).sort(), [200, 409]);
  const rejected = await post(cookie, { ...increment, version: 1, action: 'reject' });
  assert.equal(rejected.status, 422);
  assert.deepEqual(await rejected.json(), { error: '請輸入整數。 / Enter an integer.' });
  assert.equal((await post(cookie, { action: 'oversize', version: 1 })).status, 422);
  assert.equal((await post(cookie, { version: 1, action: 'increment', payload: [] })).status, 422);
  assert.equal((await post(cookie, { input: 'x'.repeat(65536) })).status, 413);
  assert.equal((await post(cookie, increment, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post(cookie, increment, { Origin: 'https://unrelated.invalid' })).status, 403);
  assert.deepEqual(await (await get('/api/ember', cookie)).json(), updated);
});

test('only public assets and available whitelisted domains are served', async t => {
  const { get, port } = await setup(t);
  const page = await get('/ember?lang=en');
  assert.equal(new URL(page.url).pathname, '/ember/');
  assert.equal(new URL(page.url).search, '?lang=en');
  assert.equal(await page.text(), '<h1>Ember</h1>');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  const module = await get('/app.mjs');
  assert.match(module.headers.get('content-type'), /javascript/);
  assert.equal(module.headers.get('set-cookie'), null);
  assert.equal((await get('/api/ember', '', { method: 'DELETE' })).status, 405);
  for (const path of ['/api/unknown', '/api/bloom', '/domains/ember.mjs', '/outside/ember.mjs',
    '/private.sqlite', '/.hidden.js', '/%2e%2e%2fdomains/ember.mjs', '/%5cdomains/ember.mjs', '/%ff']) {
    assert.equal((await get(path)).status, 404, path);
  }
  assert.equal((await get('/api/ember')).status, 200);
  const req = request({ hostname: '127.0.0.1', port, path: '/', headers: { Host: 'foreign.invalid' } });
  req.end();
  const [result] = await once(req, 'response');
  result.resume();
  assert.equal(result.statusCode, 403);
});
