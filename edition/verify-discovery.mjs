// Run after a full build, or against an isolated copy of a reviewed release.
// node edition/verify-discovery.mjs .runs/edition/site
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { origin, gallery } from './gallery.mjs';
import { guidedWorks, discoveryRelease } from './discovery.mjs';

const site=resolve(process.argv[2] || '.runs/edition/site');
const read=path=>readFile(join(site,path),'utf8');
const release=JSON.parse(await read('release.json'));
assert.deepEqual(release.discovery,await discoveryRelease(site));
assert((await read('robots.txt')).includes('Sitemap: '+origin+'/sitemap.xml'));
assert((await read('team/index.html')).includes('name="robots" content="noindex'));
const sitemap=[...(await read('sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
const all=[...release.works.map(w=>w.slug),...release.carriedWorks.map(w=>w.slug),...release.brands];
const paths=['','archive/',...all.map(slug=>'works/'+slug+'/')];
const urls=['zh-hant','en'].flatMap(lang=>paths.map(path=>origin+'/'+lang+'/'+path));
assert.deepEqual([...sitemap].sort(),urls.sort());
const titles=new Set(), descriptions=new Set();
let guides=0;
for(const url of sitemap) {
  const path=new URL(url).pathname.slice(1);
  const [locale,,slug]=path.split('/');
  const html=await read(path+'index.html');
  const head=html.slice(0,html.indexOf('</head>'));
  const zh=url.replace('/en/','/zh-hant/');
  const en=url.replace('/zh-hant/','/en/');
  assert.equal(html.match(/<h1\b/g)?.length,1,url);
  assert.equal(head.match(/rel="canonical"/g)?.length,1,url);
  assert(!/noindex|nosnippet/i.test(head),url);
  for(const [key,value] of Object.entries({canonical:url,'zh-Hant':zh,en,'x-default':zh})) {
    assert(head.includes('"'+key+'" href="'+value+'"'),key+' '+url);
  }
  assert(head.includes('property="og:url" content="'+url+'"'),url);
  const image=new URL(head.match(/property="og:image" content="([^"]+)"/)[1]);
  assert.equal(image.origin,origin,url);
  await access(join(site,image.pathname.slice(1)));
  const title=head.match(/<title>(.*?)<\/title>/)?.[1];
  const desc=head.match(/name="description" content="([^"]+)"/)?.[1];
  assert(title && !titles.has(title),url+' title');
  assert(desc && !descriptions.has(desc),url+' description');
  titles.add(title);
  descriptions.add(desc);
  if (path===locale+'/') {
    assert.equal(html,gallery(locale));
    for(const work of guidedWorks) assert(html.includes('href="./works/'+work+'/"'),url+' '+work);
  }
  if(!guidedWorks.includes(slug))continue;
  guides++;
  const note=html.match(/<aside id="gq-note"[^>]*>(.*?)<\/aside>/s)?.[1];
  assert(note && note.includes('id="gq-question"'),url);
  assert(head.includes('property="og:title" content="'+title+'"'),url);
  assert(head.includes('property="og:description" content="'+desc+'"'),url);
  assert(!/<script|\bhidden\b|display:none/i.test(note),url);
  const next=new URL(note.match(/<a href="([^"]+)"/)[1],url);
  next.hash='';
  assert(sitemap.includes(next.href) && next.pathname.startsWith('/'+locale+'/'),url);
  if (slug==='turbine') {
    const {estimate}=await import(pathToFileURL(join(site,path,'plan.mjs')));
    const actual=estimate(8,12);
    assert.deepEqual(actual,{mw:144,percent:35,gwh:397.4});
    for (const value of ['144 MW','35%','397.4 GWh']) assert(note.includes(value),value);
  }
}
assert.equal(guides,guidedWorks.length*2);
console.log(JSON.stringify({pages:sitemap.length,guides,uniqueTitles:titles.size,
  uniqueDescriptions:descriptions.size,htmlSha256:release.discovery.htmlSha256},null,2));
