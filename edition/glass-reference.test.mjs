import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import originals from './archive.json' with { type:'json' };
import { archiveGuides, describeWork } from './discovery.mjs';
import { gallery } from './gallery.mjs';

const hash = s => createHash('sha256').update(s).digest('hex');
const slug = 'prism-materials';

test('every archived guide uses a pristine, hash-pinned input, even after going live', () => {
  assert.equal(originals.length,349);
  const pinned = originals.filter(r=>r.length === 3);
  for (const [path,digest,s] of pinned) assert.equal(hash(s),digest,path);
  const paths = new Set(pinned.map(([path])=>path));
  for (const id of archiveGuides) for (const lang of ['zh-hant','en']) {
    const path = lang+'/works/'+id+'/index.html';
    assert(paths.has(path),path+' needs original HTML for restore-archive.mjs');
    const plain = pinned.find(r=>r[0]===path)[2];
    assert(!plain.includes('id="gq-note"'));
    assert(describeWork(plain,lang,id).includes('id="gq-note"'));
  }
});

for (const locale of ['zh-hant','en']) {
  const en = locale === 'en';
  const original = originals.find(a=>a[0]===locale+'/works/'+slug+'/index.html')[2];
  const build = html => describeWork(html,locale,slug);

  test(locale+': the original product controls and styles are untouched', () => {
    const html = build(original);
    for (const pattern of [
      /<form\b[^>]*>.*?<\/form>/gs, /<article\b[^>]*>.*?<\/article>/gs,
      /<script\b.*?<\/script>/gs, /<link\b[^>]+>/g, /<meta http-equiv=[^>]+>/g,
      /<figure\b.*?<\/figure>/gs, /<h1\b.*?<\/h1>/gs, /<input\b[^>]+>/g,
      /<button\b.*?<\/button>/gs, /<img\b[^>]+>/g, /<section id="sample-builder".*?<\/main>/s
    ]) {
      const before = original.match(pattern);
      assert(before?.length, 'fixture changed '+pattern);
      assert.deepEqual([...html.match(pattern)], [...before]);
    }
    assert.doesNotMatch(html, /<style\b| style=| on\w+=/i);
    assert.throws(()=>build(html));
  });

  test(locale+': compare the same two finishes listed in the builder', () => {
    const html = build(original);
    const section = html.match(/<aside id="gq-note".*?<\/aside>/s)[0];
    assert.match(section, /tabindex="-1"/);
    assert.doesNotMatch(section, /<script|\bhidden\b|display:none|data-(?:select|product|list-link)/i);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(ids).size,ids.length);
    for (const [,anchor] of html.matchAll(/href="#([^"]+)"/g)) assert(ids.includes(anchor),anchor);
    for (const name of (en ? ['Linear Rib','Etched Satin'] : ['直紋折影','柔霧蝕刻'])) {
      assert(original.includes('>'+name+'</option>'));
      assert.equal(section.split(name).length,3);
    }
    for (const label of (en?['Add to list','Download sample brief']:['加入清單','下載選樣需求'])) {
      assert(original.includes('>'+label+'<') && section.includes(label),label);
    }
    assert(section.includes(en?'No samples are shipped':'沒有寄送服務'));
    assert.throws(()=>build(original.replace('RB–03','RB–88')),/specimen/);
    assert.throws(()=>build(original.replace('class="hero-intro"','class="lead"')),/introduction/);
    assert.throws(()=>build(original.replace('id="sample-builder"','id="list"')),/sample builder/);
  });

  test(locale+': room-planning links stay in the selected language', () => {
    const index = gallery(locale);
    const links = [...index.matchAll(/<nav class="print-tools".*?<\/nav>/gs)];
    assert.equal(links.length,2);
    const navigation = links[1][0];
    assert(navigation.includes(en?'Reeded vs frosted glass':'長虹玻璃與霧面玻璃'));
    assert.deepEqual([...navigation.matchAll(/href="([^"]+)"/g)].map(x=>x[1]),
      ['./works/sill/','./works/forma/','./works/prism-materials/']);
  });
}
