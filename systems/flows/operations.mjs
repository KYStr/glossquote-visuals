// Run with: node --test systems/flows/operations.mjs
// All writes go through the real web UI to a disposable in-memory database.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';

const output = resolve(import.meta.dirname, '../../.runs/systems/operations');
let browser, server, base;
before(async () => {
  await mkdir(output, {recursive: true});
  server = createSystemServer({databasePath: ':memory:'});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({channel: 'chrome', headless: true});
});
after(async () => {
  await browser?.close();
  server?.close();
});

async function run(slug, width, flow) {
  const mobile = width < 768;
  const context = await browser.newContext({
    viewport: {width, height: width === 320 ? 568 : mobile ? 844 : 900},
    hasTouch: mobile, isMobile: mobile, locale: 'zh-TW', timezoneId: 'Asia/Taipei',
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  const endpoint = base + '/api/' + slug;
  const errors = [];
  async function screen(name) {
    // Let Chrome's transient blue touch highlight fade before saving visual evidence.
    if (mobile) await page.waitForTimeout(380);
    await page.screenshot({
      path: resolve(output, slug + '-' + width + '-' + name + '.png'),
      animations: 'disabled'
    });
    if (name === 'failed') return;
    const overflow = await page.evaluate(() => {
      const surface = document.querySelector('dialog[open]') || document.documentElement;
      return surface.scrollWidth - surface.clientWidth;
    });
    assert.ok(overflow < 2, name + ' horizontal overflow: ' + overflow);
  }
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => errors.push(request.url() + ' ' + request.failure()?.errorText));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  const press = target => mobile ? target.tap() : target.click();
  async function submit(target, action) {
    const [response] = await Promise.all([
      page.waitForResponse(res => res.url() === endpoint && res.request().method() === 'POST'),
      press(target)
    ]);
    assert.equal(response.request().postDataJSON().action, action);
    const body = await response.json();
    assert.equal(response.status(), 200, body.error);
    return body.state;
  }
  async function reopen() {
    const [response] = await Promise.all([
      page.waitForResponse(res => res.url() === endpoint && res.request().method() === 'GET'),
      page.reload()
    ]);
    return (await response.json()).state;
  }
  try {
    await page.goto(base + '/' + slug + '/');
    const styled = await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.href && sheet.cssRules.length));
    assert.ok(styled, 'Missing application stylesheet: ' + slug);
    await flow({page, press, submit, screen, reopen});
    assert.deepEqual(errors, []);
  } catch (error) {
    await screen('failed');
    if (errors.length) console.error(errors);
    throw error;
  } finally {
    await context.close();
  }
}

async function stockroom({page, press, submit, screen, reopen}) {
  const dialog = page.locator('#detail');
  const action = name => dialog.locator('[data-action="' + name + '"]');
  await press(page.locator('header a[href="#catalog"]'));
  await press(page.locator('button[data-action="sale"][data-id="ID-008"]'));
  await dialog.locator('[name="customer"]').fill('示範烘豆所');
  await dialog.locator('[name="qty"]').fill('70');
  assert.match(await dialog.locator('#quote').innerText(), /37,800/);
  const saleState = await submit(dialog.locator('[type="submit"]'), 'sale');
  const sale = saleState.sales.at(-1);
  assert.equal(sale.total, 37800);
  assert.equal(sale.status, 'short');
  assert.equal(sale.items[0].short, 6);
  await press(action('warehouse'));
  await dialog.getByText('缺貨，待入庫').waitFor();
  assert.equal(await action('ship').count(), 0);
  await screen('short');
  await press(action('purchase'));
  assert.equal(await dialog.locator('[name="qty"]').inputValue(), '6');
  const purchaseState = await submit(dialog.locator('[type="submit"]'), 'purchase');
  const po = purchaseState.purchases.at(-1);
  assert.equal(po.total, 1920);
  assert.equal(purchaseState.sales.at(-1).status, 'short');
  const received = await submit(action('receive'), 'receive');
  assert.equal(received.moves.at(-1).balance, 70);
  assert.equal(received.sales.at(-1).status, 'ready');
  await press(dialog.locator('.link-row[data-id="' + sale.id + '"]'));
  const sent = await submit(action('ship'), 'ship');
  assert.equal(sent.sales.at(-1).status, 'shipped');
  await press(action('history'));
  await page.locator('#results').getByText(sale.id).waitFor();
  const restored = await reopen();
  assert.deepEqual(restored.moves.slice(-2).map(m => [m.ref, m.delta, m.balance]),
    [[po.id, 6, 70], [sale.id, -70, 0]]);
  assert.equal(restored.sales.at(-1).status, 'shipped');
  await page.locator('#q').fill('ID-008');
  const ledger = page.locator('#results');
  await ledger.getByText(sale.id).waitFor();
  assert.match(await ledger.innerText(), new RegExp(po.id));
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    press(page.locator('[data-action="export"]'))
  ]);
  const csv = await readFile(await download.path(), 'utf8');
  assert.match(csv, new RegExp(sale.id + '.*"-70","0"'));
  assert.match(csv, new RegExp(po.id + '.*"6","70"'));
  assert.doesNotMatch(csv, /ET-042/);
  await screen('ledger');
}

