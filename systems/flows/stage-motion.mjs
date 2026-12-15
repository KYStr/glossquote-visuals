// node systems/flows/stage-motion.mjs [halo foldwood aperture sill]
// GQ_ART_WIDTH=390 or 1440 selects a viewport. GQ_LIVE=1 uses the public
// Visuals origin, blocks writes and keeps the evidence separate from local QA.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { awaitActive, difference, runSuite, selectRun, visibleRect } from './edition-art.mjs';

const works = ['halo', 'foldwood', 'aperture', 'sill'];

async function scrollStory(page, report, shot, check) {
  const canvas = page.locator('canvas[data-art]');
  await page.evaluate(() => document.fonts.ready);
  const range = await canvas.evaluate(el => {
    // Measure the actual pinning interval instead of using the full page length
    // (which includes booking forms and the site footer).
    for (let pin = el; pin?.parentElement; pin = pin.parentElement) {
      const style = getComputedStyle(pin);
      if (style.position !== 'sticky') continue;
      const top = parseFloat(style.top) || 0;
      const frame = pin.getBoundingClientRect();
      const parent = pin.parentElement.getBoundingClientRect();
      const start = Math.max(0, scrollY + frame.top - top);
      const end = Math.min(document.scrollingElement.scrollHeight - innerHeight,
        scrollY + parent.bottom - frame.height - top);
      if (end > start) return {start:Math.round(start), end:Math.floor(end)};
    }
  });
  assert(range, 'Expected a sticky stage around the art canvas');
  const samples = [];
  const input = report.touch ? 'native scroll positions on touch viewport' : 'mouse wheel';
  report.scroll = {input, ...range, samples};
  const {width,height} = report.viewport;
  if (!report.touch) await page.mouse.move(Math.round(width/2), Math.round(height/2));
  let previous;
  // Quarter, third and half stops cover four- and five-scene layouts. Capture
  // the same positions in reverse. Human review can compare both directions.
  const stops = [0, .25, 1/3, .5, 2/3, .75, 1];
  for (const [index, fraction] of [...stops, ...stops.slice(0,-1).reverse()].entries()) {
    const down = index < stops.length;
    const target = Math.round(range.start + fraction*(range.end - range.start));
    const from = await page.evaluate(() => scrollY);
    if (report.touch) await page.evaluate(top => window.scrollTo({top,behavior:'instant'}),target);
    else if (target !== from) await page.mouse.wheel(0,target-from);
    await page.waitForTimeout(780);
    const frame = await canvas.evaluate(el => {
      const controls = [...document.querySelectorAll(
        '[aria-current]:not([aria-current=false]),[aria-pressed=true],[aria-selected=true],h1,h2,h3,[data-chapter],[data-scene],[data-step]')];
      const visible = controls.filter(node => {
        const box = node.getBoundingClientRect();
        return box.width && box.height && box.top < innerHeight && box.bottom > 0 &&
          box.left < innerWidth && box.right > 0 && node.checkVisibility({opacityProperty:true,visibilityProperty:true});
      });
      return {y:scrollY, status:el.dataset.status, data:{...el.dataset},
        labels:visible.slice(0,10).map(node => (node.getAttribute('aria-label') || node.innerText || node.id)
          .trim().replace(/\s+/g,' ').slice(0,90))};
    });
    const label = (down ? 'down-' : 'up-') + Math.round(fraction*100);
    const step = {label, fraction, target, ...frame};
    samples.push(step);
    const png = await shot(label);
    check(frame.status === 'active', label + ' scene remains active');
    if (index) check(down ? frame.y > from : frame.y < from, label + ' scroll direction');
    if (frame.status === 'active') {
      step.pixels = await page.evaluate(() => artProbe.sample());
      check(step.pixels.visible > 0, label + ' empty GPU output');
      if (previous) step.diff = await difference(page,previous,png,await visibleRect(page,canvas));
    }
    previous = png;
  }
  check(Math.abs(samples.at(-1).y - samples[0].y) <= 2, 'return to first scene');
  check(samples.slice(1,stops.length).filter(s=>s.pixels?.changed && s.diff?.changed).length >= 3,
    'fewer than three distinct changes while scrolling forward');
  check(samples.slice(stops.length).filter(s=>s.pixels?.changed && s.diff?.changed).length >= 3,
    'fewer than three distinct changes while scrolling backward');
  await page.evaluate(() => window.scrollTo({top:0, behavior:'instant'}));
}

