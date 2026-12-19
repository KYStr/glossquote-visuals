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
const categories = {
  sales:['ember','loaf','proof'],
  booking:['bloom','kiln'],
  ops:['relay','stay','stockroom']
};
const slugs = Object.values(categories).flat().sort();

async function checkTarget(locator, label) {
  await locator.waitFor({state:'visible'});
  const box = await locator.boundingBox();
  assert(box && box.width >= 44 && box.height >= 44,
    label + ' must be at least 44×44, got ' + JSON.stringify(box));
  return box;
}
async function checkNavigation(page, english) {
  await page.evaluate(() => document.fonts.ready);
  const expected = 'https://visuals.glossquote.com/' + (english ? 'en/' : 'zh-hant/');
  const shortcut = page.locator('header [data-visuals]');
  const footer = page.locator('footer a[href^="https://visuals.glossquote.com/"]');
  for (const link of [shortcut,footer]) {
    assert.equal(await link.count(),1);
    assert(await link.isVisible());
    assert.equal(await link.evaluate(element=>element.href),expected);
  }
  const label = english ? 'Visuals' : '視覺作品';
  assert((await shortcut.innerText()).includes(label));
  const {width} = page.viewportSize();
  const box = await checkTarget(shortcut,label + ' at ' + width);
  assert(box.x >= width/2 && box.x+box.width <= width+1 && box.y >= 0 && box.y+box.height <= 120,
    label + ' not in the top-right corner at ' + width + ': ' + JSON.stringify(box));
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // Hit-test the live control without leaving the isolated local demo.
  if (width<=390) await shortcut.tap({trial:true});
  else await shortcut.click({trial:true});
  for (const selector of ['#search','button[data-pick=loaf]','button[data-pick=stay]']) {
    await checkTarget(page.locator(selector),selector+' at '+width);
  }
  await writeFile(new URL('studio-'+(english?'en':'zh')+'-'+width+'.png',evidence),
    await page.screenshot({animations:'disabled'}));
}
async function checkResults(page, expected) {
  const links = page.locator('.project:visible');
  const visible = await links.evaluateAll(els=>els.map(a=>a.pathname.split('/')[1]).sort());
  assert.deepEqual(visible,expected);
  assert.deepEqual(await page.locator('button[data-pick]:visible').evaluateAll(
    els=>els.map(el=>el.dataset.pick).sort()),expected);
  assert.equal(await page.locator('#no-results').isVisible(),!expected.length);
}
async function checkSelection(page, selected) {
  const enabled = [...selected].sort();
  const review = page.locator('#review-brief');
  if (!await page.locator('#planner').isVisible()) {
    assert.equal(await review.isVisible(),Boolean(enabled.length));
    if (enabled.length) {
      await checkTarget(review,'Review selected workflows');
      assert.equal(Number(await review.locator('b').textContent()),enabled.length);
    }
  }
  assert.deepEqual(await page.locator('#choices input[name=system]:checked').evaluateAll(
    inputs=>inputs.map(input=>input.value).sort()),enabled);
  for (const slug of slugs) {
    assert.equal(await page.locator('button[data-pick='+slug+']').getAttribute('aria-pressed'),
      String(enabled.includes(slug)),slug+' selection must match the brief');
  }
}
async function studio(page) {
  await page.goto(origin + '/');
  await page.locator('.project').first().waitFor();
  assert.equal(await page.locator('[data-filter=brand],.feature').count(),0);
  assert.equal(await page.locator('#choices input[name=system]').count(),slugs.length);
  for (const width of [320,390,768,1440]) {
    const context = await browser.newContext({viewport:{width,height:width===320?568:width===390?844:900},
      isMobile:width<=390,hasTouch:width<=390,timezoneId:'Asia/Taipei'});
    try {
      const view = await context.newPage();
      view.setDefaultTimeout(6000);
      view.on('pageerror',error=>exceptions.push(error.message));
      await view.goto(origin+'/');
      await checkNavigation(view,false);
      await click(view,'#language');
      await view.locator('html[lang=en] .project').first().waitFor();
      await checkNavigation(view,true);
    } finally { await context.close(); }
  }
  for (const id of ['bloom','stockroom','ember']) {
    await click(page,'[data-print='+id+']');
    assert.equal(await page.locator('.paper').getAttribute('href'),'/'+id+'/');
    assert.match(await page.locator('.order-type').textContent(),/單/);
  }
  await click(page,'.feed');
  assert.equal(await page.locator('.paper').getAttribute('href'),'/bloom/');
  await checkResults(page,slugs);
  await checkSelection(page,[]);
  for (const [category,items] of Object.entries(categories)) {
    await page.locator('[data-filter='+category+']').tap();
    await checkResults(page,items);
  }
  await click(page,'[data-filter=all]');
  const search = page.locator('#search');
  for (const [term,slug] of [['抽成','bloom'],['候補','kiln'],['驗房','stay']]) {
    await search.fill(term);
    await page.locator('.project.'+slug+':visible').waitFor();
    await checkResults(page,[slug]);
    await checkTarget(page.locator('#clear-search'),'Clear search');
    await page.locator('#clear-search').tap();
    assert.equal(await search.inputValue(),'');
    await checkResults(page,slugs);
  }
  await search.fill('找不到的特製功能xyz');
  await page.locator('#no-results').waitFor();
  await checkResults(page,[]);
  await save(page,'studio-no-results');
  const reset = page.locator('#no-results button').first();
  await checkTarget(reset,'Reset results');
  await reset.tap();
  assert.equal(await search.inputValue(),'');
  await checkResults(page,slugs);
  // Search terms and filters intersect. Clearing a keyword must keep the category.
  await click(page,'[data-filter=sales]');
  await search.fill('驗房');
  await checkResults(page,[]);
  await click(page,'#clear-search');
  await checkResults(page,categories.sales);
  await search.fill('驗房');
  await reset.tap();
  assert.equal(await search.inputValue(),'');
  assert.equal(await page.locator('[data-filter=all]').getAttribute('aria-pressed'),'true');
  await checkResults(page,slugs);

  await click(page,'.brief');
  await click(page,'#plan [type=submit]');
  assert.match(await page.locator('#message').innerText(),/請先/);
  await page.keyboard.press('Escape');
  await page.locator('button[data-pick=loaf]').tap();
  await checkSelection(page,['loaf']);
  await click(page,'[data-filter=ops]');
  await search.fill('驗房');
  await checkResults(page,['stay']);
  await page.locator('button[data-pick=stay]').tap();
  await checkSelection(page,['loaf','stay']);
  await page.locator('button[data-pick=stay]').tap();
  await checkSelection(page,['loaf']);
  await click(page,'#clear-search');
  await click(page,'[data-filter=all]');
  await page.locator('#review-brief').tap();
  await page.locator('#planner[open]').waitFor();
  await page.uncheck('#choices input[value=loaf]');
  await checkSelection(page,[]);
  for (const product of ['ember','proof','stay','loaf']) {
    await page.check('#choices input[value='+product+']');
  }
  await checkSelection(page,['ember','proof','stay','loaf']);
  await page.fill('#notes','開店前核對昨日帳目');
  const document = await download(page,'#plan [type=submit]');
  assert.doesNotMatch(document,/花卡預覽|混搭箱|設計費與工程試算/);
  assert.match(document,/昨日帳目/);
  assert.match(document,/廚房接單/);
  assert.match(document,/客戶回覆/);
  assert.doesNotMatch(document,/異動明細|\/stockroom\//);
  for (const slug of ['loaf','stay']) {
    const title = await page.locator('.project.'+slug+' h3').textContent();
    assert(document.includes(title),slug+' title absent from brief');
    assert(document.includes('/'+slug+'/'),slug+' link absent from brief');
  }
  await save(page,'studio-brief');
  await page.keyboard.press('Escape');
  await checkSelection(page,['ember','proof','stay','loaf']);
  await click(page,'#language');
  await page.locator('html[lang=en] .project').first().waitFor();
  await click(page,'[data-filter=all]');
  await search.fill('waitlist');
  await checkResults(page,['kiln']);
  await click(page,'#clear-search');
  await checkResults(page,slugs);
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
