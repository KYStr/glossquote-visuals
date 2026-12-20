// From the repo root: node systems/flows/edition-art.mjs [sill keyform pelagic groove morrow pogo]
// For the third edition, use stage-motion.mjs to include scroll and walk evidence.
// For the fourth edition, use atelier-motion.mjs to keep evidence separate.
// Set GQ_ART_WIDTH=390 or GQ_ART_WIDTH=1440 for one viewport. Without it, test both.
// Isolated local Chrome, one animation at a time. Review the PNGs separately for art sign-off.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { platform, release, arch } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createSystemServer } from '../server.mjs';

const edition = ['sill', 'keyform', 'pelagic', 'groove'];
// Independent expectations for the gallery, layout, engine and preview checks.
// Keep these separate from production registration so a missing site fails QA.
export const atelier = Object.freeze(['forma', 'ridge', 'patch', 'sillage', 'bonbon', 'turbine', 'stillroom']);
export const brands = Object.freeze(['morrow', 'pogo', ...edition, 'halo', 'foldwood', 'aperture', ...atelier]);
export const systems = Object.freeze(['ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof', 'loaf', 'stay']);
export const projects = Object.freeze([...systems, ...brands]);
const defaultOutput = fileURLToPath(new URL('../../.runs/edition/motion/', import.meta.url));
const viewports = [{width:1440, height:900}, {width:390, height:844}];

export function selectRun(args, width) {
  const slugs = args.length ? [...new Set(args)] : edition;
  assert(slugs.every(slug => brands.includes(slug)), 'Expected a slug from ' + brands.join(', '));
  const sizes = width === undefined ? viewports : viewports.filter(v => String(v.width) === width);
  assert(sizes.length, 'GQ_ART_WIDTH must be either 390 or 1440');
  return {slugs, sizes};
}

// Runs before the application. Only read pixels on demand, never during PERF-1.
function instrument(mode) {
  const q = window.artProbe = { devices:[], times:[], errors:[], adapters:[], submissions:0, requests:0 };
  if (mode === 'no-gpu') Object.defineProperty(navigator, 'gpu', { value:undefined });
  if (!navigator.gpu) return;
  const request = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    q.requests++;
    const device = await request.apply(this, args);
    const {vendor, architecture, device:id, description, isFallbackAdapter} = this.info;
    q.adapters.push({vendor, architecture, id, description, isFallbackAdapter});
    q.devices.push(device);
    device.addEventListener('uncapturederror', e => q.errors.push(e.error.message));
    return device;
  };

  let target, previous, resolveSample;
  const texture = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function (...args) {
    const result = texture.apply(this, args);
    if (this.canvas.matches?.('canvas[data-art]')) target = this.canvas;
    return result;
  };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (...args) {
    const result = submit.apply(this, args);
    q.submissions++;
    if (target) {
      q.times.push(performance.now());
      const canvas = target;
      target = null;
      if (resolveSample) resolveSample(canvas);
    }
    return result;
  };

  // Read the submitted texture before presentation clears it. Retain an actual
  // changed pixel and both RGBA values, even if the effect is translucent.
  q.sample = () => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      resolveSample = null;
      reject(new Error('No art submission in 3s'));
    }, 3000);
    resolveSample = canvas => {
      resolveSample = null;
      clearTimeout(timeout);
      try {
        const {width, height} = canvas;
        const ctx = new OffscreenCanvas(width, height).getContext('2d');
        ctx.drawImage(canvas, 0, 0);
        const {data} = ctx.getImageData(0, 0, width, height);
        let visible = 0, changed = 0, peak = 0, index = 0;
        const sameSize = previous?.length === data.length;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i+3]) visible++;
          const delta = sameSize ? Math.max(Math.abs(data[i]-previous[i]), Math.abs(data[i+1]-previous[i+1]),
            Math.abs(data[i+2]-previous[i+2]), Math.abs(data[i+3]-previous[i+3])) : data[i+3];
          if (delta && sameSize) changed++;
          if (delta > peak) { peak = delta; index = i; }
        }
        resolve({ms:q.times.at(-1), width, height, visible, changed,
          x:index / 4 % width, y:Math.floor(index / 4 / width),
          before:sameSize ? [...previous.slice(index, index+4)] : null,
          rgba:[...data.slice(index, index+4)]});
        previous = data;
      } catch (error) { reject(error); }
    };
  });
}

