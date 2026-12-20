import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { printEntry, printNotes, printReference } from './print-reference.mjs';
import { compareGlass, glassNotes } from './glass-reference.mjs';
import { defaults, labels, measure } from './sofa-fit.mjs';

// These are working examples from the interactive sites. Keep them in the
// Visuals build only. The Studio apps also use the original product templates.
const notes = {
  forma: {
    zh: [
      '雙人、三人沙發尺寸怎麼選？牆寬試算與房間照片試擺｜見間 FORMA',
      '輸入牆面淨寬和左右留白，比較雙人沙發、三人沙發靠牆能不能放。用 240 公分的牆示範怎麼量含扶手的外寬，再用房間照片模擬家具擺設，下載沙發和圓几的搭配圖。',
      '怎麼用房間照片試擺沙發？',
      '選「疊嶼沙發」，點「看材質與試擺」。先用範例房調整位置，再換成自己的 JPG、PNG、WebP 或 AVIF 照片，不必開相機。一般模式最多可放四件家具。試著加一張圓几，下載搭配圖比較動線。',
      '試擺圖是手動縮放，請另外量牆面和地板。疊嶼沙發寬 224、深 96、高 76 公分。假設牆面淨寬 3 公尺，換成 300 公分，扣掉沙發寬度，兩邊合計剩 76 公分。若沙發置中，每側剩 38 公分。'
    ],
    en: [
      'FORMA · Taiwanese furniture & room preview',
      'Explore the sunlit Taipei showroom. Choose furniture and finishes, try pieces at home and book a viewing.',
      'How do I try a sofa in a photo of my room?',
      'Select the Fold sofa and open “Finishes & room preview”. Try the sample room or choose a JPG, PNG, WebP or AVIF photo. No camera is needed. Add a table and save the layout. The standard preview holds up to four pieces.',
      'Scale is adjusted by hand, so measure the wall and floor separately. The Fold sofa is 224 cm wide, 96 cm deep and 76 cm tall. Against a 300 cm wall that leaves 76 cm of space, or 38 cm on each side if you centre the sofa.'
    ],
    related: ['sill','依坪數試算裝修費','Estimate renovation costs by floor area']
  },
  sill: {
    zh: [
      '平方公尺換算坪數與室內裝修費用試算｜隅所 SILL',
      '100 平方公尺等於 30.25 坪。查平方公尺與坪數對照表，再輸入 5 到 200 坪，比較住宅或商業空間的示範工程費和設計費，下載規劃摘要。',
      '100 平方公尺幾坪？如何換算裝修面積？',
      '平方公尺乘以 0.3025 就是坪數。100 平方公尺是 30.25 坪。反過來，1 坪約等於 3.3058 平方公尺。要將坪數換算成平方公尺，請用原始坪數除以 0.3025，最後再取近似值。試算裝修費時，只計入實際要施工的室內面積。',
      '這套示範以屋況良好為前提，未計入稅金、結構補強、活動家具、家電和申請規費。下載摘要後，可另外列出這些項目的預算。'
    ],
    en: [
      'SILL Interior Design Studio, Taipei — Homes & Commercial Spaces',
      'Explore three interiors, estimate design and construction costs, and book a first meeting with SILL in Taipei.',
      'How many ping is 100 square metres?',
      'Multiply square metres by 0.3025 to get ping. A 100 m² space is 30.25 ping. One ping is about 3.3058 m². To convert back, divide ping by 0.3025 and round only at the end. For renovation estimates, count only the indoor area included in the project.',
      'The demo assumes a sound existing structure. Allow separately for taxes, structural repairs, loose furniture, appliances and permits when reviewing the downloaded plan.'
    ],
    related: ['forma','把家具放進房間照片','Preview furniture in a room photo']
  },
  patch: {
    zh: [
      '線上合成器與步進音序器｜編節奏、匯出 WAV・合拍 PATCH',
      '在瀏覽器試奏合成器，用 8 步或 16 步音序器排列旋律與鼓點，調整速度後下載音序或 44.1 kHz 單聲道 WAV。',
      '如何把一段節奏匯出成 WAV？',
      '在步進音序器選 8 步，加入音符和鼓點，播放並調整 BPM。切成 16 步後，可以在後半段加一個變化。切回 8 步只播放前半段，後 8 步仍會保留。',
      '按 WAV 會輸出一輪循環，格式為 44.1 kHz 單聲道。若有鼓點卻只聽到旋律，請確認鼓機模組已裝上。'
    ],
    en: [
      'PATCH P–01 | Modular rhythm synthesizer',
      'Play the P–01, write an 8 or 16 step loop and choose modules. Download a WAV, sequence and quote.',
      'How do I export a beat as a WAV file?',
      'Select 8 steps in the sequencer, add notes and drum hits, then play the loop and adjust BPM. Switch to 16 steps to add a variation in the second half. Returning to 8 steps preserves steps 9–16 without playing them.',
      'WAV exports one loop in 44.1 kHz mono. If only the melody plays, check that the drum module is installed.'
    ],
    related: ['halo','比較三款品牌音標','Compare three sonic logos']
  },
  turbine: {
    zh: [
      '離岸風電年發電量試算｜風速、風機座數與容量因數・風序 TURBINE',
      '設定 4 至 14 m/s 風速和 1 至 40 座風機，試算裝置容量與年發電量。用單機 12 MW 的簡化模型，了解容量因數和系統損失如何影響結果。',
      '12 座風機一年能發多少電？',
      '把風速設為 8 m/s、座數設為 12。每座額定功率為 12 MW，合計 144 MW。此示範假設容量因數為 35%、系統損失為 10%，年發電量約為 397.4 GWh。',
      '計算方式為 144 MW × 8,760 小時 × 35% × 90% ÷ 1,000。這裡用簡化的線性關係從風速推估容量因數，僅供比較情境，無法預測實際風場產量。'
    ],
    en: [
      'TURBINE | Offshore wind planning',
      'Compare offshore sites, estimate annual energy and book a planning consultation with TURBINE.',
      'How much energy can 12 turbines generate in a year?',
      'Set wind speed to 8 m/s and turbine count to 12. Each unit is rated at 12 MW, giving 144 MW in total. With a 35% capacity factor and 10% system losses, the demo estimates 397.4 GWh per year.',
      'The calculation is 144 MW × 8,760 hours × 35% × 90% ÷ 1,000. The demo uses a simplified linear relationship between wind speed and capacity factor. Use it to compare scenarios. Real sites require a separate resource assessment.'
    ]
  },
  keyform: {
    zh: [
      '機械鍵盤配色模擬與軸體選配｜68 鍵鍵盤・鍵序 KEYFORM',
      '在線上拆解 K65 機械鍵盤，查看鍵帽、軸體和定位板。選擇鋁殼、鍵帽與機械軸，試算示範價格並下載 68 鍵配置。',
      '鍵盤軸體怎麼選？用 K65 比較三種手感',
      '常連按同一顆鍵，可以試試直上直下的焰紅線性軸。喜歡打字時指尖感覺到明顯的段落，可以選琥珀段落軸。深夜打字在意敲擊聲，霜藍靜音軸在觸底時多了一層緩衝。',
      '按「分解」看鍵帽下的熱插拔軸體。保留石墨黑外殼、瓷白鍵帽和標準組，只換軸體。這套示範配置用線性軸是 NT$ 4,280，段落軸是 NT$ 4,660，靜音軸是 NT$ 4,860。'
    ],
    en: [
      'KEYFORM | K65 Custom Mechanical Keyboard',
      'Rotate and try the K65. Pick your aluminum case, caps and switches, see the price and download your custom 68-key build.',
      'Which K65 switch should I choose?',
      'For a smooth keystroke on rapid repeats, start with Ember Linear. For a distinct bump as you press down, try Amber Tactile. If you type late at night, Frost Silent cushions the impact when the key bottoms out.',
      'Select Explode to see the hot-swap switches beneath the keycaps. Keep the Graphite case, Porcelain caps and Standard kit. Changing only the switches brings the demo total to NT$ 4,280 for Linear, NT$ 4,660 for Tactile or NT$ 4,860 for Silent.'
    ]
  },
  ...printNotes,
  ...glassNotes
};

