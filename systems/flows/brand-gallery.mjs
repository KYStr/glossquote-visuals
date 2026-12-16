// Build Visuals first with node edition/build.mjs. GQ_LIVE=1 checks the two
// fixed public origins instead. Both modes use isolated, GET-only profiles.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';
import { brands, systems as studioSystems } from './edition-art.mjs';

const live = process.env.GQ_LIVE === '1';
const visuals = 'https://visuals.glossquote.com';
const studio = 'https://demo.glossquote.com';
const systems = studioSystems.toSorted();
const root = resolve(import.meta.dirname,'../../.runs/edition');
const site = resolve(root,'site');
const out = resolve(root,live ? 'gallery-live' : 'gallery');
const servers = [], cases = [], failures = [];

function checkPolicy(header, slug) {
  assert(header, slug + ' missing Permissions-Policy');
  // Validate the complete allowlist and reject contradictory duplicate rules.
  const directives = header.split(',').map(part=>part.trim().replace(/\s*=\s*/, '=')
    .replace(/\(\s*/, '(').replace(/\s*\)/, ')'));
  for (const feature of ['camera', 'xr-spatial-tracking']) {
    const rules = directives.filter(rule=>rule.startsWith(feature+'='));
    if (slug!=='forma' && feature==='xr-spatial-tracking' && !rules.length) continue;
    const expected = feature+'='+(slug==='forma' ? '(self)' : '()');
    assert.deepEqual(rules,[expected],slug+' expected '+expected+' in '+header);
  }
}

async function local(publicRoot) {
  const server = createSystemServer({databasePath:':memory:',publicRoot});
  servers.push(server);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

async function layout(page,lang) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(overflow <= 1, page.url() + ' horizontal overflow ' + overflow);
}

