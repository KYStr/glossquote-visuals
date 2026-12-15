// node systems/check-layout.mjs [home|team|ember|stockroom|bloom|relay|kiln|proof ...]
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { createSystemServer } from './server.mjs';

const slugs = ['home', 'team', 'ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof', 'morrow', 'pogo', 'sill','keyform','pelagic','groove','halo','foldwood','aperture','loaf','stay'];
const subset = [...new Set(process.argv.slice(2).map(value => value === '/' ? 'home' : value))];
if (subset.some(value => !slugs.includes(value))) {
  throw Error('Choose one or more of: ' + slugs.join(', '));
}
const targets = subset.length ? subset : slugs;
const output = resolve(import.meta.dirname, '../.runs/systems/layout');
const views = [
  { width: 320, height: 568, touch: true, reduce: true },
  { width: 390, height: 844, touch: true },
  { width: 768, height: 1024, touch: true },
  { width: 1440, height: 900 },
  // Equivalent CSS viewport to a 1440×900 desktop at 200%, not OS zoom.
  { width: 720, height: 450, zoom: 2, reduce: true },
];

function measure() {
  const visible = element => {
    const box = element.getBoundingClientRect();
    return box.width > 2 && box.height > 2 && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  };
  const inView = element => {
    const box = element.getBoundingClientRect();
    return box.left < innerWidth && box.right > 0 && box.top < innerHeight && box.bottom > 0;
  };
  const label = element => (element.getAttribute('aria-label') || element.innerText ||
    element.title || element.name || element.tagName).trim().replace(/\s+/g, ' ').slice(0, 55);
  const controls = [...document.querySelectorAll('a[href],button,input,textarea,select,[role="button"]')].filter(visible);
  const small = controls.filter(element => {
    const box = element.getBoundingClientRect();
    return box.width < 43.5 || box.height < 43.5;
  });
  const textElements = [...document.querySelectorAll('body *')].filter(element =>
    element.firstChild && [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim()) &&
    visible(element));
  const clipped = textElements.filter(element => {
    if (element.matches('textarea,pre,code,option,select')) return false;
    const style = getComputedStyle(element);
    return (['hidden', 'clip'].includes(style.overflowX) && element.scrollWidth > element.clientWidth + 2) ||
      (['hidden', 'clip'].includes(style.overflowY) && element.scrollHeight > element.clientHeight + 2);
  });
  const root = document.documentElement;
  const assets = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
  return {
    transferredBytes: assets.reduce((sum, entry) => sum + entry.transferSize, 0),
    firstContentfulPaintMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
    lang: root.lang,
    width: root.clientWidth,
    overflow: Math.max(0, root.scrollWidth - root.clientWidth),
    heading: document.querySelector('h1')?.textContent.trim().slice(0, 110),
    reduced: matchMedia('(prefers-reduced-motion:reduce)').matches,
    screenText: textElements.filter(inView).map(label).join(' ').slice(0, 120),
    controls: controls.length,
    firstControls: controls.filter(inView).slice(0, 8).map(label),
    smallTargets: [...new Set(small.map(label))].slice(0, 8),
    possibleClipping: [...new Set(clipped.map(label))].slice(0, 8),
    brokenImages: [...document.images].filter(image => image.complete && !image.naturalWidth && image.currentSrc)
      .map(image => image.getAttribute('src')).slice(0, 6),
    animations: document.getAnimations().filter(animation => animation.playState === 'running' &&
      animation.effect?.getTiming().iterations === Infinity).length,
  };
}

async function keyboardProbe(page) {
  const trace = [];
  for (let index = 0; index < 5; index++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      let element = document.activeElement;
      while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement;
      if (!element || element === document.body) return null;
      const rect = element.getBoundingClientRect();
      return {
        label: (element.getAttribute('aria-label') || element.innerText || element.name || element.tagName)
          .replace(/\s+/g, ' ').slice(0, 48),
        focusVisible: element.matches(':focus-visible'),
        onScreen: rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth,
      };
    });
    if (stop) trace.push(stop);
  }
  return trace;
}

