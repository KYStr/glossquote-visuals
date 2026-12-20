import { test } from 'node:test';
import assert from 'node:assert/strict';
import { converterLink } from './discovery.mjs';

const pages = [
  ['paper-light','<a class="primary" href="#quote">Start <span aria-hidden="true">↗</span></a>', '名片', 'Business card'],
  ['afterimage-press','<p class="intro">Two inks</p>', '海報', 'poster'],
  ['sill','<h1>隅所</h1>', '坪數', 'ping']
];
const shortcut = /<a id="gq-jump" href="#gq-note">([^<]+)<span aria-hidden="true"> ↓<\/span><\/a>/g;

for (const [slug, anchor, zh, en] of pages) {
  for (const english of [false, true]) {
    test(slug + (english ? ' EN' : ' ZH') + ' has one plain link ahead of any form', () => {
      const page = anchor + '<form><button>Plan</button></form>';
      const html = converterLink(page, english, slug);
      const hits = [...html.matchAll(shortcut)];
      assert.equal(hits.length, 1);
      assert(hits[0][1].includes(english ? en : zh));
      assert(!hits[0][1].includes(english ? zh : en));
      assert.equal(html.indexOf(hits[0][0]), anchor.length + '\n      '.length);
      assert.equal(html.replace('\n      '+hits[0][0],''), page);
      assert.throws(() => converterLink(html, english, slug), /already has/);
    });
  }
  test(slug + ' stops if an archived introduction changed or became ambiguous', () => {
    for (const invalid of ['', anchor+anchor]) {
      assert.throws(() => converterLink(invalid, false, slug), /introduction changed/);
    }
  });
}
test('other works stay unchanged even if they share a layout', () => {
  const src = pages.map(([,anchor])=>anchor).join('');
  for (const slug of ['forma','keyform','patch','constructor','__proto__']) {
    assert.equal(converterLink(src, false, slug), src);
  }
});
