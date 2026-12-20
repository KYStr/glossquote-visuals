// Independent UI acceptance: node systems/flows/booking.mjs [bloom|kiln]
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';

const output = resolve(import.meta.dirname, '../../.runs/systems/booking');
const button = (root, name) => root.getByRole('button', { name, exact:true });

async function submit(page, control, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method() === 'POST' && r.request().postDataJSON().action === action),
    control.tap(),
  ]);
  const result = await response.json();
  assert.equal(response.status(), 200, result.error);
  return result.state;
}

async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, name + ' overflow: ' + overflow);
  await page.screenshot({path:resolve(output, name + '.png'), animations:'disabled'});
}

async function bloom(page) {
  const alias = '雨舟';
  await page.locator('[data-service=cut]').tap();
  await page.locator('.people .choice').filter({hasText:'Mina'}).tap();
  await page.locator('#booking [data-day]').nth(2).tap();
  await page.locator('#booking [data-time="600"]').tap();
  await page.locator('#alias').fill(alias);
  const booking = await submit(page, button(page, '確認預約'), 'book');
  const appointment = booking.events.find(e => e.alias === alias);
  assert.equal(appointment.start,600);
  assert.equal(appointment.end,660);
  await page.getByRole('heading',{name:'預約成功'}).waitFor();
  await capture(page, 'bloom-confirmed');
  await button(page, '查看櫃檯排班').tap();
  await page.locator('[data-event="' + appointment.id + '"]').tap();
  const sheet = page.locator('#sheet');
  await button(sheet, '改期').tap();
  await sheet.locator('[data-time="840"]').tap();
  const revised = await submit(page, button(sheet,'確認改期'), 'reschedule');
  const moved = revised.events.find(e => e.id === appointment.id);
  assert.equal(moved.start,840);
  assert.equal(moved.end,900);
  assert.equal(moved.revision,2);
  await page.locator('#sheet').waitFor({state:'hidden'});
  await page.locator('.notice').getByText(/14:00/).waitFor();
  await capture(page, 'bloom-desk');
  await page.reload();
  await button(page, '預約查詢').tap();
  await page.locator('#search').fill(alias);
  const result = page.locator('.record').filter({hasText:alias});
  await result.waitFor();
  const text = await result.innerText();
  assert.match(text,/已改期/);
  assert.match(text,/14:00.*15:00/);
  assert.match(text,/Mina/);
  assert.ok(text.includes('B' + appointment.id));
  await capture(page, 'bloom-reopened');
  await button(page,'新增預約').tap();
  await page.locator('[data-service=cut]').tap();
  await page.locator('.people .choice').filter({hasText:'Mina'}).tap();
  await page.locator('#booking [data-day="' + appointment.date + '"]').tap();
  const openings = await page.locator('#booking [data-time]').evaluateAll(nodes => nodes.map(node => Number(node.dataset.time)));
  assert.ok(openings.includes(600), 'The previous appointment must be available again');
  assert.ok(!openings.includes(840) && !openings.includes(870), 'The new appointment cannot be double-booked');
  assert.ok(openings.includes(900), 'The next non-overlapping appointment should remain available');
  return {reference:'B' + appointment.id, date:appointment.date, initial:'10:00', revised:'14:00', text, openings};
}

async function kiln(page) {
  const alias = '夏汐';
  const popup = page.locator('#popup');
  await page.locator('#book-cup').tap();
  await page.locator('#alias').fill(alias);
  await button(popup, '增加人數').tap();
  const booked = await submit(page,button(popup, '確認報名'),'register');
  const group = booked.bookings.find(b => b.alias === alias);
  assert.equal(group.status, 'confirmed');
  assert.equal(group.seats, 2);
  await button(popup,'前往老師後台').waitFor();
  await capture(page, 'kiln-confirmed');
  await button(popup,'前往老師後台').tap();
  await page.locator('#checkIn-' + group.id).tap();
  const checked = await submit(page,button(popup,'確認簽到'),'checkIn');
  assert.equal(checked.bookings.find(b => b.id === group.id).status,'checkedIn');
  await popup.waitFor({state:'hidden'});
  await page.locator('#feedback').getByText(/已簽到/).waitFor();
  await capture(page,'kiln-teacher');
  await page.reload();
  await page.locator('#tab-mine').tap();
  await page.locator('#content').getByText(alias,{exact:false}).first().waitFor();
  const text = await page.locator('#content .record').filter({hasText:alias}).innerText();
  assert.match(text, /已簽到/);
  await capture(page,'kiln-reopened');
  const queueAlias = '草莓小組';
  await page.goto(new URL('/kiln/',page.url()).href);
  await page.locator('#book-vase').tap();
  await page.locator('#alias').fill(queueAlias);
  await button(popup, '增加人數').tap();
  const queued = await submit(page,button(popup,'確認加入候補'),'waitlist');
  const wait = queued.bookings.find(b => b.alias === queueAlias);
  assert.equal(wait.status,'waiting');
  const singles = queued.bookings.filter(b => b.sessionId === wait.sessionId && b.seats === 1 && b.status === 'confirmed');
  assert.ok(singles.length >= 2, 'Expected two single-seat bookings in the full demo class');
  await button(popup,'前往老師後台').tap();
  for (const [index, single] of singles.slice(0,2).entries()) {
    await page.locator('#cancel-' + single.id).tap();
    const roster = await submit(page,button(popup,'確認取消'),'cancel');
    const current = roster.bookings.find(b => b.id === wait.id);
    assert.equal(current.status, index === 0 ? 'waiting' : 'confirmed');
    if (index === 1) assert.equal(current.promotedBy,single.id);
    await popup.waitFor({state:'hidden'});
  }
  await page.locator('#checkIn-' + wait.id).waitFor();
  await page.reload();
  await page.locator('#tab-mine').tap();
  await page.locator('#content').getByText(queueAlias,{exact:false}).first().waitFor();
  const promoted = await page.locator('#content .record').filter({hasText:queueAlias}).innerText();
  assert.match(promoted,/已遞補正取/);
  await capture(page,'kiln-promoted');
  return {session:group.sessionId, count:group.seats, reference:group.id, text, promoted};
}

const tests = {bloom,kiln};
const requested = process.argv.slice(2);
if (requested.some(slug => !Object.hasOwn(tests,slug))) throw Error('Choose bloom or kiln');
await mkdir(output,{recursive:true});
const server = createSystemServer({databasePath:':memory:'});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({channel:'chrome',headless:true});
  for (const slug of requested.length ? requested : Object.keys(tests)) {
    const viewport = {width:390,height:844};
    const context = await browser.newContext({viewport, hasTouch:true, isMobile:true, locale:'zh-TW', timezoneId:'Asia/Taipei'});
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    const report = {slug,viewport,browser:browser.version(),date:new Date().toISOString(),errors};
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {if (!r.ok() && r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname);});
    try {
      await page.goto(origin + '/' + slug + '/');
      report.outcome = await tests[slug](page);
      assert.deepEqual(errors,[]);
      report.status = 'PASS';
    } catch (error) {
      report.status = 'FAIL';
      report.error = error.message;
      await page.screenshot({path:resolve(output,slug+'-failure.png')});
      console.error(error.message, await page.locator('body').innerText().then(text=>text.slice(0,600)));
      process.exitCode = 1;
    } finally {
      console.log(slug, report.status,errors);
      await writeFile(resolve(output,slug+'.json'),JSON.stringify(report,null,2)+'\n');
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