export const guidedWorks = Object.keys(notes);
export const printWorks = Object.keys(printNotes);
export const archiveGuides = [...printWorks, ...Object.keys(glassNotes)];

// The app commit stays traceable when rebuilding only the public HTML.
export async function discoveryRelease(site) {
  const hash = createHash('sha256');
  for (const locale of ['zh-hant','en']) {
    for (const folder of ['',...guidedWorks.map(slug=>'works/'+slug+'/')]) {
      const file = locale+'/'+folder+'index.html';
      hash.update(file+'\0').update(await readFile(join(site,file))).update('\0');
    }
  }
  return {guidedWorks,htmlSha256:hash.digest('hex')};
}

function escape(text) {
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
}

// Scoped to the end of the product page, outside each app's dynamic controls.
const style = `<style>
#gq-note{display:block;box-sizing:border-box;clear:both;padding:clamp(32px,5vw,76px) max(6vw,calc(50% - 36rem));color:#262724;background:#f5f5f2;border-top:1px solid #dbdcd8;text-align:start;font:400 1rem/1.8 system-ui,sans-serif;letter-spacing:normal;overflow-wrap:anywhere}
#gq-note h2{margin:0 0 1rem;font:600 clamp(1.25rem,2vw,1.7rem)/1.4 system-ui,sans-serif;color:inherit;letter-spacing:normal}
#gq-note p{margin:.7em 0;font:inherit;color:inherit}
#gq-note a{display:inline-block;padding-block:10px;min-height:44px;box-sizing:border-box;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:.22em}
#gq-note a:focus-visible{outline:3px solid #204ab1;outline-offset:2px}
@media print{#gq-note{display:none}}
</style>`;