async function relay({page, press, submit, screen, reopen}) {
  const modal = page.locator('#panel');
  const submitForm = (id, action = id) => submit(modal.locator('#' + id + ' [type="submit"]'), action);
  await press(page.locator('button[data-role="desk"]'));
  await press(page.locator('button[data-new=""]'));
  await modal.locator('[name="customer"]').fill('測試小屋');
  await modal.locator('[name="address"]').fill('示範街 8 號');
  await modal.locator('[name="issue"]').fill('冷氣漏水');
  await modal.locator('[name="slot"]').selectOption('13:00');
  const created = await submitForm('create');
  const id = created.jobs[0].id;
  assert.equal(created.jobs[0].status, 'pending');
  await modal.locator('#assign').waitFor();
  assert.ok(await modal.locator('[value="chen"]').isDisabled());
  await press(modal.locator('label.candidate').filter({hasText:'林子安'}));
  const assigned = await submitForm('assign');
  assert.equal(assigned.jobs[0].tech, 'lin');
  await press(modal.locator('[data-field="lin"]'));
  await submit(modal.locator('[data-action="accept"]'), 'accept');
  await submit(modal.locator('[data-action="arrive"]'), 'arrive');
  const rows = modal.locator('.line-item');
  await rows.first().locator('[name="name"]').fill('到府檢修');
  await rows.first().locator('[name="price"]').fill('900');
  await press(modal.locator('[data-add]'));
  await rows.last().locator('[name="kind"]').selectOption('part');
  await rows.last().locator('[name="name"]').fill('排水管');
  await rows.last().locator('[name="qty"]').fill('2');
  await rows.last().locator('[name="price"]').fill('165');
  assert.equal(await modal.locator('#total').innerText(), 'NT$1,230');
  await modal.locator('[name="summary"]').fill('換管後試機，排水正常。');
  const finished = await submitForm('finish');
  assert.equal(finished.jobs[0].total, 1230);
  await press(modal.locator('[data-review]'));
  await press(modal.locator('[name="verified"]'));
  await screen('review');
  await submitForm('close');
  await modal.locator('[data-print]').waitFor();
  const restored = await reopen();
  const job = restored.jobs.find(row => row.id === id);
  assert.deepEqual(job.history.map(event => event.status),
    ['pending','assigned','accepted','onsite','review','closed']);
  assert.equal(job.total, 1230);
  assert.equal(job.invoice, 'INV-' + id);
  await page.locator('#query').fill(id);
  await press(page.locator('#rows button[data-job="' + id + '"]'));
  await modal.locator('[data-print]').waitFor();
  const receipt = await modal.locator('.receipt').innerText();
  assert.match(receipt, new RegExp(job.invoice));
  assert.match(receipt, /NT\$1,230/);
  assert.match(receipt, /排水正常/);
  assert.equal(await modal.locator('button[type="submit"]').count(), 0);
  await screen('closed');
}

for (const width of [1440, 390, 320]) {
  const mode = width === 1440 ? 'desktop' : 'touch ' + width;
  test('Stockroom: sale, replenish, dispatch and export · ' + mode, () => run('stockroom', width, stockroom));
  test('Relay: intake, assign, repair, verify and reopen · ' + mode, () => run('relay', width, relay));
}
