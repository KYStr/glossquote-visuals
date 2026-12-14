import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';

const evidence = new URL('../../.runs/systems/sales/',import.meta.url);
await mkdir(evidence,{recursive:true});
const server = createSystemServer({databasePath:':memory:'});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({channel:'chrome',headless:true});
const exceptions = [];
async function save(page, name) {
  const image = await page.screenshot({fullPage:true,animations:'disabled'});
  await writeFile(new URL(name+'.png',evidence),image);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),false,name);
}
async function click(page, selector) {
  await page.locator(selector).first().click();
}
async function command(page,selector,action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method()==='POST' && r.request().postDataJSON().action===action),
    click(page,selector)
  ]);
  const data = await response.json();
  assert.equal(response.status(),200,action + ' ' + (data.error || ''));
  return data.state;
}
async function download(page,selector) {
  const saved = page.waitForEvent('download');
  await click(page,selector);
  return readFile(await (await saved).path(),'utf8');
}
async function studio(page) {
  await page.goto(origin + '/');
  assert.equal(await page.locator('.project').count(),6);
  assert.equal(await page.locator('[data-filter=brand],.feature').count(),0);
  for (const id of ['bloom','stockroom','ember']) {
    await click(page,'[data-print='+id+']');
    assert.equal(await page.locator('.paper').getAttribute('href'),'/'+id+'/');
    assert.match(await page.locator('.order-type').textContent(),/單/);
  }
  await click(page,'.feed');
  assert.equal(await page.locator('.paper').getAttribute('href'),'/bloom/');
  for (const category of ['sales','ops','booking']) {
    await click(page,'[data-filter='+category+']');
    assert.equal(await page.locator('.project:visible').count(),2);
  }
  await click(page,'.brief');
  await click(page,'#plan [type=submit]');
  assert.match(await page.locator('#message').innerText(),/請先/);
  for (const product of ['ember','proof']) await page.check('input[value='+product+']');
  await page.fill('#notes','開店前核對昨日帳目');
  const document = await download(page,'#plan [type=submit]');
  assert.doesNotMatch(document,/花卡預覽|混搭箱|設計費與工程試算/);
  assert.match(document,/昨日帳目/);
  assert.match(document,/廚房接單/);
  assert.match(document,/客戶回覆/);
  assert.doesNotMatch(document,/異動明細/);
  await save(page,'studio-brief');
  await page.keyboard.press('Escape');
  await click(page,'#language');
  await page.getByText('Try the systems').waitFor();
  await click(page,'.project.proof');
  await page.locator('html[lang=en] [data-action=send]').waitFor();
}
async function proof(page) {
  await page.goto(origin+'/proof/');
  await page.locator('[data-field=discount]').fill('10');
  const sent = await command(page,'[data-action=send]','send');
  const v2 = sent.versions.at(-1);
  assert.equal(v2.total,Math.round(v2.subtotal*0.9));
  await page.locator('.commands [data-action=client]').waitFor();
  await click(page,'.commands [data-action=client]');
  await click(page,'.commands [data-action=request]');
  await page.fill('dialog textarea','再加一張海報');
  await command(page,'dialog [type=submit]','request');
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  await click(page,'[data-action=designer]');
  await click(page,'[data-action=revise]');
  await command(page,'dialog [type=submit]','revise');
  await click(page,'.items li:nth-child(2) [data-action=plus]');
  const v3 = (await command(page,'[data-action=send]','send')).versions.at(-1);
  assert.equal(v3.version,3);
  assert(v3.total>v2.total);
  await page.locator('.commands [data-action=client]').waitFor();
  await click(page,'.commands [data-action=client]');
  await click(page,'[data-action=approve]');
  await command(page,'dialog [type=submit]','approve');
  await page.reload();
  await page.locator('[data-action=download]').waitFor();
  const html = await download(page,'[data-action=download]');
  assert(html.includes(v3.total.toLocaleString('en-US')));
  assert.equal(await page.locator('[data-field=price]').count(),0);
  await save(page,'proof-final');
  await click(page,'gq-demo .reset');
  await Promise.all([page.waitForEvent('load'), click(page,'gq-demo .confirm')]);
  const reset = await (await page.request.get(origin + '/api/proof')).json();
  assert.equal(reset.state.versions.length,2);
  await click(page,'[data-action=designer]');
  await page.locator('[data-action=send]').waitFor();
  console.log('PASS proof: sent → changes → v3 → locked → HTML → reset', v3.total);
}
async function ember(page, mobile) {
  const kitchen = await page.context().newPage();
  try {
    await page.goto(origin+'/ember/');
    await page.locator('[data-act=detail]').first().waitFor();
    await kitchen.goto(origin+'/ember/#kitchen');
    await kitchen.locator('.lane.new').waitFor();
    await click(page,'[data-act=detail][data-id=moriawase]');
    await click(page,'#dish [data-act=flavor][data-id=salt]');
    await click(page,'#dish [data-delta="1"]');
    await click(page,'#dish [data-act=save]');
    if (mobile) await click(page,'#bar');
    await page.locator('#table:visible').selectOption('12');
    await page.locator('#note:visible').fill('醬料另放');
    const order = (await command(page,'[data-act=place]:visible','placeOrder')).orders[0];
    assert.equal(order.table,12);
    assert.equal(order.total,640);
    assert.equal(order.items[0].flavor,'salt');
    const button = '[data-id="'+order.id+'"]';
    await command(kitchen,'[data-act=acceptOrder]'+button,'acceptOrder');
    await command(kitchen,'[data-act=serveOrder]'+button,'serveOrder');
    await page.locator('.ticket.served').filter({hasText:'醬料另放'}).waitFor();
    await page.reload();
    await page.locator('.ticket.served').filter({hasText:'醬料另放'}).waitFor();
    await save(page,'ember-served');
    await save(kitchen,'ember-kitchen');
    console.log('PASS ember: 2 portions, NT$640, kitchen received → served, two tabs and reload');
  } finally { await kitchen.close(); }
}
try {
  for (const [name, flow, mobile] of [['studio',studio,true],['proof',proof,false],['ember',ember,true]]) {
    if (process.argv.length>2 && !process.argv.slice(2).includes(name)) continue;
    const context = await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,timezoneId:'Asia/Taipei'});
    context.setDefaultTimeout(6000);
    context.on('page', tab=>tab.on('pageerror',error=>exceptions.push(error.message)));
    const p = await context.newPage();
    try { await flow(p,mobile); console.log('PASS',name); }
    catch (error) { console.error(exceptions); await save(p,name+'-error'); throw error; }
    finally { await context.close(); }
  }
  assert.deepEqual(exceptions,[]);
} finally {
  await browser.close();
  server.close();
}