function areaPicker(en) {
  const field = (label, value) =>
    '<label>'+label+'<input type="text" inputmode="decimal" autocomplete="off" aria-describedby="gq-area-help" value="'+value+'"></label>';
  return `<template id="gq-area-template">
    <section id="gq-area" aria-labelledby="gq-area-title">
      <h3 id="gq-area-title">${en?'Floor area converter':'坪數換算'}</h3>
      <p id="gq-area-help">${en?'Choose Room size to enter the length and width in centimetres. Use up to four decimal places. This leaves the estimate above unchanged.':'只知道長和寬？選「房間長寬」，用公分輸入。每個數字可填到小數點後四位，換算不會改動上方的裝修試算。'}</p>
      <div class="gq-area-row">
        <label>${en?'Convert from':'已知資料'}
          <select autocomplete="off">
            <option value="sqm">${en?'Square metres':'平方公尺'}</option>
            <option value="ping">${en?'Ping':'坪數'}</option>
            <option value="cm">${en?'Room size':'房間長寬'}</option>
          </select>
        </label>
        <div data-area-mode="sqm">${field(en?'Area (m²)':'面積（平方公尺）','100')}</div>
        <div data-area-mode="ping">${field(en?'Area (ping)':'面積（坪）','1')}</div>
        <div data-area-mode="cm">${field(en?'Length (cm)':'長（公分）','300')}${field(en?'Width (cm)':'寬（公分）','400')}</div>
      </div>
      <output aria-label="${en?'Converted area':'面積換算結果'}" aria-live="polite" aria-atomic="true"></output>
    </section>
  </template>`;
}

