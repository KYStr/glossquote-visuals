import { catalogFor, cardMarkup } from '../public/studio-catalog.mjs';
import { guides } from './studio-guides.mjs';

export const studioOrigin = 'https://demo.glossquote.com';
const route = guide => '/guides/' + guide.slug + '/';
const languages = ['', '?lang=en'];
const guideAt = new Map(guides.map(guide => [route(guide), guide]));
const paths = ['/', ...guideAt.keys()];

function meta(path, english, title, description, image) {
  const base = studioOrigin + path;
  const canonical = base + languages[Number(english)];
  return `<title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="zh-Hant" href="${base}">
  <link rel="alternate" hreflang="en" href="${base}?lang=en">
  <link rel="alternate" hreflang="x-default" href="${base}">
  <meta property="og:type" content="${path === '/' ? 'website' : 'article'}">
  <meta property="og:site_name" content="GlossQuote Studio">
  <meta property="og:locale" content="${english ? 'en_US' : 'zh_TW'}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${studioOrigin}${image}">
  <meta name="twitter:card" content="summary_large_image">`;
}

function moreGuides(english, current) {
  const links = guides.filter(g => g !== current).map(g => {
    const label = (english ? g.en : g.zh).title;
    return `<li><a href="${route(g)}${english ? '?lang=en' : ''}">${label}</a></li>`;
  });
  return `<section class="frame guide-list">
    <h2>${english ? 'Workflow guides' : '操作指南'}</h2>
    <ul>${links.join('\n')}</ul>
  </section>`;
}

// Translate only the controlled text elements of the home template. The same
// data-en values are used by studio.mjs for direct static previews.
function englishHome(html) {
  return html.replace('<html lang="zh-Hant">','<html lang="en">')
    .replace(/ data-en="([^"]+)">[^<]*(?:<br>[^<]*)?</g, (_, text) =>
      ` data-en="${text}">${text.replace('|','<br>')}<`)
    .replace(/aria-label="[^"]+" data-aria="([^"]+)"/g,'aria-label="$1" data-aria="$1"')
    .replace('href="/" class="brand"', 'href="/?lang=en" class="brand"')
    .replace('href="/team/"', 'href="/team/?lang=en"')
    .replace('href="/?lang=en" lang="en">EN</a>', 'href="/" lang="zh-Hant">繁中</a>')
    .replaceAll('https://visuals.glossquote.com/zh-hant/', 'https://visuals.glossquote.com/en/')
    .replace('href="/ember/"','href="/ember/?lang=en"')
    .replace('炭町　廚房單','SUMIMACHI / KITCHEN').replace('味噌炭烤雞腿','Charcoal chicken')
    .replace('白飯','Rice').replace('進入點餐　↗','Order food ↗')
    .replace('搜尋功能，例如候補、抽成','Search tasks, e.g. waitlists')
    .replace('例如，需要手動把訂單抄到倉庫的出貨單。','For example, our team retypes every order into a packing list.');
}

export function studioHome(template, english) {
  const title = english ? 'Try 8 business systems online | GlossQuote Studio' : template.match(/<title>([^<]+)<\/title>/)[1];
  const description = english
    ? 'Try eight business systems for restaurants, bakeries, hotels, inventory, salons, repairs, classes and design quotes. Test workflows and download a project brief.'
    : template.match(/<meta name="description" content="([^"]+)">/)[1];
  const cards = catalogFor(english).map(item => cardMarkup(item,english)).join('\n');
  return (english ? englishHome(template) : template)
    .replace(/<meta name="description"[^>]+>\s*<title>[^<]+<\/title>/,meta('/',english,title,description,'/counter.webp'))
    .replace('<div id="cards"></div>',`<div id="cards">${cards}</div>`)
    .replace('<!-- studio-guides -->',moreGuides(english));
}