async function walkRooms(page, report, shot, check) {
  const canvas = page.locator('canvas[data-art=sill]');
  const hit = selector => report.touch ? page.locator(selector).tap() : page.locator(selector).click();
  const select = key => hit('button[data-work="' + key + '"]');
  const confirm = async key => {
    await page.locator('button[data-work="' + key + '"][aria-pressed=true]').waitFor();
    await page.locator('#home-room').waitFor();
    await awaitActive(page);
    await hit('#home-room');
    await page.waitForTimeout(200);
    await awaitActive(page);
  };
  const rooms = report.rooms = [];
  let first, previous;
  for (const key of ['light','kiln','tide']) {
    await select(key);
    await confirm(key);
    const room = {key, title:await page.locator('#name').innerText(),
      input:report.touch ? 'tap #enter-room × 4' : 'hold W for 1800ms'};
    rooms.push(room);
    const [x,y,w,h] = await visibleRect(page,canvas);
    // Keep the walkthrough controls and their focus/hover states out of the comparison.
    const region = [x,y,w,Math.floor(h*.75)];
    const start = await shot(key+'-start');
    if (previous) {
      room.switch = await difference(page,previous,start,region);
      check(room.switch.meanDelta > 3, key + ' room did not visibly change');
    }
    first ??= start;
    previous = start;
    if (report.touch) {
      for (let i=0; i<4; i++) {
        await hit('#enter-room');
        await page.waitForTimeout(440);
      }
    } else {
      await page.keyboard.down('w');
      try { await page.waitForTimeout(1800); }
      finally { await page.keyboard.up('w'); }
    }
    await awaitActive(page);
    const walked = await shot(key+'-walk');
    await confirm(key);
    const reset = await shot(key+'-reset');
    room.movement = await difference(page,start,walked,region);
    room.reset = await difference(page,start,reset,region);
    check(room.movement.meanDelta > 3, key + ' insufficient travel');
    check(room.reset.meanDelta < room.movement.meanDelta, key + ' reset not closer to starting view');
  }
  check(new Set(rooms.map(r => r.title)).size === 3, 'three distinct project titles');
  for (const [name,sequence] of [['return',['light']],['rapid-return',['kiln','tide','light']]]) {
    for (const key of sequence) await select(key);
    await confirm('light');
    const result = await shot(name);
    const diff = await difference(page,first,result,await visibleRect(page,canvas));
    report[name] = {diff, devices:await page.evaluate(() => artProbe.devices.length)};
    check(diff.meanDelta < rooms[0].movement.meanDelta, name + ' original room restored');
  }
}

async function inspect(page, report, shot, check) {
  if (report.slug === 'sill') await walkRooms(page,report,shot,check);
  if (['foldwood','aperture'].includes(report.slug)) await scrollStory(page,report,shot,check);
}

export function stageRun(args, env) {
  const selected = selectRun(args.length ? args : works, env.GQ_ART_WIDTH);
  assert(selected.slugs.every(slug=>works.includes(slug)), 'Expected a slug from ' + works.join(', '));
  const live = env.GQ_LIVE === '1';
  const output = resolve(import.meta.dirname,'../../.runs/stage',live ? 'motion-live' : 'motion');
  return {selected, options:{live, output, inspect}};
}

if (import.meta.main) {
  const {selected, options} = stageRun(process.argv.slice(2),process.env);
  await runSuite(selected,options);
}