async function measure(page) {
  const raw = await page.evaluate(async () => {
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    const warmup = performance.now();
    await delay(2000);
    const start = performance.now(), i = artProbe.times.length;
    await delay(10000);
    const end = performance.now();
    return {warmup, start, end, ms:artProbe.times.slice(i)};
  });
  return timings(raw);
}

export function timings(raw) {
  const intervals = raw.ms.slice(1).map((t, i) => t - raw.ms[i]);
  const sorted = intervals.toSorted((a,b) => a - b);
  const n = sorted.length;
  if (!n) return {...raw, intervals, median:null, p95:null, max:null, pass:false};
  const median = (sorted[Math.floor((n-1)/2)] + sorted[Math.floor(n/2)]) / 2;
  const p95 = sorted[Math.ceil(n*.95)-1];
  const max = Math.max(sorted.at(-1), raw.ms[0]-raw.start, raw.end-raw.ms.at(-1));
  return {...raw, intervals, median, p95, max,
    pass:median <= 34 && p95 <= 50 && max <= 150};
}

// Compare the composited screen too. Exclude the rest of the page so unrelated
// widgets do not invalidate a frozen WebGPU surface.
export async function difference(page, a, b, rect) {
  return page.evaluate(async ({a, b, rect}) => {
    async function read(png) {
      const blob = new Blob([Uint8Array.fromBase64(png)], {type:'image/png'});
      const bitmap = await createImageBitmap(blob);
      const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return ctx.getImageData(...rect).data;
    }
    const left = await read(a), right = await read(b);
    let changed = 0, peak = 0, total = 0;
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0; i < left.length; i += 4) {
      const delta = Math.max(Math.abs(left[i]-right[i]), Math.abs(left[i+1]-right[i+1]), Math.abs(left[i+2]-right[i+2]));
      total += delta;
      if (delta) {
        changed++;
        const x = i / 4 % rect[2] + rect[0];
        const y = Math.floor(i / 4 / rect[2]) + rect[1];
        x0 = Math.min(x0,x); y0 = Math.min(y0,y);
        x1 = Math.max(x1,x); y1 = Math.max(y1,y);
      }
      peak = Math.max(peak, delta);
    }
    return {changed, peak, meanDelta:total/(left.length/4), pixels:left.length/4,
      bounds:changed ? {x:x0, y:y0, width:x1-x0+1, height:y1-y0+1} : null};
  }, {a:a.toString('base64'), b:b.toString('base64'), rect});
}

async function state(page) {
  return page.evaluate(() => ({
    ms:performance.now(), status:document.querySelector('canvas[data-art]')?.dataset.status,
    requests:artProbe.requests, submissions:artProbe.submissions, frames:artProbe.times.length, devices:artProbe.devices.length,
    last:artProbe.times.at(-1), errors:artProbe.errors, adapters:artProbe.adapters,
    dpr:devicePixelRatio, visibility:document.visibilityState
  }));
}

export async function awaitActive(page) {
  const previous = await page.evaluate(() => artProbe.times.length);
  await page.waitForFunction(n => document.querySelectorAll('canvas[data-art][data-status="active"]').length === 1 &&
    artProbe.times.length >= n + 3, previous);
}

