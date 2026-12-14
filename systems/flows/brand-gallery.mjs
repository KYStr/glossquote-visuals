// Verify the two gallery routes, the preview, the public metadata and
// the initial compressed resource budget in a new profile per case.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';

const out = new URL('../../.runs/brands/gallery/',import.meta.url);
await mkdir(out,{recursive:true});
const server = createSystemServer({databasePath:':memory:'});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const publicOrigin = 'https://demo.glossquote.com';
const browser = await chromium.launch({channel:'chrome',headless:true});
const cases = [], failures = [];
try {
  for (const slug of ['morrow','pogo','sill']) {
    for (const en of [false,true]) {
      const lang = en ? 'en' : 'zh-Hant';
      const suffix = en ? '?lang=en' : '';
      const path = '/' + slug + '/';
      const page = await browser.newPage({baseURL,viewport:{width:1440,height:900},timezoneId:'Asia/Taipei'});
      page.setDefaultTimeout(8000);
      const requests = [];
      const row = {slug,lang};
      cases.push(row);
      page.on('pageerror',error => failures.push([slug,lang,error.message]));
      page.on('request',request => {
        const url = new URL(request.url());
        if (!['blob:','data:'].includes(url.protocol) && url.origin !== baseURL) failures.push([slug,lang,url.origin]);
      });
      page.on('response',r => {
        if (r.status() >= 400) failures.push([slug,lang,r.status(),r.url()]);
        requests.push(r);
      });
      try {
        await page.goto('/'+suffix);
        await page.locator('[data-filter=brand]').click();
        const card = page.locator('.project.'+slug);
        const feature = page.locator('.feature[href="'+path+suffix+'"]');
        assert.equal(await card.getAttribute('href'),path+suffix);
        assert.equal(await feature.count(),1);
        await card.scrollIntoViewIfNeeded();
        await card.locator('img[src]').evaluate(img=>img.decode());
        requests.length = 0;
        await feature.click();
        await page.locator('gq-demo .team').waitFor();
        await page.waitForLoadState('networkidle');
        const metadata = row.metadata = await page.evaluate(()=>({
          lang:document.documentElement.lang,title:document.title,
          description:document.querySelector('meta[name=description]').content,
          canonical:document.querySelector('link[rel=canonical]').href,
          alternates:Object.fromEntries([...document.querySelectorAll('link[hreflang]')].map(link=>[link.hreflang,link.href])),
          og:Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map(m=>[m.getAttribute('property').slice(3),m.content])),
          storage:[Object.keys(localStorage),Object.keys(sessionStorage)]
        }));
        const doc = requests.findIndex(response => response.request().isNavigationRequest());
        assert(doc >= 0);
        row.assets = await Promise.all(requests.slice(doc).map(async r=>{
          const data = await r.body();
          return {path:new URL(r.url()).pathname,bytes:Math.min(data.byteLength,gzipSync(data).length)};
        }));
        row.bytes = row.assets.reduce((n,asset)=>n+asset.bytes,0);
        console.log(slug,lang,row.bytes,'compressed bytes');
        assert(row.bytes <= 2*1024*1024,'Two MiB initial resource budget');
        assert.equal(metadata.lang,lang);
        assert.equal(metadata.canonical,publicOrigin+path+suffix);
        assert.equal(metadata.og.url,metadata.canonical);
        assert(metadata.og.title && metadata.og.description && metadata.description);
        assert(metadata.og.image.startsWith(publicOrigin+path));
        assert((await page.request.get(metadata.og.image.slice(publicOrigin.length))).ok());
        assert.equal(metadata.alternates['zh-Hant'],publicOrigin+path);
        assert.equal(metadata.alternates.en,publicOrigin+path+'?lang=en');
        await page.locator('gq-demo .language').click();
        await page.locator('gq-demo .team').waitFor();
        assert.equal(await page.locator('html').getAttribute('lang'),en?'zh-Hant':'en');
        assert.notEqual(await page.title(),metadata.title);
        await page.locator('gq-demo .team').click();
        await page.locator('#system').waitFor();
        assert.equal(await page.locator('#system').inputValue(),slug);
        await page.locator('#poster img').evaluate(img=>img.decode());
        await page.screenshot({path:fileURLToPath(new URL(slug+'-team-'+(en?'zh':'en')+'.png',out))});
      } catch (error) { failures.push([slug,lang,error.stack.slice(0,450)]); }
      finally { await page.close(); }
    }
  }
  await writeFile(new URL('report.json',out),JSON.stringify({cases,failures},null,2)+'\n');
  assert.deepEqual(failures,[]);
} finally { await browser.close(); server.close(); }