async function check(browser, origin, slug, lang, view) {
  const {width, height, touch = false, zoom = 1, reduce = false} = view;
  const id = [slug, lang, width, ...(zoom > 1 ? ['zoom2'] : [])].join('-');
  const errors = new Set();
  const notes = new Set();
  const result = {id, slug, lang, view};
  const context = await browser.newContext({
    viewport: {width, height}, deviceScaleFactor: zoom, locale: lang === 'en' ? 'en-US' : 'zh-TW',
    isMobile: touch, hasTouch: touch, timezoneId: 'Asia/Taipei', serviceWorkers: 'block',
    reducedMotion: reduce ? 'reduce' : 'no-preference',
  });
  try {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      errors.add('External request: ' + url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.add('Exception: ' + error.message));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.add(msg.text().slice(0, 220));
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.add(response.status() + ' ' + new URL(response.url()).pathname);
      if (new URL(response.url()).pathname === '/api/' + (slug === 'team' ? 'team/me' : slug) && response.ok()) result.api = response.status();
    });
    const address = origin + (slug === 'home' ? '/' : '/' + slug + '/') + (lang === 'en' ? '?lang=en' : '');
    const response = await page.goto(address);
    if (!response.ok()) throw Error('Page returned HTTP ' + response.status());
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(measure);
    result.layout = layout;
    if (layout.width !== width) errors.add('Viewport mismatch: ' + layout.width);
    if (layout.overflow > 1) errors.add('Horizontal overflow: ' + layout.overflow + 'px');
    if (layout.lang !== lang) errors.add('Document lang: ' + layout.lang);
    if (!layout.heading) errors.add('Missing h1');
    if (!layout.screenText) errors.add('No text visible in the initial viewport');
    if (!layout.controls) errors.add('No visible controls');
    if (!layout.firstControls.length) notes.add('No control in the initial viewport');
    if (layout.brokenImages.length) errors.add('Broken image');
    if (slug !== 'home' && result.api !== 200) errors.add('No successful initial API request');
    if (layout.reduced !== reduce) errors.add('Reduced motion mismatch');
    if (reduce && layout.animations) notes.add('Inspect continuous motion');
    if (layout.possibleClipping.length) notes.add('Inspect clipping');
    if (layout.smallTargets.length) notes.add('Inspect targets under 44px');
    result.screenshot = id + '.png';
    await page.screenshot({path: resolve(output, result.screenshot), scale:'css', animations:'disabled'});
    if (!touch) {
      result.focus = await keyboardProbe(page);
      if (!result.focus.length) errors.add('No Tab stops');
      if (!result.focus.some(stop => stop.focusVisible && stop.onScreen)) errors.add('No visible focus targets');
      if (result.focus.some(stop => !stop.onScreen)) notes.add('Inspect offscreen focus');
    }
  } catch (error) {
    errors.add(error.message.slice(0, 350));
  } finally {
    await context.close();
  }
  result.errors = [...errors];
  result.notes = [...notes];
  if (errors.size) console.error(id, result.errors.join(' | '));
  return result;
}

await mkdir(output, {recursive:true});
const server = createSystemServer({databasePath:':memory:'});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  // One disposable headless Chrome process. No connection to a desktop browser or saved profile.
  browser = await chromium.launch({channel:'chrome', headless:true});
  const rows = [];
  for (const slug of targets) {
    for (const view of views) {
      const cases = await Promise.all(['zh-Hant', 'en'].map(lang => check(browser, origin, slug, lang, view)));
      rows.push(...cases);
    }
    const batch = rows.filter(row => row.slug === slug);
    console.log(slug, batch.filter(row => !row.errors.length).length + '/' + batch.length, 'automated layout checks');
  }
  const report = {
    time: new Date().toISOString(), chrome: browser.version(),
    scope:'Initial renders and first five desktop Tab stops. Small targets and clipped text are review hints. 720px is 200% equivalent reflow.',
    rows,
  };
  const reportName = subset.length ? targets.join('-') + '.json' : 'report.json';
  await writeFile(resolve(output, reportName), JSON.stringify(report, null, 2) + '\n');
  console.log('Evidence:', resolve(output, reportName));
  if (rows.some(row => row.errors.length)) process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}
