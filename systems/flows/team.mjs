// Isolated browser profiles with independent account cookies. Runs against an
// in-memory server by default. For an authorized deployment, set GQ_BASE_URL
// and list the slugs to exercise (defaults to ember only for a remote host).
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const slugs = ['ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof'];
const selected = process.argv.slice(2);
const target = process.env.GQ_BASE_URL;
const tests = selected.length ? [...new Set(selected)] : target ? ['ember'] : slugs;
assert(tests.every(slug => slugs.includes(slug)), 'Unknown system');
const output = new URL('../../.runs/team/cross/' + (target ? 'remote/' : ''), import.meta.url);
await mkdir(output, { recursive:true });
let server, base, browser;
const checks = [];
const problems = [];
const desktop = {width:1440, height:900};
const mobile = {width:390, height:844};
const token = () => randomBytes(16).toString('hex');
const credentials = () => ({ username:'qa_' + token().slice(0, 18), password:token() });

async function start() {
  if (target) {
    const url = new URL(target);
    assert(!url.username && !url.password && url.pathname === '/' && !url.search && !url.hash,
      'GQ_BASE_URL must be a plain origin');
    assert(url.protocol === 'https:' || ['127.0.0.1','localhost'].includes(url.hostname), 'HTTPS required');
    base = url.origin;
  } else {
    const { createSystemServer } = await import('../server.mjs');
    server = createSystemServer({databasePath:':memory:'});
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  browser = await chromium.launch({channel:'chrome', headless:true});
}

async function api(context, path, data, expected = 200) {
  // No traces, request bodies, cookie values, login names or credentials in reports.
  const response = await context.request.fetch('/api/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: {Origin:base, Referer:base + '/team/'},
    data, maxRedirects:0,
  }).catch(() => { throw new Error('Request failed for /api/' + path); });
  const code = response.status();
  assert([expected].flat().includes(code), path + ' returned ' + code + ', expected ' + expected);
  if (code === 200 || code === 201) return response.json();
}

async function profile(viewport = desktop, storageState) {
  const small = viewport === mobile;
  const context = await browser.newContext({
    baseURL:base, viewport, storageState, isMobile:small, hasTouch:small,
    timezoneId:'Asia/Taipei', reducedMotion:'reduce',
  });
  context.setDefaultTimeout(target ? 18000 : 12000);
  return context;
}

async function owner(slug) {
  const context = await profile();
  const me = await api(context, 'team/register', {name:'示範小隊', slug, ...credentials()}, [200,201]);
  assert.equal(me.user.role, 'owner');
  assert.equal(me.team.slug, slug);
  return context;
}

async function member(admin, role, viewport) {
  const identity = credentials();
  const added = await api(admin, 'team/add', {role, ...identity}, [200,201]);
  const record = added.members.find(m => m.username === identity.username && m.role === role);
  assert(record, role + ' missing from roster');
  const context = await profile(viewport);
  const me = await api(context, 'team/login', identity);
  assert.equal(me.user.role, role);
  assert(me.user.id === record.id);
  assert(!me.members?.length && !me.audit?.length, 'Roster or audit disclosure');
  return {context,id:record.id};
}

async function enter(context, slug, role, hash = '') {
  const page = await context.newPage();
  page.on('pageerror', error => problems.push([slug,role,error.name]));
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400) problems.push([slug,role,path,response.status()]);
  });
  const [response] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api/' + slug && r.request().method() === 'GET'),
    page.goto('/' + slug + '/' + hash),
  ]);
  assert.equal(response.status(), 200, slug + ' bootstrap');
  const data = await response.json();
  assert.equal(data.actor?.role, role, slug + ' role');
  assert(data.state && Number.isInteger(data.version));
  await page.waitForFunction(() => {
    const main = document.querySelector('main') || document.querySelector('#app');
    return main && main.innerText.trim().length > 25 && !main.querySelector('.loading');
  });
  await page.evaluate(() => document.fonts.ready);
  const roleName = {owner:'負責人', staff:'同事', guest:'顧客'}[role];
  assert((await page.locator('gq-demo footer span').innerText()).includes(roleName), slug + ' footer role');
  assert.equal(await page.locator('gq-demo .reset').isVisible(), role === 'owner', slug + ' reset permission');
  return page;
}

async function save(page, label) {
  const width = page.viewportSize().width;
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const png = await page.screenshot({
    animations:'disabled', fullPage:true,
    mask:[page.getByText(/qa_[a-f0-9]{18}/),page.locator('input[type=password]')],
  });
  await writeFile(new URL(label + '-' + width + '.png', output), png);
  assert(overflow <= 1, label + ' overflow ' + overflow + 'px @' + width);
  assert.equal(await page.locator('gq-demo [role=alert]:visible').count(), 0, label + ' error notice');
  checks.push({screen:label,width});
}

async function clickCommand(page, selector, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api/ember' &&
      r.request().method() === 'POST' && r.request().postDataJSON()?.action === action),
    page.locator(selector).click(),
  ]);
  assert.equal(response.status(), 200, 'UI command ' + action);
  return response.json();
}