function areaReference(en) {
  const rows = [20, 40, 60, 80, 100, 120, 150].map(area =>
    '<tr><th scope="row">'+area+' m²</th><td>'+(area*3025/10000)+(en?' ping':' 坪')+'</td></tr>');
  const reverse = [1, 5, 10, 15, 20, 25, 30, 36].map(ping =>
    '<tr><th scope="row">'+ping+(en?' ping':' 坪')+'</th><td>'+(ping*10000/3025).toFixed(2)+' m²</td></tr>');
  return `${areaPicker(en)}
  <table>
    <caption>${en?'Floor area conversion table':'平方公尺與坪數對照表'}</caption>
    <thead><tr><th scope="col">${en?'Square metres':'平方公尺'}</th><th scope="col">${en?'Ping':'坪數'}</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>
  <table>
    <caption>${en?'Ping to square metres, rounded to two decimals':'坪數換算平方公尺，取到小數點後兩位'}</caption>
    <thead><tr><th scope="col">${en?'Ping':'坪數'}</th><th scope="col">${en?'Approx. area':'約幾平方公尺'}</th></tr></thead>
    <tbody>${reverse.join('')}</tbody>
  </table>
  <h3>${en?'How do I use measurements in centimetres?':'只量到長寬公分，房間有幾坪？'}</h3>
  <p>${en?'A rectangular room measuring 300 × 400 cm is 3 × 4 m. Its floor area is 12 m², or 12 × 0.3025 = 3.63 ping. For an L-shaped room, add the areas of two non-overlapping rectangles first. The cost planner covers 5–200 ping. A room of 3.63 ping falls below its minimum.':'長方形房間量到 300 × 400 公分，先各除以 100，得到 3 × 4 公尺。面積是 12 平方公尺，12 × 0.3025 ＝ 3.63 坪。遇到 L 形房間，先拆成兩個不重疊的長方形，分別算面積再加總。這裡的裝修試算適用 5 至 200 坪，單算這間 3.63 坪的房間會低於下限。'}</p>
  <h3>${en?'What if the estimate takes half-ping steps?':'試算只能填半坪，30.25 坪怎麼算？'}</h3>
  <p>${en?'Compare 30 and 30.5 ping in the cost planner. Keep Residential and Full selected. The demo total, including construction and design, ranges from NT$2,565,000 to NT$3,810,000 at 30 ping, and from NT$2,607,750 to NT$3,873,500 at 30.5 ping. Keep 30.25 ping on your original plan.':'打開「空間規劃試算」，選住宅、全室，分別輸入 30 和 30.5 坪。按此處的示範單價，30 坪的工程費加設計費是 256 萬 5,000 至 381 萬元，30.5 坪是 260 萬 7,750 至 387 萬 3,500 元。把這兩次試算當作參考，圖面仍保留原本的 30.25 坪。'}</p>
  <a href="#plan">${en?'Open the cost planner':'回到空間規劃試算'} ↑</a>`;
}

