// Rebuild the gallery from fresh, isolated demo sessions after changing any screen.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createSystemServer } from './server.mjs';

const projects = ['ember','stockroom','bloom','relay','kiln','proof', 'morrow', 'pogo', 'sill','keyform','pelagic','groove','halo','foldwood','aperture','loaf','stay'];
const requested = process.argv.slice(2);
const selected = requested.length ? requested : projects;
assert(selected.every(slug => projects.includes(slug)));
const server = createSystemServer({databasePath:':memory:'});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({channel:'chrome',headless:true});
const directory = new URL('public/shots/',import.meta.url);
await mkdir(directory,{recursive:true});
try {
  for (const slug of selected) {
    for (const en of [false,true]) {
      const page = await browser.newPage({viewport:{width:1200,height:800}, timezoneId:'Asia/Taipei',reducedMotion:'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response',response => { if (!response.ok()) errors.push(response.url()); });
      await page.goto(origin + '/' + slug + '/' + (en ? '?lang=en' : ''),{waitUntil:'networkidle'});
      await page.locator('gq-demo').waitFor({state:'attached', timeout:5000});
      console.log('Rendering',slug,en ? 'en' : 'zh');
      await page.evaluate(async () => {
        await document.fonts.ready;
        // Do not wait for offscreen lazy photos or unopened dialog placeholders.
        const cover = [...document.images].filter(img => img.currentSrc &&
          img.getClientRects().length && img.getBoundingClientRect().top < innerHeight);
        await Promise.all(cover.map(img => img.decode()));
      });
      assert.deepEqual(errors,[],slug);
      assert(await page.locator('main, #app').first().innerText().then(text => text.length > 40),slug);
      const frame = await page.screenshot({animations:'disabled'});
      const data = await page.evaluate(async b64 => {
        const image = new Image();
        image.src = 'data:image/png;base64,' + b64;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d').drawImage(image,0,0);
        return canvas.toDataURL('image/webp',.92).split(',')[1];
      },frame.toString('base64'));
      const file = slug + (en ? '-en' : '') + '.webp';
      await writeFile(new URL(file,directory), Buffer.from(data,'base64'));
      await page.close();
      console.log('Captured',file);
    }
  }
} finally { await browser.close(); server.close(); }