async function metadata(page,path) {
  const info = await page.evaluate(() => ({
    title:document.title,
    description:document.querySelector('meta[name=description]')?.content,
    canonical:document.querySelector('link[rel=canonical]')?.href,
    alternates:Object.fromEntries([...document.querySelectorAll('link[hreflang]')].map(a=>[a.hreflang,a.href])),
    og:Object.fromEntries([...document.querySelectorAll('meta[property^="og:"]')].map(m=>[m.getAttribute('property').slice(3),m.content]))
  }));
  const tail = path.replace(/^\/(en|zh-hant)\//,'/');
  assert(info.title && info.description && info.og.title && info.og.description,'Missing title or description');
  assert.equal(info.canonical,visuals+path);
  assert.equal(info.og.url,info.canonical);
  assert.equal(info.alternates['zh-Hant'],visuals+'/zh-hant'+tail);
  assert.equal(info.alternates.en,visuals+'/en'+tail);
  assert.equal(new URL(info.og.image).origin,visuals);
  const image = await page.request.get(new URL(info.og.image).pathname,{maxRedirects:0});
  assert(image.ok() && image.headers()['content-type']?.startsWith('image/'),info.og.image);
  return info;
}

async function links(page,selector='a[href]') {
  return page.locator(selector).evaluateAll(nodes=>nodes.map(a=>a.href));
}

async function options(page,expected) {
  const select = page.locator('#system');
  await select.waitFor();
  assert.deepEqual(await select.locator('option').evaluateAll(opts=>opts.map(o=>o.value).sort()),expected);
}

async function run(browser,baseURL,label,lang,width,check) {
  const row = {label,lang,width};
  cases.push(row);
  const page = await browser.newPage({
    baseURL,timezoneId:'Asia/Taipei',serviceWorkers:'block',
    viewport:{width,height:width===320?568:width===390?844:900},
    isMobile:width<600,hasTouch:width<600,
    reducedMotion:label==='visuals' && width!==320 ? 'no-preference' : 'reduce'
  });
  page.setDefaultTimeout(live?18000:8000);
  const fail = error => failures.push([label,lang,width,error]);
  const responses = [];
  page.on('pageerror',error=>fail(error.message));
  // This suite visits the gallery, team and product pages but never presses
  // an AR or camera control. Catch an unsolicited request even if the client
  // handles rejection silently. Do not create capabilities absent on the host.
  page.on('console',message=>{
    if (message.text().startsWith('GQ_QA unexpected media request:')) fail(message.text());
  });
  await page.addInitScript(() => {
    const block = (api, method) => {
      if (typeof api?.[method] !== 'function') return;
      Object.defineProperty(api, method, {configurable:true, value() {
        console.error('GQ_QA unexpected media request: ' + method + ' ' + location.pathname);
        throw new DOMException('Media disabled during navigation QA', 'NotAllowedError');
      }});
    };
    block(navigator.mediaDevices,'getUserMedia');
    block(navigator,'getUserMedia');
    block(navigator,'webkitGetUserMedia');
    block(navigator.xr,'requestSession');
  });
  page.on('response',res=>{
    if (res.status()>=400) fail([res.status(),res.url()]);
    responses.push(res);
  });
  await page.route('**/*',route=>{
    const req = route.request(), url = new URL(req.url());
    if (req.method()==='GET' && (url.origin===baseURL || ['blob:','data:'].includes(url.protocol))) return route.continue();
    fail([req.method(),req.url()]);
    return route.abort();
  });
  try {
    await check(page,row,responses);
    console.log(label,lang,width,row.bytes ?? '');
  } catch(error) { fail(error.stack.slice(0,640)); }
  finally { await page.close(); }
}

let browser;
try {
  const v = live ? visuals : await local(site);
  const s = live ? studio : await local();
  const release = live
    ? await (await fetch(visuals+'/release.json',{redirect:'error'})).json()
    : JSON.parse(await readFile(resolve(site,'release.json'),'utf8'));
  const legacy = [...release.works,...release.carriedWorks].map(work=>work.slug).sort();
  assert.equal(new Set(legacy).size,19);
  assert.deepEqual(release.brands.toSorted(),brands.toSorted(),'Release brand list');
  await mkdir(out,{recursive:true});
  browser = await chromium.launch({channel:'chrome',headless:true});
  await Promise.all(['zh-Hant','en'].map(async lang => {
    const en = lang==='en';
    const home = en ? '/en/' : '/zh-hant/';
    const other = en ? '/zh-hant/' : '/en/';
    const suffix = en ? '?lang=en' : '';
    const projects = brands.map(slug=>v+home+'works/'+slug+'/').sort();
    for (const width of [1440,320]) {
      await run(browser,s,'studio',lang,width,async page=>{
        await page.goto('/'+suffix);
        await page.locator('.project').first().waitFor();
        await layout(page,lang);
        assert.deepEqual((await links(page,'.project')).sort(),systems.map(slug=>s+'/'+slug+'/'+suffix));
        assert.deepEqual(await page.locator('input[name=system]').evaluateAll(inputs=>inputs.map(i=>i.value).sort()),systems);
        const hrefs = await links(page);
        assert(hrefs.includes(visuals+home));
        const shortcut = page.locator('header nav a[data-visuals]');
        assert.equal(await shortcut.evaluate(a=>a.href),visuals+home);
        const hit = await shortcut.boundingBox();
        assert(hit && hit.height>=44 && hit.x>=width/2 && hit.x+hit.width<=width+1);
        assert(!hrefs.some(url=>brands.some(slug=>new URL(url).pathname.endsWith('/'+slug+'/'))));
        await page.locator('#account').click();
        await page.locator('#show-register').click();
        await options(page,systems);
      });
      await run(browser,v,'visuals',lang,width,async (page,row)=>{
        await page.goto(home);
        await layout(page,lang);
        row.metadata = await metadata(page,home);
        const hrefs = await links(page);
        assert(hrefs.includes(v+other) && hrefs.includes(v+home+'archive/'));
        assert.deepEqual([...new Set(hrefs.filter(url=>url.includes('/works/')))].sort(),projects);
        const cards = await links(page,'#works a[href]');
        assert.deepEqual([...new Set(cards.filter(url=>url.includes('/works/')))].sort(),projects);
        const art = page.locator('canvas[data-art]');
        const toggle = page.locator('[data-motion]');
        await art.waitFor();
        assert(brands.includes(await art.getAttribute('data-art')), 'Unknown featured work');
        await toggle.waitFor();
        if (width===320) {
          assert.equal(await art.getAttribute('data-status'),'paused');
        } else {
          await page.locator('canvas[data-art][data-ready=true]').waitFor();
          await toggle.click();
          assert.equal(await art.getAttribute('data-status'),'paused');
        }
        await page.screenshot({path:resolve(out,'visuals-'+lang+'-'+width+'.png')});
        for (const img of await page.locator('#works img').all()) {
          await img.scrollIntoViewIfNeeded();
          await img.evaluate(el=>el.decode());
        }
        await layout(page,lang);
      });
      await run(browser,v,'archive',lang,width,async (page,row)=>{
        await page.goto(home+'archive/');
        await layout(page,lang);
        row.metadata = await metadata(page,home+'archive/');
        const hrefs = await links(page);
        assert(hrefs.includes(v+other+'archive/') && hrefs.includes(v+home));
        assert.deepEqual([...new Set(hrefs.filter(url=>url.includes('/works/')))].sort(),
          legacy.map(slug=>v+home+'works/'+slug+'/').sort());
      });
    }
    for (const slug of brands) for (const width of [1440,390]) {
      await run(browser,v,slug,lang,width,async (page,row,responses)=>{
        const path = home+'works/'+slug+'/';
        const counterpart = other+'works/'+slug+'/';
        await page.goto(home);
        const card = page.locator('#works a[href]').filter({visible:true});
        const index = (await card.evaluateAll(as=>as.map(a=>a.href))).indexOf(v+path);
        assert(index>=0,'Missing project card '+path);
        await card.nth(index).click();
        await page.waitForURL(v+path);
        await page.locator('gq-demo .team[href]').waitFor();
        await page.waitForLoadState('networkidle');
        await layout(page,lang);
        const doc = responses.findIndex(r=>r.request().isNavigationRequest() && r.url()===v+path);
        assert(doc>=0,'Missing navigation response');
        assert.equal(responses[doc].status(),200,'Expected a direct project page');
        assert.match(responses[doc].headers()['content-type'] || '', /^text\/html\b/i);
        row.permissionsPolicy = responses[doc].headers()['permissions-policy'];
        checkPolicy(row.permissionsPolicy,slug);
        const initial = responses.slice(doc).filter(r=>r.ok());
        assert(initial.some(r=>r.url()===v+'/api/'+slug),'No successful trial API response');
        assert(initial.some(r=>r.headers()['content-type']?.startsWith('text/css')),'No CSS loaded');
        row.assets = await Promise.all(initial.map(async r=>{
          const data = await r.body();
          return {path:new URL(r.url()).pathname,bytes:Math.min(data.byteLength,gzipSync(data).length)};
        }));
        row.bytes = row.assets.reduce((n,asset)=>n+asset.bytes,0);
        assert(row.bytes<=2*1024*1024,'Two MiB initial resource budget exceeded, got '+row.bytes);
        row.metadata = await metadata(page,path);
        const hrefs = await page.evaluate(()=>[...document.links].map(a=>a.href));
        assert(hrefs.includes(v+home) && hrefs.includes(v+counterpart),'Missing portfolio or language link');
        const team = page.locator('gq-demo .team');
        const target = new URL(await team.evaluate(a=>a.href));
        assert.equal(target.origin+target.pathname,v+'/team/');
        assert.equal(target.searchParams.get('system'),slug);
        assert.equal(target.searchParams.get('lang'),en?'en':null);
        assert.equal(await page.locator('gq-demo .language').evaluate(a=>a.href),v+counterpart);
        await team.click();
        await options(page,brands.toSorted());
        await layout(page,lang);
        assert.equal(await page.locator('#system').inputValue(),slug);
        assert.equal(await page.locator('#systems').evaluate(a=>a.href),v+home+'#works');
        const poster = page.locator('#poster img');
        await poster.evaluate(img=>img.decode());
        assert.equal(await poster.evaluate(img=>img.src),v+'/shots/'+slug+(en?'-en':'')+'.webp');
        await page.screenshot({path:resolve(out,slug+'-team-'+lang+'-'+width+'.png')});
        if (width===1440) {
          await page.goBack();
          await page.locator('gq-demo .language').click();
          await page.waitForURL(v+counterpart);
          await page.locator('gq-demo .team[href]').waitFor();
          await layout(page,en?'zh-Hant':'en');
          assert.notEqual(await page.title(),row.metadata.title);
        }
      });
    }
  }));
  for (const slug of brands) {
    const titles = cases.filter(r=>r.label===slug && r.width===1440).map(r=>r.metadata?.title);
    if (titles[0]===titles[1]) failures.push([slug,'Localized titles expected',titles]);
  }
  await writeFile(resolve(out,'report.json'),JSON.stringify({live,commit:release.commit,cases,failures},null,2)+'\n');
  assert.deepEqual(failures,[]);
  console.log('PASS',cases.length,'gallery, archive, brand and Studio checks',release.commit);
} finally {
  await browser?.close();
  for (const server of servers) server.close();
}
