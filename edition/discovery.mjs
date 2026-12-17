import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// These are working examples from the interactive sites. Keep them in the
// Visuals build only. The Studio apps also use the original product templates.
const notes = {
  forma: {
    zh: [
      '3D 家具試擺｜用房間照片預覽家具搭配・見間 FORMA',
      '逛 3D 展間，挑選低椅、圓几、沙發與立燈。用範例房或自己的照片試擺，手動調整比例，下載搭配圖。這是互動家具網站示範。',
      '沒有開相機，也能試擺家具嗎？',
      '可以。選一件家具，點「看材質與試擺」，先用範例房比較圓几和低椅的位置，再換成自己的房間照片。一般模式最多可放四件家具。',
      '手動縮放只能預覽搭配效果。下載試擺圖後，還是要用家具實際尺寸核對牆距與走道寬度。'
    ],
    en: [
      'FORMA · Taiwanese furniture & room preview',
      'Explore the sunlit Taipei showroom. Choose furniture and finishes, try pieces at home and book a viewing.',
      'Can I preview furniture without using a camera?',
      'Yes. Choose a piece and open “Finishes & room preview”. Try a table and a chair in the sample room, then switch to your own photo. The standard preview holds up to four pieces.',
      'Manual scaling gives you a visual estimate. After saving the image, check the actual furniture dimensions against your wall and walkway measurements.'
    ],
    related: ['sill','依坪數試算裝修費','Estimate renovation costs by floor area']
  },
  sill: {
    zh: [
      '室內裝修費用試算｜按坪數比較工程費與設計費・隅所 SILL',
      '瀏覽住宅與商業空間的 3D 案例，輸入 5 至 200 坪，比較局部、全室與訂製裝修的示範預算。工程費與設計費分開列出，可下載規劃摘要。',
      '同樣的坪數，局部和全室裝修差在哪裡？',
      '在「空間規劃試算」選住宅，把坪數固定在 36 坪。先選局部，記下工程費和設計費，再切換全室。分開比較兩項費用，就能看出哪一項推高了總預算。',
      '這套示範以屋況良好為前提，未計入稅金、結構補強、活動家具、家電和申請規費。下載摘要後，可另外列出這些項目的預算。'
    ],
    en: [
      'SILL Interior Design Studio, Taipei — Homes & Commercial Spaces',
      'Explore three interiors, estimate design and construction costs, and book a first meeting with SILL in Taipei.',
      'What changes between a refresh and a full renovation?',
      'Choose Residential in the cost planner and leave the area at 36 ping. Note the construction and design figures under Refresh, then switch to Full. Compare each cost separately to see what drives the change in the total.',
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
      '怎麼分開比較鍵盤配色和軸體？',
      '按「分解」，從上往下看 PBT 鍵帽、熱插拔軸體與鋁合金定位板。先固定軸體，只換鍵帽和鋁殼顏色，方便比較配色。',
      '選好顏色後，再到「選一種手感」比較軸體說明與價格。點「下載配置」保留規格，換一組軸體就能對照兩份清單。'
    ],
    en: [
      'KEYFORM | K65 Custom Mechanical Keyboard',
      'Rotate and try the K65. Pick your aluminum case, caps and switches, see the price and download your custom 68-key build.',
      'How do I compare keyboard colours and switches separately?',
      'Select Explode to inspect the PBT caps, hot-swap switches and aluminium plate. Keep the switches fixed while you experiment with case and keycap colours.',
      'Once you like the colours, compare switch descriptions and prices under “Find your switch”. Use “Download specs”, then choose another switch and compare the two builds.'
    ]
  }
};

export const guidedWorks = Object.keys(notes);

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

export function describeWork(html, locale, slug) {
  if (!Object.hasOwn(notes,slug)) return html;
  const en = locale === 'en';
  const work = notes[slug];
  const [title,description,question,first,second] = work[en?'en':'zh'].map(escape);
  const related = work.related;
  const href = '/'+locale+'/'+(related?'works/'+related[0]+'/':'#works');
  const link = related?related[en?2:1]:(en?'Explore other interactive sites':'瀏覽其他互動網站案例');
  const body = `<aside id="gq-note" aria-labelledby="gq-question">
  <h2 id="gq-question">${question}</h2>
  <p>${first}</p>
  <p>${second}</p>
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
  return next+style+'\n'+html.slice(head.length).replace('</main>',body+'\n</main>');
}