export async function visibleRect(page, canvas) {
  const box = await canvas.boundingBox();
  assert(box, 'canvas not displayed');
  const {width, height} = page.viewportSize();
  const x = Math.max(0, Math.floor(box.x)), y = Math.max(0, Math.floor(box.y));
  const rect = [x, y, Math.min(width, Math.ceil(box.x+box.width))-x,
    Math.min(height, Math.ceil(box.y+box.height))-y];
  assert(rect[2] > 0 && rect[3] > 0, 'canvas outside viewport');
  return rect;
}

// Diagnostic only. Keep the original composited screenshots and the strict
// failure even when the isolated surface proves stable. Visibility overrides
// preserve the boxes so a changing label can be distinguished from a render.
async function isolate(page, canvas, shot, rect) {
  const style = await page.addStyleTag({content:
    'body,body *{visibility:hidden!important}body canvas[data-art]{visibility:visible!important}'});
  try {
    await page.waitForTimeout(250);
    assert.deepEqual(await visibleRect(page, canvas), rect, 'Canvas shifted during isolation');
    const before = await state(page);
    const first = await shot('paused-isolated');
    await page.waitForTimeout(1100);
    const last = await shot('paused-isolated-later');
    const after = await state(page);
    const diff = await difference(page, first, last, rect);
    return {before, after, diff};
  } finally { await style.evaluate(el => el.remove()); }
}