const areaStyle = `<style>
#gq-jump{display:inline-flex;align-items:center;box-sizing:border-box;min-height:44px;max-width:100%;margin:0 0 .65rem;color:#784329;font:550 1rem/1.5 system-ui,sans-serif;text-decoration:underline;text-underline-offset:.24em;overflow-wrap:anywhere}
#gq-jump:focus-visible,#gq-note:focus-visible{outline:3px solid #204ab1;outline-offset:3px}
#gq-note:focus-visible{outline-offset:-4px}
@media print{#gq-jump{display:none}}
#gq-to-area{display:inline-flex;min-height:44px;align-items:center;max-width:100%;padding-block:.35rem;font:500 1rem/1.5 system-ui,sans-serif;text-decoration:underline;text-underline-offset:.22em}
@media print{#gq-to-area{display:none}}
#gq-note,#gq-area{scroll-margin-top:1.25rem}
#gq-area{margin:1.5rem 0 2.5rem;padding:1.25rem 0;border-block:1px solid #9eaaa2}
#gq-area h3{margin:0}
#gq-area .gq-area-row,#gq-area [data-area-mode]:not([hidden]){display:grid;gap:.85rem;min-width:0}
#gq-area label{display:grid;align-content:end;gap:.25rem;font:500 1rem/1.55 system-ui,sans-serif;min-width:0}
#gq-area input,#gq-area select{box-sizing:border-box;width:100%;min-width:0;min-height:48px;padding:.55rem .6rem;border:1px solid #737b74;border-radius:0;background-color:#fff;color:#262724;font:inherit}
#gq-area input[aria-invalid=true]{border:2px solid #983e23}
#gq-area :focus-visible,#gq-to-area:focus-visible{outline:3px solid #204ab1;outline-offset:3px}
#gq-area output{display:block;margin-top:1rem;font:600 1.18rem/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#33493b}
@media(min-width:44rem){#gq-area .gq-area-row{grid-template-columns:2fr 3fr;align-items:end}#gq-area [data-area-mode=cm]:not([hidden]){grid-template-columns:repeat(2,minmax(0,1fr))}}
#gq-note table{width:100%;max-width:32rem;border-collapse:collapse;margin:1.25em 0 1.75em;font:inherit;color:inherit;font-variant-numeric:tabular-nums}
#gq-note caption,#gq-note h3{font:600 1.125rem/1.6 system-ui,sans-serif;text-align:start;color:inherit;letter-spacing:normal}
#gq-note td,#gq-note th{padding:.4em .5em;border-bottom:1px solid #c7ccc7;color:inherit;font:inherit;text-align:start}
#gq-note td,#gq-note th:nth-child(2){text-align:end}
#gq-note thead th{font-weight:600}
</style>`;

// A search visit starts at the top of the work, outside the gallery and
// its product controls. Link the static tables before the first visual.
export function converterLink(main, en, slug) {
  const entry = {
    'paper-light': [/<a class="primary" href="#quote">[^<]+<span aria-hidden="true">↗<\/span><\/a>/g,
      '名片尺寸與像素換算', 'Business card sizes and pixels'],
    'afterimage-press': [/<p class="intro">[^<]+<\/p>/g,
      'A3、A2 海報尺寸與像素', 'A3 and A2 poster sizes'],
    sill: [/<\/h1>/g, '用長寬或面積換算坪數', 'Convert room size to ping']
  };
  if (!Object.hasOwn(entry, slug)) return main;
  const [pattern, zhLabel, enLabel] = entry[slug];
  assert.equal(main.match(pattern)?.length, 1, slug+' introduction changed');
  assert(!main.includes('id="gq-jump"'), slug+' already has a shortcut');
  const label = en ? enLabel : zhLabel;
  return main.replace(pattern, '$&\n      <a id="gq-jump" href="#gq-note">'+
    label+'<span aria-hidden="true"> ↓</span></a>');
}

