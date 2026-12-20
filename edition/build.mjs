import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, copyFile, readdir, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { gallery, origin, projects } from './gallery.mjs';
import { describeWork, discoveryRelease, archiveGuides } from './discovery.mjs';

// Compose the verified 19-work release and the commercial sites. All paths
// are relative to this checkout. Never publish the server, private QA or .git.
const repo = resolve(import.meta.dirname,'..');
const original = join(repo,'.runs/flagship/site');
const site = join(repo,'.runs/edition/site');
const pub = join(repo,'systems/public');
const archive = JSON.parse(await readFile(join(original,'release.json'),'utf8'));
assert.equal(archive.commit,'f35e7abe1cb9f0192a5f8156ff2b44c64a727409');
assert.equal(archive.works.length+archive.carriedWorks.length,19);
const commit = process.env.RELEASE_COMMIT || execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim();
assert.match(commit,/^[0-9a-f]{40}$/);
const expected = new Set();
async function *walk(folder, prefix='') {
  for (const file of await readdir(folder,{withFileTypes:true})) {
    assert(!file.isSymbolicLink()&&!file.name.startsWith('.'),file.name);
    const name = prefix + file.name;
    if (file.isDirectory()) yield* walk(join(folder,file.name),name+'/');
    else if (file.isFile()) yield name;
  }
}
async function put(path,content,source) {
  expected.add(path);
  const to = join(site,path);
  await mkdir(dirname(to),{recursive:true});
  if (source) await copyFile(source,to);
  else await writeFile(to,content);
}
async function copy(source,path) {
  for await (const name of walk(source)) await put(path+name,null,join(source,name));
}
await copy(original,'');
await put('edition.css',null,join(repo,'edition/edition.css'));
for (const asset of ['print-dimensions.css','print-dimensions.mjs','sofa-fit.mjs']) await put(asset,null,join(repo,'edition',asset));
// The archive already provides both locales, assets, canonical links and sitemap entries.
for (const locale of ['zh-hant','en']) for (const slug of archiveGuides) {
  const file=locale+'/works/'+slug+'/index.html';
  await put(file, describeWork(await readFile(join(original,file),'utf8'),locale,slug));
}
const common = ['aero-bricolage.woff2','aero-bricolage-OFL.txt'];
for (const name of ['studio.css','studio.svg',...common]) await put(name,null,join(pub,name));
await copy(join(pub,'team'),'team/');
await put('team/index.html',(await readFile(join(pub,'team/index.html'),'utf8'))
  .replace('<html lang="zh-Hant">','<html lang="zh-Hant" data-site="visuals">')
  .replace('GlossQuote Studio','GlossQuote Visuals').replace('<span>Studio</span>','<span>Visuals</span>')
  .replace('/#systems','/zh-hant/#works'));