async function ember(admin, staff, guest) {
  const other = await owner('ember');
  const otherGuest = await member(admin, 'guest', mobile);
  const kitchen = await enter(staff.context, 'ember', 'staff', '#kitchen');
  await kitchen.locator('.lane.new').waitFor();
  const supervisor = await enter(admin, 'ember', 'owner', '#kitchen');
  await supervisor.locator('.lane.new').waitFor();
  const phone = await enter(guest.context, 'ember', 'guest');
  await phone.locator('[data-act=detail][data-id=moriawase]').waitFor();
  await save(phone, 'ember-guest-menu');
  assert.equal(await phone.locator('[href="#kitchen"]').count(),0);
  // Hold a sentinel on each original document. A reload cannot count as live sync.
  for (const page of [kitchen,supervisor,phone]) await page.evaluate(() => {window.originalPage = true;});
  await phone.click('[data-act=detail][data-id=moriawase]');
  await phone.click('#dish [data-act=flavor][data-id=salt]');
  await phone.click('#dish [data-delta="1"]');
  await phone.click('#dish [data-act=save]');
  await phone.click('#bar');
  await phone.locator('#table:visible').selectOption('12');
  const note = '醬料另放 ' + token().slice(0,6);
  await phone.locator('#note:visible').fill(note);
  const placed = await clickCommand(phone,'[data-act=place]:visible','placeOrder');
  const order = placed.state.orders.find(row => row.note === note);
  assert(order && order.table === 12 && order.total === 640 && order.status === 'new');
  const received = page => page.locator('.lane.new .ticket').filter({hasText:note}).waitFor();
  await Promise.all([received(kitchen),received(supervisor)]);
  await save(kitchen, 'ember-staff-received');
  await save(supervisor, 'ember-owner-received');
  for (const context of [other,otherGuest.context]) {
    const result = await api(context, 'ember');
    assert(!JSON.stringify(result.state).includes(note), 'Order disclosed outside intended audience');
  }
  await api(guest.context, 'stockroom', undefined, 403);
  await api(guest.context, 'ember', {version:placed.version,action:'acceptOrder',payload:{id:order.id}}, 403);
  await api(staff.context, 'team/add', {role:'staff', ...credentials()}, 403);
  await api(staff.context, 'ember', {version:placed.version,action:'__reset',payload:{}}, 403);
  await api(staff.context, 'ember', {version:placed.version,action:'updateDish',
    payload:{id:'moriawase',price:340}}, 403);
  const key = '[data-id="' + order.id + '"]';
  await clickCommand(kitchen,'[data-act=acceptOrder]' + key,'acceptOrder');
  const status = state => phone.locator('.ticket.' + state).filter({hasText:note}).waitFor();
  await status('cooking');
  await clickCommand(kitchen,'[data-act=serveOrder]' + key,'serveOrder');
  await status('served');
  for (const page of [kitchen,supervisor,phone]) assert(await page.evaluate(() => window.originalPage));
  await save(phone,'ember-guest-served');
  await phone.reload();
  await status('served');
  const snapshot = await api(admin, 'ember');
  assert.equal(snapshot.state.orders.filter(row => row.note === note).length, 1);
  const bill = {action:'checkout',payload:{table:12,orderIds:[order.id],tendered:1000}};
  const paid = await api(staff.context, 'ember', {version:snapshot.version,...bill});
  assert.equal(paid.state.lastReceipt?.change, 360);
  assert(!paid.state.receipts);
  await api(staff.context, 'ember', {version:paid.version,...bill}, 422);
  const own = await api(guest.context, 'ember');
  assert(own.state.orders.find(row => row.id === order.id)?.paidAt);
  assert(!own.state.receipts && !own.state.lastReceipt);
  const final = await api(admin, 'ember');
  assert.equal(final.state.receipts.filter(row => row.orderIds.includes(order.id)).length, 1);
  const me = await api(admin,'team/me');
  assert(me.audit.some(event => event.action === 'app:checkout'));
  // Close the UI so a background poll cannot consume the revoked session first.
  await kitchen.close();
  await api(admin, 'team/remove', {id:staff.id});
  await api(staff.context,'ember',undefined,401);
  const restricted = await enter(guest.context, 'ember', 'guest', '#kitchen');
  assert.equal(await restricted.locator('.lane.new,[data-act=acceptOrder],[data-act=serveOrder]').count(),0);
  checks.push({flow:'ember', live:['guest order → staff and owner','cooking → guest','served → guest'],
    total:640, change:360, duplicateCheckoutBlocked:true, persisted:true,teamIsolation:true,guestIsolation:true,permissionChecks:true,revocation:true});
}

async function exercise(slug) {
  const admin = await owner(slug);
  const staff = await member(admin,'staff',desktop);
  const guest = ['stockroom','relay'].includes(slug) ? null : await member(admin,'guest',mobile);
  if (slug === 'ember') return ember(admin,staff,guest);
  if (!guest) await api(admin,'team/add',{role:'guest', ...credentials()},403);
  for (const [role,account] of [['staff',staff],['guest',guest]]) {
    if (!account) continue;
    const page = await enter(account.context,slug,role);
    await save(page, slug + '-' + role);
    const restricted = {stockroom:'editSupplier',bloom:'setRate',relay:'reconcile',kiln:'settle',proof:'issue'};
    const current = await api(account.context,slug);
    await api(account.context,slug,{version:current.version,action:restricted[slug],payload:{}},403);
    const alternate = await profile(role === 'guest' ? desktop : mobile, await account.context.storageState());
    await save(await enter(alternate,slug,role), slug + '-' + role);
    checks.push({flow:slug,role,denied:restricted[slug]});
  }
}

try {
  await start();
  for (const slug of tests) {
    try {
      await exercise(slug);
      assert.deepEqual(problems,[]);
      console.log('PASS',slug);
    } catch (error) {
      console.error('Failed',slug,problems);
      throw error;
    } finally {
      await Promise.all(browser.contexts().map(context => context.close()));
    }
  }
  await writeFile(new URL('report.json',output),JSON.stringify({
    when:new Date().toISOString(), browser:'Chrome ' + browser.version(),
    source:target ? 'GQ_BASE_URL' : 'in-memory', tests, checks,
  }, null, 2) + '\n');
} finally {
  await browser?.close();
  server?.close();
}