// Only these fixed examples are rendered here. They never use a visitor's data.
function trialCheck(text, href, english) {
  if (!text.check) return '';
  const {caption,columns,rows,tip} = text.check;
  const headings = columns.map(col => `<th scope="col">${col}</th>`).join('');
  const body = rows.map(([step,...values]) =>
    `<tr><th scope="row">${step}</th>${values.map(value => `<td>${value}</td>`).join('')}</tr>`);
  return `
      <div class="trial-check">
        <a class="primary" href="${href}">${text.trial} ↗</a>
        <p>${english ? 'No signup required for an individual trial. Use fictional data only.' : '個人試用免註冊，請只填虛構資料。'}</p>
        <table>
          <caption>${caption}</caption>
          <thead><tr>${headings}</tr></thead>
          <tbody>${body.join('\n')}</tbody>
        </table>
        <p>${tip}</p>
      </div>`;
}

function guidePage(guide, english) {
  const lang = english ? 'en' : 'zh-Hant';
  const suffix = english ? '?lang=en' : '';
  const text = english ? guide.en : guide.zh;
  const path = route(guide);
  const image = '/shots/' + guide.project + (english ? '-en' : '') + '.webp';
  const title = text.title + (english ? ' | GlossQuote Studio' : '｜GlossQuote Studio');
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${meta(path,english,title,text.description,image)}
  <link rel="icon" href="/studio.svg">
  <link rel="stylesheet" href="/studio.css">
</head>
<body class="studio">
  <header class="frame mast">
    <a href="/${suffix}" class="brand"><i class="symbol" aria-hidden="true"></i><b>GlossQuote</b> <span>Studio</span></a>
    <nav><a id="language" href="${path}${english ? '' : '?lang=en'}" lang="${english ? 'zh-Hant' : 'en'}">${english ? '繁中' : 'EN'}</a></nav>
  </header>
  <main>
    <article class="frame workflow">
      <a href="/${suffix}#systems">← ${english ? 'All systems' : '所有試用系統'}</a>
      <h1>${text.title}</h1>
      <p>${text.intro}</p>${trialCheck(text,'/'+guide.project+'/'+suffix,english)}
      <h2>${text.heading}</h2>
      <ol>${text.steps.map(([name,detail]) => `<li><h3>${name}</h3><p>${detail}</p></li>`).join('\n')}</ol>
      <h2>${text.question}</h2>
      <p>${text.answer}</p>
      <img src="${image}" width="1200" height="800" loading="lazy" alt="${english ? 'Preview of the demo with fictional data' : '以虛構資料展示的系統試用畫面'}">
      <p>${english ? 'These steps use a fresh individual trial. Use fictional data only. Your previous entries may change the results.' : '以上步驟以新的個人試用資料為例。請只填虛構資料，先前做過的操作可能影響結果。'}</p>
      <a class="primary" href="/${guide.project}/${suffix}">${text.action} ↗</a>
    </article>
    ${moreGuides(english,guide)}
  </main>
  <footer class="frame"><span>GlossQuote Studio</span><a class="mobile-brands" href="https://glossquote.com/${english ? 'en/' : ''}index.html">${english ? 'More tools' : '更多線上工具'} ↗</a></footer>
</body>
</html>`;
}

// This is an exact list of editorial pages, not a prefix rule. Neither app
// slugs nor workspace state can contribute URLs or page content.
const entries = new Map();
for (const [path,guide] of guideAt) {
  for (const suffix of languages) {
    entries.set(path + suffix, {type:'text/html',body:guidePage(guide,Boolean(suffix))});
  }
}
const urls = paths.flatMap(path => languages.map(suffix => studioOrigin + path + suffix));
entries.set('/sitemap.xml',{type:'application/xml', body:`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n')}
</urlset>
`});
// Crawlers must be able to see noindex responses on trial and team routes.
entries.set('/robots.txt',{type:'text/plain',body:`User-agent: *
Allow: /
Sitemap: ${studioOrigin}/sitemap.xml
`});

export function publicDocument(url) {
  return entries.get(url);
}