async function motion(page, report, shot, check, inspect) {
  const canvas = page.locator('canvas[data-art]');
  const button = page.locator('button[data-motion]').and(page.getByRole('button'));
  await awaitActive(page);
  report.start = await state(page);
  const first = report.firstSubmission = await page.evaluate(() => artProbe.times[0]);
  const frames = new Map();
  for (const offset of [0, 450, 1200, 1900, 2600, 5000, 8100]) {
    const now = await page.evaluate(() => performance.now());
    if (now < first + offset) await page.waitForTimeout(first + offset - now);
    frames.set(offset, await shot('frame-' + offset));
  }
  check(report.start.adapters.length === 1 && await canvas.count() === 1, 'single GPU device and canvas');
  const rect = report.screenRect = await visibleRect(page, canvas);
  report.visibleMotion = await difference(page, frames.get(0), frames.get(2600), rect);
  frames.clear();
  check(report.visibleMotion.changed > 0, 'visible motion near page load');

  report.pixels = [await page.evaluate(() => artProbe.sample())];
  await page.waitForTimeout(650);
  report.pixels.push(await page.evaluate(() => artProbe.sample()));
  check(report.pixels.every(p => p.visible > 0) && report.pixels[1].changed > 0, 'nonempty, changing GPU pixels');
  report.perf = await measure(page);
  check(report.perf.pass, 'PERF-1 frame interval limits');

  const toggle = () => report.touch ? button.tap() : button.press('Space');
  const size = report.control = await button.boundingBox();
  check(size && size.width >= 44 && size.height >= 44, '44px motion control');
  const icons = async active => (await button.locator('[data-pause]').isVisible()) === active &&
    (await button.locator('[data-play]').isVisible()) === !active;
  check(await icons(true), 'active control');
  await shot('before-pause');
  await toggle();
  await page.locator('canvas[data-art][data-status="paused"]').waitFor({state:'attached'});
  check(await icons(false), 'paused control');
  await page.waitForTimeout(250);
  const frozenRect = await visibleRect(page, canvas);
  const before = await state(page);
  const frozen = await shot('paused');
  await page.waitForTimeout(1100);
  const still = await shot('paused-later');
  const after = await state(page);
  report.frozen = {before, after, rect:frozenRect, diff:await difference(page, frozen, still, frozenRect)};
  check(before.status === 'paused' && after.status === 'paused' &&
    after.ms - before.ms >= 1000 && before.submissions === after.submissions &&
    report.frozen.diff.changed === 0, 'no submissions or pixel changes during pause');
  if (report.frozen.diff.changed && before.submissions === after.submissions) {
    report.frozen.isolated = await isolate(page, canvas, shot, frozenRect);
  }
  await toggle();
  await awaitActive(page);
  await page.waitForTimeout(700);
  const resumed = await shot('resumed');
  report.resumed = await difference(page, still, resumed, frozenRect);
  check(report.resumed.changed > 0 && await icons(true), 'motion restarts');
  for (let i = 0; i < 4; i++) await toggle();
  await awaitActive(page);

  async function stopped(name, change) {
    await change(true);
    await page.waitForTimeout(300);
    const before = await state(page);
    await page.waitForTimeout(1000);
    const after = await state(page);
    check(before.submissions === after.submissions, name + ' halt');
    if (name === 'offscreen') check(after.status === 'idle', 'offscreen idle status');
    await change(false);
    await awaitActive(page);
    const returned = await state(page);
    report[name] = {before, after, returned};
    check(returned.devices === 1 && await canvas.count() === 1, name + ' single instance');
  }
  await stopped('offscreen', async away => {
    await page.evaluate(away => window.scrollTo({top:away ? document.documentElement.scrollHeight : 0, behavior:'instant'}), away);
    if (away) check(await canvas.evaluate(c => c.getBoundingClientRect().bottom <= 0), 'scrolled past canvas');
  });
  // Headless Chrome keeps background tabs visible. Test the visibility handler
  // explicitly without browser throttling artificially suppressing submissions.
  await stopped('simulatedVisibility', hidden => page.evaluate(hidden => {
    if (hidden) {
      Object.defineProperty(document, 'hidden', {value:true, configurable:true});
      Object.defineProperty(document, 'visibilityState', {value:'hidden', configurable:true});
    } else {
      delete document.hidden;
      delete document.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden));
  if (inspect) {
    try { await inspect(page, report, shot, check); }
    catch (error) {
      check(false, error.stack);
      await shot('interaction-error').catch(() => {});
      // Preserve independent navigation and device-loss evidence after a failed interaction.
      await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    }
  }
  report.beforeLeave = await state(page);
  check(!report.beforeLeave.errors.length, 'pre-navigation GPU errors');
  await page.goto('about:blank');
  await page.goBack();
  await awaitActive(page);
  report.returned = await state(page);
  check(report.returned.devices === 1 && await canvas.count() === 1, 'one canvas after return');
  await shot('returned');

  await page.evaluate(() => artProbe.devices.at(-1).destroy());
  await page.waitForFunction(() => document.querySelector('canvas[data-art]').dataset.status === 'fallback' ||
    (artProbe.devices.length > 1 && document.querySelector('canvas[data-art]').dataset.status === 'active'));
  await page.waitForTimeout(450);
  report.loss = await state(page);
  if (report.loss.status === 'active') await awaitActive(page);
  else {
    await page.waitForTimeout(500);
    check((await state(page)).submissions === report.loss.submissions, 'device loss stops unusable queue');
  }
  await shot('device-loss');
}

async function run(browser, base, slug, viewport, {output, inspect, live}) {
  const touch = viewport.width === 390;
  const dir = join(output, slug, String(viewport.width));
  await mkdir(dir, {recursive:true});
  const url = base + '/' + slug + '/';
  const report = {slug, viewport, touch, url, chrome:browser.version(), started:new Date().toISOString(),
    host:[platform(), release(), arch()].join(' '), dpr:1, failures:[], shots:[]};
  for (const mode of ['motion', 'reduced', 'no-gpu', 'no-js']) {
    const page = await browser.newPage({viewport, serviceWorkers:'block', deviceScaleFactor:1, hasTouch:touch, isMobile:touch,
      timezoneId:'Asia/Taipei', javaScriptEnabled:mode !== 'no-js', reducedMotion:mode === 'reduced' ? 'reduce' : 'no-preference'});
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    const check = (ok, message) => { if (!ok) report.failures.push(mode + ' ' + message); };
    page.on('pageerror', error => check(false, error.message));
    page.on('console', message => {
      if (message.type() === 'error' || /validation error|shader compilation error/i.test(message.text())) check(false, message.text());
    });
    const shot = async name => {
      const file = name + '.png';
      const stamp = mode === 'no-js' ? null : await state(page);
      const png = await page.screenshot({path:join(dir, file), scale:'css', type:'png'});
      report.shots.push({file, ms:stamp?.ms, lastSubmit:stamp?.last, status:stamp?.status, submissions:stamp?.submissions});
      return png;
    };
    try {
      if (live) {
        await page.route('**/*', route => {
          const req = route.request(), requestURL = new URL(req.url());
          if (req.method() === 'GET' && (requestURL.origin === new URL(base).origin ||
              ['blob:', 'data:'].includes(requestURL.protocol))) return route.continue();
          check(false, 'blocked ' + req.method() + ' ' + requestURL.pathname);
          return route.abort();
        });
        page.on('response', res => {
          if (res.status() >= 400) check(false, res.status() + ' ' + new URL(res.url()).pathname);
        });
      }
      if (mode !== 'no-js') await page.addInitScript(instrument, mode);
      const response = await page.goto(url, {waitUntil:mode === 'motion' ? 'domcontentloaded' : 'load'});
      assert(response.ok(), 'HTTP ' + response.status());
      assert.equal(await page.locator('canvas[data-art="' + slug + '"]').count(), 1, 'missing art canvas');
      if (mode === 'motion') {
        if (!['morrow', 'pogo'].includes(slug)) {
          check(await page.locator('canvas[data-art][data-self-rendered]').count() === 1, 'self-rendered scene');
        }
        await motion(page, report, shot, check, inspect);
      } else {
        await page.waitForTimeout(850);
        await shot(mode);
        if (mode !== 'no-js') {
          const result = report[mode] = await state(page);
          check(result.requests === 0 && result.devices === 0 && result.submissions === 0, mode + ' stays static');
          if (mode === 'no-gpu') check(result.status === 'fallback', 'fallback status');
          if (mode === 'reduced') {
            const play = page.locator('button[data-motion]');
            check(await play.locator('[data-play]').isVisible(), 'reduced motion play control');
            if (touch) await play.tap();
            else await play.press('Space');
            await awaitActive(page);
            report.manualPlay = await state(page);
            check(report.manualPlay.devices === 1, 'one device after manual play');
            await shot('reduced-playing');
          }
        }
      }
      if (mode !== 'no-js') {
        const {errors} = await state(page);
        for (const message of errors) check(false, message);
      }
    } catch (error) {
      check(false, error.stack);
      await shot(mode + '-error').catch(() => {});
    } finally {
      await page.close();
    }
  }
  await writeFile(join(dir,'report.json'), JSON.stringify(report, null, 2) + '\n');
  const {median, p95, max} = report.perf || {};
  console.log({slug, width:viewport.width, median, p95, max, failures:report.failures});
  if (report.failures.length) process.exitCode = 1;
}

export async function runSuite({slugs, sizes}, {output = defaultOutput, inspect, live = false} = {}) {
  assert(slugs.every(slug => brands.includes(slug)), 'Unknown art slug');
  const server = live ? null : createSystemServer({databasePath:':memory:'});
  try {
    if (server) {
      assert(await server.ready, 'In-memory workspace unavailable');
      server.listen(0,'127.0.0.1');
      await once(server,'listening');
    }
    const browser = await chromium.launch({channel:'chrome', headless:true});
    try {
      const base = live ? 'https://visuals.glossquote.com/zh-hant/works' : 'http://127.0.0.1:' + server.address().port;
      for (const slug of slugs) for (const viewport of sizes) {
        await run(browser, base, slug, viewport, {output, inspect, live});
      }
    } finally { await browser.close(); }
  } finally { server?.close(); }
}

if (import.meta.main) {
  await runSuite(selectRun(process.argv.slice(2), process.env.GQ_ART_WIDTH));
}