for(const [slug] of projects) for (const suffix of ['','-en']) {
  const path = 'shots/'+slug+suffix+'.webp';
  await put(path,null,join(pub,path));
}
const sitemap = [];
const protectedPaths = ['/team/*'];
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  // Translate supplied data-en text on an inert document for no-script users.
  const page = await browser.newPage({offline:true});
  // Gallery images have their own transfer budget. Keep the full-resolution
  // covers on the product pages and share small previews across both locales.
  for (const [slug,,,,,photo] of projects) {
    if (!photo.endsWith('.webp')) continue;
    const file=await readFile(join(pub,slug,photo));
    const preview=await page.evaluate(async bytes=>{
      const img=new Image();
      img.src='data:image/webp;base64,'+bytes;
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=Math.min(864,img.naturalWidth);
      canvas.height=Math.round(img.naturalHeight*canvas.width/img.naturalWidth);
      const ctx=canvas.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/webp',.85).split(',')[1];
    },file.toString('base64'));
    const small=Buffer.from(preview,'base64');
    await put('covers/'+slug+'.webp',small.length<file.length?small:file);
  }
  for (const locale of ['zh-hant','en']) {
    const home = locale+'/';
    const en = locale==='en';
    const archiveTitle = en?'Archive — GlossQuote Visuals':'舊作品｜GlossQuote Visuals';
    await put(home+'archive/index.html',(await readFile(join(original,home,'index.html'),'utf8'))
      .replace(/(https:\/\/visuals\.glossquote\.com\/(?:zh-hant|en)\/)"/g,'$1archive/"')
      .replace('href="/'+(en?'zh-hant':'en')+'/"','href="/'+(en?'zh-hant':'en')+'/archive/"')
      .replace(/<title>.*?<\/title>/,'<title>'+archiveTitle+'</title>')
      .replace(/(<meta property="og:title" content=")[^"]+/, '$1'+archiveTitle)
      .replace('GlossQuote <span>Visuals</span>',en?'Work <span>Archive</span>':'<span>舊作品</span>'));
    sitemap.push(home+'archive/');
    await put(home+'index.html',gallery(locale));
    protectedPaths.push('/'+home);
    for(const name of [...common,'client.mjs','brand-light.mjs']) await put(home+'works/'+name,null,join(pub,name));
    for(const [slug,,name,,type,,,description] of projects) {
      const folder = home+'works/'+slug+'/';
      sitemap.push(folder);
      if(slug==='forma') protectedPaths.push('/'+folder,'/'+folder+'index.html');
      else protectedPaths.push('/'+folder+'*');
      await copy(join(pub,slug),folder);
      const url = origin+'/'+folder;
      const old = 'https://demo.glossquote.com/'+slug+'/';
      let html = (await readFile(join(pub,slug,'index.html'),'utf8'))
        .replaceAll(old+'?lang=en',origin+'/en/works/'+slug+'/')
        .replaceAll(old,origin+'/zh-hant/works/'+slug+'/')
        .replaceAll('href="/"','href="/'+home+'"')
        .replaceAll('href="?lang=en"','href="/'+(en?'zh-hant':'en')+'/works/'+slug+'/"');
      if(en) html = await page.evaluate(({html,url,title,description})=>{
        const doc = new DOMParser().parseFromString(html,'text/html');
        doc.documentElement.lang='en';
        doc.title=title;
        doc.querySelector('link[rel=canonical]').href=url;
        const values = {title,description,url,locale:'en_US'};
        doc.querySelector('meta[name=description]').content=description;
        for (const [k,v] of Object.entries(values)) {
          const el=doc.querySelector('meta[property="og:'+k+'"]');
          if(el) el.content=v;
        }
        const img=doc.querySelector('meta[property="og:image"]');
        if(img) img.content=img.content.replace('/zh-hant/','/en/');
        for(const el of doc.querySelectorAll('[data-en]')) el.textContent=el.dataset.en;
        for(const el of doc.querySelectorAll('[data-label]')) el.setAttribute('aria-label',el.dataset.label);
        for(const el of doc.querySelectorAll('[data-alt]')) el.alt=el.dataset.alt;
        for(const el of doc.querySelectorAll('a[href^="/zh-hant/works/"]')) {
          el.lang='zh-Hant';
          el.hreflang='zh-Hant';
          el.setAttribute('aria-label','繁體中文');
          el.textContent='繁中';
        }
        return '<!doctype html>\n'+doc.documentElement.outerHTML+'\n';
      },{html,url,title:name.toUpperCase()+' | '+type,description});
      await put(folder+'index.html',describeWork(html,locale,slug));
      if (slug === 'sill') await put(folder+'area-converter.mjs',null,join(repo,'edition/area-converter.mjs'));
    }
  }
} finally { await browser.close(); }
await put('sitemap.xml',(await readFile(join(original,'sitemap.xml'),'utf8'))
  .replace('</urlset>',sitemap.map(path=>'  <url><loc>'+origin+'/'+path+'</loc></url>').join('\n')+'\n</urlset>'));
await put('_headers',protectedPaths.map(path=>path+`
  X-Content-Type-Options: nosniff
  Referrer-Policy: same-origin
  Permissions-Policy: ${/^\/(zh-hant|en)\/works\/forma\/(index\.html)?$/.test(path) ? 'camera=(self), microphone=(), geolocation=(), xr-spatial-tracking=(self)' : 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()'}
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'
  Cache-Control: no-cache
`).join('\n'));
await put('release.json',JSON.stringify({archiveCommit:archive.commit,commit,
  works:archive.works,carriedWorks:archive.carriedWorks,brands:projects.map(([slug])=>slug),
  discovery:await discoveryRelease(site)},null,2)+'\n');
for await(const name of walk(site)) assert(expected.has(name),'Unexpected stale file in build output: '+name);
console.log('Visuals',commit,expected.size,'files');