export function describeWork(html, locale, slug) {
  if (!Object.hasOwn(notes,slug)) return html;
  const en = locale === 'en';
  const work = notes[slug];
  const [title,description,question,first,second] = work[en?'en':'zh'].map(escape);
  const related = work.related;
  const href = '/'+locale+'/'+(related?'works/'+related[0]+'/':'#works');
  const link = related?related[en?2:1]:(en?'Explore other interactive sites':'瀏覽其他互動網站案例');
  const print = printWorks.includes(slug);
  const example = print ? () => printReference(en,slug) : {forma:sofaReference, keyform:switchReference}[slug];
  const focus = print || slug==='sill' ? ' tabindex="-1"' : '';
  const body = `<aside id="gq-note" aria-labelledby="gq-question"${focus}>
  <h2 id="gq-question">${question}</h2>
  <p>${first}</p>${slug==='sill'?'\n  '+areaReference(en):''}
  <p>${second}</p>${example?'\n  '+example(en):''}
  <a href="${href}">${escape(link)} →</a>
</aside>`;
  assert(!html.includes('id="gq-note"'),slug+' already annotated');
  const head = html.slice(0,html.indexOf('</head>'));
  const next = head
    .replace(/<title>.*?<\/title>/,'<title>'+title+'</title>')
    .replace(/(<meta property="og:title" content=")[^"]+"/,'$1'+title+'"')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]+"/g,'$1'+description+'"')
    .replace(/(<meta property="og:locale:alternate" content=")[^"]+"/,'$1'+(en?'zh_TW':'en_US')+'"');
  assert(next.includes('<title>'+title+'</title>') && next.includes('content="'+title+'"'),slug);
  assert.equal(next.split('content="'+description+'"').length,3,slug);
  assert.equal(html.split('</main>').length,2,slug);
  // The archived PRISM page only accepts external CSS from its own origin.
  if (slug === 'prism-materials') return next+compareGlass(html.slice(head.length),en,question,first,second);
  let main = converterLink(html.slice(head.length),en,slug);
  if (print) {
    const css = '<link rel="stylesheet" href="/print-dimensions.css">\n';
    const module = '<script type="module" src="/print-dimensions.mjs"></script>';
    return next+css+printEntry(main,en,slug).replace('</main>',body+'\n'+module+'\n</main>');
  }
  if (slug === 'sill') {
    // The link is outside the estimator form. No script is needed for the tables.
    const heading = '<h2 tabindex="-1" data-en="Plan your space">'+(en?'Plan your space':'空間規劃試算')+'</h2>';
    assert.equal(main.split(heading).length,2);
    main = main.replace(heading, heading+'\n            <a id="gq-to-area" href="#gq-note">'+
      (en?'Area conversion and tables':'坪數換算與對照表')+' ↓</a>');
  }
  if (slug==='forma') {
    const collection = '<div id="collection">';
    assert.equal(main.split(collection).length,2);
    main = main.replace(collection, '<a id="gq-fit-link" href="#gq-fit">'+
      (en?'Compare sofa widths against your wall':'量牆寬，比較雙人與三人沙發尺寸')+' ↓</a>\n    '+collection);
  }
  const module = slug==='sill'?'\n<script type="module" src="./area-converter.mjs"></script>':
    slug==='forma'?'\n<script type="module" src="/sofa-fit.mjs"></script>':'';
  return next+style+(slug==='sill'?areaStyle:slug==='forma'?sofaStyle:'')+'\n'+main.replace('</main>',body+module+'\n</main>');
}

function switchReference(en) {
  const text = en
    ? '“Find your switch” lists the three options. Switching from Tactile to Silent adds NT$ 200. Use “Download specs” for each build and rename each file after its switch. Try a physical switch to judge feel and sound.'
    : '「選一種手感」列出三款軸體。從段落軸改成靜音軸多 NT$ 200。切換前後各按一次「下載配置」，用軸體名稱重新命名檔案，方便對照。實際手感和聲音還要試按實體鍵盤。';
  return `<p>${escape(text)}</p>`;
}

const sofaStyle = `<style>
#gq-note h3{margin:1.5em 0 .4em;font:600 1.125rem/1.6 system-ui,sans-serif;color:inherit;letter-spacing:normal}
#gq-fit-link{display:inline-block;font-size:1rem;text-decoration:underline;text-underline-offset:.24em;min-height:44px;padding:.55em 0;margin:0 0 1em}
#gq-fit{scroll-margin-top:2rem}
#gq-fit-fields{border:0;border-block:1px solid #cfc8b9;margin:1.5rem 0;padding:1em 0;min-inline-size:0;font:inherit}
#gq-fit-fields legend{font-weight:600;max-inline-size:100%;padding-inline-end:1em}
#gq-fit-fields .gq-fit-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1em;align-items:end}
#gq-fit-fields input{display:block;width:100%;min-width:0;min-height:44px;margin-top:.25em;padding:.5em .7em;font:inherit;font-size:max(1rem,16px);line-height:1.4;color:inherit;background:#fff;border:1px solid #797267;border-radius:0}
#gq-fit-fields input[aria-invalid=true]{border:2px solid #a52809}
#gq-fit-fields input:focus-visible,#gq-fit:focus-visible{outline:3px solid #0861a7;outline-offset:3px}
#gq-fit-fields [role=status]{font-variant-numeric:tabular-nums;margin:.85em 0}
#gq-fit-fields [data-fit-line]{margin:.22em 0}
#gq-fit-fields [data-fit-line]:first-child{font-weight:650}
#gq-fit-fields button{padding:.4em 1em;border:1px solid currentColor;min-height:44px;max-width:100%;font:inherit}
@media(max-width:32rem){#gq-fit-fields .gq-fit-grid{grid-template-columns:1fr}}
</style>`;

function sofaReference(en) {
  const t=(zh,english)=>en?english:zh;
  const fields = Object.entries(defaults).map(([key,value])=>
    `<label for="gq-fit-${key}">${labels[key][+en]} (cm)<input id="gq-fit-${key}" type="text" inputmode="decimal" autocomplete="off" value="${value}" aria-describedby="gq-fit-tip"></label>`).join('\n      ');
  const results = measure(defaults,en).lines.map(line=>'<p data-fit-line>'+line+'</p>').join('\n      ');
  return `<h3 id="gq-fit" tabindex="-1">${t('雙人沙發和三人沙發尺寸差多少？','How much wider is a three-seat sofa?')}</h3>
  <p>${t('以 IKEA 台灣的 KIVIK 灰米色 Gislatorp 為例，雙人座外寬 190 公分，三人座外寬 228 公分，相差 38 公分。兩款的座面寬各為 140、180 公分。量牆時請看含扶手的外寬，其他款式可以換成自己的數字。','For example, IKEA Taiwan lists the grey-beige KIVIK Gislatorp two-seater at 190 cm wide and the three-seater at 228 cm, a difference of 38 cm. Their seats measure 140 cm and 180 cm respectively. Compare the outside widths including the arms. Enter the dimensions of your own choices below.')}</p>
  <p>${t('先量門框到櫃子之間能用的牆寬。假設有 240 公分，左右各想留 10 公分，外寬上限就是 240 − 10 − 10 ＝ 220 公分。留白可依需求調整。','Measure the clear wall between obstacles such as a door frame and a cabinet. With 240 cm of wall and a 10 cm gap at each end, the maximum width is 240 − 10 − 10 = 220 cm. Choose your own gaps.')}</p>
  <fieldset id="gq-fit-fields" lang="${t('zh-Hant','en')}" disabled>
    <legend>${t('靠牆放得下嗎？','Will it fit along the wall?')}</legend>
    <div class="gq-fit-grid">
      ${fields}
    </div>
    <p id="gq-fit-tip">${t('請填公分，最多一位小數。兩邊貼齊時，每側留白填 0。','Use centimetres to one decimal place. For no gap, enter 0.')}</p>
    <div role="status" aria-atomic="true">
      ${results}
    </div>
    <button type="button" data-fit-reset>${t('還原範例','Restore example')}</button>
  </fieldset>
  <p>${t('這裡只比牆面寬度。還要核對沙發深度、開門方向和搬運路線。照片試擺使用展間的疊嶼沙發。','This compares widths only. Check depth, door swing and the delivery route separately. The photo preview uses the showroom’s Fold sofa.')}</p>
  <h3>${en?'Will the sofa and coffee table fit together?':'量完沙發尺寸，前面還放得下圓几嗎？'}</h3>
  <p>${en?'Suppose the room is 300 cm deep. Start with the sofa against the wall and leave the 45 cm gap specified for the 84 cm Tide table. That leaves 300 − 96 − 45 − 84 = 75 cm beyond the table. If the sofa sits 10 cm away from the wall, the remaining space drops to 65 cm. Mark the edges on the floor with tape and check the door swing.':'假設房間淨深 300 公分，沙發先靠牆，依汐紋圓几的說明，在沙發和這張直徑 84 公分的圓几之間留 45 公分。圓几另一側剩下 300 − 96 − 45 − 84 ＝ 75 公分。若沙發要離牆 10 公分，就只剩 65 公分。可以用紙膠帶在地上標出邊界，試走一次，再看看門能不能完全打開。'}</p>`;
}
