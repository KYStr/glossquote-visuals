// Run after a full build, or against an isolated copy of a reviewed release.
// node edition/verify-discovery.mjs .runs/edition/site
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { origin, gallery } from './gallery.mjs';
import { guidedWorks, discoveryRelease, printWorks } from './discovery.mjs';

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
    assert.equal(await read('edition.css'),await readFile(new URL('./edition.css',import.meta.url),'utf8'));
    for(const work of guidedWorks) assert(html.includes('href="./works/'+work+'/"'),url+' '+work);
  }
  if (printWorks.includes(slug) || slug === 'sill') {
    const link = '<a id="gq-jump" href="#gq-note">';
    const stop = slug==='sill' ? '<section id="work"' :
      slug==='paper-light' ? '<figure class="paper-plate">' : '<p class="formats">';
    const at=html.indexOf(link);
    assert.equal(html.split('id="gq-jump"').length,2,url);
    assert(at>html.indexOf('</h1>') && at<html.indexOf(stop) && at<html.indexOf('<form'),url);
    assert.equal(html.split('href="#gq-note"').length,3,url);
    assert.equal(html.split('id="gq-note"').length,2,url);
    assert(html.includes('<aside id="gq-note" aria-labelledby="gq-question" tabindex="-1">'),url);
    const label = html.slice(at + link.length,html.indexOf('<span',at));
    const [zh,en] = {
      'paper-light':['名片','Business card'],
      'afterimage-press':['海報','poster'],
      sill:['坪數','ping']
    }[slug];
    assert(label.includes(locale==='en'?en:zh),url);
  } else {
    assert(!html.includes('id="gq-jump"'),url);
  }
  if(!guidedWorks.includes(slug))continue;
  guides++;
  const note=html.match(/<aside id="gq-note"[^>]*>(.*?)<\/aside>/s)?.[1];
  assert(note && note.includes('id="gq-question"'),url);
  assert(head.includes('property="og:title" content="'+title+'"'),url);
  assert(head.includes('property="og:description" content="'+desc+'"'),url);
  assert(!/<script|\bhidden\b|display:none/i.test(note),url);
  const links = [...note.matchAll(/<a href="([^"]+)"/g)].map(match => new URL(match[1],url));
  assert.equal(links.length,slug === 'sill' || slug === 'prism-materials' || printWorks.includes(slug) ? 2 : 1);
  for(const next of links) {
    if (next.hash) assert(html.includes('id="'+next.hash.slice(1)+'"') || next.hash === '#works',url);
    const destination = new URL(next);
    destination.hash='';
    assert(sitemap.includes(destination.href) && destination.pathname.startsWith('/'+locale+'/'),url);
  }
  if (slug === 'prism-materials') {
    const enPage = locale === 'en';
    assert(head.includes("style-src 'self'") && !/<style\b| style="/i.test(html),url);
    assert.equal(html.split('id="gq-glass" href="#gq-note"').length,2,url);
    assert(html.includes('id="gq-note" class="frame section" aria-labelledby="gq-question" tabindex="-1"'),url);
    assert(html.indexOf('id="gq-glass"') < html.indexOf('class="hero-figure"'),url);
    assert(html.indexOf('id="materials"') < html.indexOf('id="gq-note"'),url);
    assert(html.indexOf('id="gq-note"') < html.indexOf('id="sample-builder"'),url);
    assert.deepEqual(links.map(a=>a.href),[url+'#materials',url+'#sample-builder'],url);
    for(const term of (enPage?['Reeded glass','Frosted glass','2 cm','30 cm','Add to list','Download sample brief']:
      ['長虹玻璃','霧面玻璃','壓花玻璃','2 公分','30 公分','加入清單','下載選樣需求'])) assert(note.includes(term),term);
    const options = [...html.matchAll(/data-code="([^"]+)"[^>]*>.*?<h3 data-name>([^<]+)<\/h3>/gs)];
    assert.equal(options.length,3,url);
    for(const [,code,label] of options) assert(note.includes('>'+code+'</span><h3>'+label+'</h3>'),code);
  }
  if (printWorks.includes(slug)) {
    const card=slug==='paper-light';
    const before=html.slice(0,html.indexOf('<aside id="gq-note"'));
    assert(before.includes(card?'<dd>90 × 54 mm</dd>':'<option value="A3">A3 · 297 × 420 mm</option>'),url);
    if(!card)assert(before.includes('<option value="A2">A2 · 420 × 594 mm</option>'),url);
    assert.equal((before.match(/id="gq-to-print" href="#gq-note"/g)||[]).length,1,url);
    assert(before.indexOf('id="gq-to-print"')<before.indexOf('<form') && before.includes('</form>'),url);
    assert(!/<style\b| style=/.test(html) && head.includes("style-src 'self';") && head.includes("connect-src 'none';"),url);
    assert.equal((head.match(/href="\/print-dimensions\.css"/g)||[]).length,1,url);
    assert.equal((html.match(/<script type="module" src="\/print-dimensions\.mjs"><\/script>/g)||[]).length,1,url);
    for (const file of ['print-dimensions.css','print-dimensions.mjs']) {
      const bytes=await read(file);
      assert.equal(bytes,await readFile(new URL('./'+file,import.meta.url),'utf8'),file);
      assert(!/\b(?:fetch|sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|cookie|innerHTML|eval|url|@import)\b/.test(bytes),file);
    }
    const picker=note.match(/<template id="gq-print-template">([\s\S]*?)<\/template>/)?.[1];
    assert(picker?.includes('aria-live="polite"') && !/<form|\sname=|\son\w+=/i.test(picker),url);
    assert.deepEqual([...picker.matchAll(/data-print="(\w+)"/g)].map(m=>m[1]),
      [...(card?[]:['format']),'orientation','bleed','ppi']);
    assert(picker.includes(card?'data-fixed="card"':'<option>A3</option><option>A2</option>'),url);
    assert(picker.includes('value="'+(card?'landscape':'portrait')+'" selected'),url);
    assert(picker.includes('value="'+(card?'1':'3')+'"') && picker.includes('value="300"'),url);
    const text=note.replace(/<template.*?<\/template>/s,'');
    assert(text.includes('25.4') && text.includes('300 PPI') && text.includes('<caption>'),url);
    assert.equal((text.match(/scope="col"/g)||[]).length,3,url);
    assert.equal((text.match(/scope="row"/g)||[]).length,card?2:4,url);
    const cases=card?[[90,54],[92,56]]:[[297,420],[303,426],[420,594],[426,600]];
    for(const sides of cases) {
      const px=sides.map(mm=>Math.ceil(mm*300/25.4));
      assert(text.includes('<td>'+sides.join(' × ')+'</td><td>'+px.join(' × ')+'</td>'),url);
    }
    assert.deepEqual(links.map(a=>a.href),[url+(card?'#quote':'#print'),origin+'/'+locale+'/works/'+
      (card?'afterimage-press':'paper-light')+'/'],url);
  }
  if(slug==='sill'){
    assert.equal((html.match(/id="gq-to-area" href="#gq-note"/g)||[]).length,1,url);
    assert.equal((html.match(/<script type="module" src="\.\/area-converter\.mjs"><\/script>/g)||[]).length,1,url);
    const picker=note.match(/<template id="gq-area-template">([\s\S]*?)<\/template>/)?.[1];
    assert(picker && picker.includes(locale==='en'?'Floor area converter':'坪數換算'),url);
    assert.equal((picker.match(/inputmode="decimal"/g)||[]).length,4,url);
    assert.equal((picker.match(/data-area-mode="/g)||[]).length,3,url);
    assert(!/(?:<form|\sname=|\son\w+=)/i.test(picker),url);
    for(const mode of ['sqm','ping','cm']) {
      assert(picker.includes('option value="'+mode+'"') && picker.includes('data-area-mode="'+mode+'"'),url);
    }
    const js=await read(path+'area-converter.mjs');
    const expected=await readFile(new URL('./area-converter.mjs',import.meta.url),'utf8');
    assert.equal(js,expected,url);
    assert(!/\b(?:fetch|sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|cookie|innerHTML|eval)\b/.test(js),url);
    assert(note.includes('<output aria-label="') && note.includes('aria-live="polite"'),url);
    const {quote}=await import(pathToFileURL(join(site,path,'plan.mjs')));
    assert.deepEqual([30,30.5].map(area=>quote({use:'home',level:'full',area}).total),
      [[2565000,3810000],[2607750,3873500]]);
    assert(note.includes('href="#plan"') && note.includes('0.3025') && note.includes('30.25'));
    for(const area of [20,40,60,80,100,120,150]) {
      const ping=Number((area*0.3025).toFixed(5));
      assert(note.includes('>'+area+' m²</th><td>'+ping+' '),url);
    }
    const tables=[...note.matchAll(/<table>(.*?)<\/table>/gs)];
    assert.equal(tables.length,2,url);
    for(const table of tables) {
      assert(table[1].includes('<caption>'),url);
      assert.equal((table[1].match(/scope="col"/g)||[]).length,2,url);
    }
    for(const ping of [1,5,10,15,20,25,30,36]) {
      const area=(ping/0.3025).toFixed(2);
      assert(tables[1][1].includes('>'+ping+(locale==='en'?' ping':' 坪')+'</th><td>'+area+' m²<'),url);
    }
    const depth=300, width=400, ping=depth*width/10000*0.3025;
    assert(note.includes('300 × 400') && note.includes(ping.toFixed(2)) && note.includes((1/0.3025).toFixed(4)),url);
    assert(ping<Number(html.match(/<input[^>]+id="area"[^>]+min="(\d+)"/)?.[1]),url);
    for(const value of (locale==='en'?['2,565,000','3,810,000','2,607,750','3,873,500']:['256 萬 5,000','381 萬','260 萬 7,750','387 萬 3,500'])) assert(note.includes(value),value);
  }
  if(slug==='forma'){
    const fit='sofa-fit.mjs';
    const source=await readFile(join(import.meta.dirname,fit),'utf8');
    assert.equal(await read(fit),source,url);
    assert.equal(html.split('src="/sofa-fit.mjs"').length,2,url);
    const toFit='id="gq-fit-link" href="#gq-fit"';
    assert.equal(html.split(toFit).length,2,url);
    assert(html.indexOf('id="pieces"') < html.indexOf(toFit) && html.indexOf(toFit) < html.indexOf('id="collection"'),url);
    assert.equal(note.split('id="gq-fit" tabindex="-1"').length,2,url);
    const lang=locale==='en'?'en':'zh-Hant';
    assert(note.includes('<fieldset id="gq-fit-fields" lang="'+lang+'" disabled>'),url);
    assert(note.includes('role="status" aria-atomic="true"') && note.includes('type="button" data-fit-reset'),url);
    assert(note.includes('KIVIK') && note.includes('Gislatorp') && note.includes('240 − 10 − 10'),url);
    assert(note.includes(locale==='en'?'outside widths including the arms':'含扶手的外寬'),url);
    assert(!note.includes('<form') && !note.includes('data-en='),url);
    assert.equal(note.split('aria-describedby="gq-fit-tip"').length,5,url);
    const {defaults,measure}=await import(pathToFileURL(join(site,fit)));
    assert.deepEqual(defaults,{wall:'240',side:'10',two:'190',three:'228'});
    for(const [key,value] of Object.entries(defaults)){
      const id='gq-fit-'+key;
      assert.equal(note.split('id="'+id+'"').length,2,url);
      assert(note.includes('<label for="'+id+'">') && note.includes('<input id="'+id+'" type="text" inputmode="decimal" autocomplete="off" value="'+value+'"'),url);
    }
    const lines=[...note.matchAll(/<p data-fit-line>(.*?)<\/p>/g)].map(x=>x[1]);
    assert.deepEqual(lines,measure(defaults,locale==='en').lines,url);
    assert.deepEqual(lines.map(line=>line.match(/\d+/g)),[['220'],['190','30'],['228','8'],['224','4']],url);
    if(locale==='zh-hant'){
      assert(title.includes('沙發尺寸') && title.includes('房間照片試擺'),url);
      assert(desc.includes('牆面淨寬') && desc.includes('模擬家具擺設'),url);
    }
    assert(html.includes('224 × 96 × 76 cm'));
    assert(html.includes('84 × 84 × 36 cm'));
    const furniture = await read(path+'furniture.mjs');
    assert(furniture.includes('四周預留 45 cm 通道') && furniture.includes('Allow 45 cm around the table.'),url);
    assert(note.includes(locale==='en'?'45 cm gap':'留 45 公分'),url);
    for(const value of [300-224,(300-224)/2]) assert(note.includes(String(value)));
    assert(note.includes('300 − 96 − 45 − 84') && note.includes(String(300-96-45-84)) && note.includes(String(300-96-45-84-10)),url);
    assert(note.includes(locale==='en'?'224 cm wide, 96 cm deep and 76 cm tall':'寬 224、深 96、高 76 公分'),url);
  }
  if (slug==='keyform') {
    const {catalog,defaults,total}=await import(pathToFileURL(join(site,path,'catalog.mjs')));
    assert.deepEqual(defaults,{shell:'graphite',caps:'porcelain',stem:'linear',kit:'core'});
    const enPage=locale==='en';
    const amounts=['linear','tactile','silent'].map(stem=>total({...defaults,stem}));
    const prices=[...note.matchAll(/NT\$ ([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
    assert.deepEqual(prices,[...amounts,amounts[2]-amounts[1]],url);
    for(const k of ['shell','caps','kit']) {
      assert(note.includes(catalog[k].options[defaults[k]][enPage?1:0]),url+' '+k);
    }
    for(const stem of ['linear','tactile','silent']) {
      const opt=catalog.stem.options[stem];
      assert(note.includes(opt[enPage?1:0]) && html.includes(opt[4]),url+' '+stem);
      assert.equal(html.split('data-build="'+stem+'"').length,2,url+' '+stem);
    }
    const before=html.slice(0,html.indexOf('<aside id="gq-note"'));
    for(const label of (enPage?['Download specs','Explode','Find your switch']:['下載配置','分解','選一種手感'])) {
      assert(before.includes(label) && note.includes(label),url+' '+label);
    }
    assert(note.includes(enPage?'physical switch':'實體鍵盤'),url);
    assert.equal(before.split('id="feel"').length,2,url);
    assert(note.includes(enPage?'rename each file':'重新命名檔案'),url);
    // The custom builder hides the feel section while this note remains visible.
    assert(!note.includes('#feel'),url);
    assert.deepEqual(links.map(a=>a.href),[origin+'/'+locale+'/#works'],url);
  }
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
