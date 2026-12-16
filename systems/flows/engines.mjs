// Cross-engine smoke check. Installs and desktop sessions are managed separately.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { chromium, firefox, webkit } from 'playwright';
import { createSystemServer } from '../server.mjs';
import { projects } from './edition-art.mjs';
const engines = {firefox,webkit,msedge:chromium,chrome:chromium};
const targets = [...new Set(process.argv.slice(2))];
assert(targets.every(name=>Object.hasOwn(engines,name)), 'Expected an engine from ' + Object.keys(engines).join(', '));
const routes = ['', 'team', ...projects];
const widths = [390,1366];
const failures = [];
const server = createSystemServer({databasePath:':memory:'});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base = 'http://127.0.0.1:'+server.address().port;
try {
  for (const name of targets.length ? targets : Object.keys(engines)) {
    const browser = await engines[name].launch({headless:true,...(engines[name] === chromium && {channel:name})});
    try {
      let passed = 0;
      for (const width of widths) {
        const page = await browser.newPage({viewport:{width,height:850},timezoneId:'Asia/Taipei',
          hasTouch:width===390, reducedMotion:'reduce'});
        page.setDefaultTimeout(5000);
        page.on('pageerror',error=>failures.push([name,width,page.url(),error.message]));
        const suffix = width===390 ? '/' : '/?lang=en';
        for (const slug of routes) {
          const before = failures.length;
          try {
            const response = await page.goto(base + (slug ? '/' + slug : '') + suffix);
            assert(response.ok(), 'HTTP ' + response.status());
            if (slug === 'team') {
              await page.locator('#show-register').click();
              await page.locator('select[name=slug]').selectOption('ember');
              await page.locator('#show-login').click();
              await page.locator('#login').waitFor();
            } else if (slug) {
              await page.locator('gq-demo').waitFor({state:'attached'});
              await page.waitForFunction(()=>document.body.innerText.trim().length > 75);
              await page.locator('gq-demo .reset').click();
              await page.locator('gq-demo .cancel').click();
            } else {
              await page.locator('[data-filter=ops]').click();
              assert.equal(await page.locator('.project:visible').count(),3);
            }
            await page.evaluate(()=>document.fonts.ready);
            assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
            if (failures.length === before) passed++;
          } catch (error) {failures.push([name,width,slug,error.message.slice(0,180)]);}
        }
        await page.close();
      }
      console.log(name,browser.version(),passed,'of',routes.length * widths.length,'initial routes & interactions');
    } finally { await browser.close(); }
  }
  assert.deepEqual(failures,[]);
} finally { server.close(); }
