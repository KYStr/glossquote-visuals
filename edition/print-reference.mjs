import assert from 'node:assert/strict';
import { dimensions } from './print-dimensions.mjs';

export const printNotes = {
  'paper-light': {
    zh: [
      '名片尺寸幾公分？90 × 54 mm 出血與像素換算｜紙與光',
      '紙與光的名片成品是 9 × 5.4 公分。看橫式與直式尺寸、每邊出血 1 mm 的完稿範例，輸入印刷廠要求的出血和解析度，算出全版圖片要幾像素。',
      '名片尺寸幾公分？完稿要多留多少？',
      '這款橫式名片裁好是 90 × 54 mm，換成公分是 9 × 5.4 公分。改成直式就是 5.4 × 9 公分。先核對印刷廠給的刀模，其他款式可能不同。',
      '假設每邊要留 1 mm 出血，左右各加 1 mm，上下也各加 1 mm。橫式完稿寬 92 mm、高 56 mm。把底色或照片延伸到出血邊，姓名和電話往裁切線內縮，依印刷廠的安全範圍排版。'
    ],
    en: [
      'Business card size in cm, bleed and pixels | Paper & Light',
      'A 9 × 5.4 cm card with 1 mm bleed on each side needs a 92 × 56 mm file. Check portrait and landscape sizes or calculate pixels at your printer’s resolution.',
      'How much bleed do I add to a 90 × 54 mm card?',
      'This landscape card measures 90 × 54 mm after trimming. That is 9 × 5.4 cm, or 5.4 × 9 cm in portrait. Check the template for your chosen card before you start.',
      'For 1 mm of bleed on every edge, add 1 mm on the left and right and another 1 mm at the top and bottom. The landscape file measures 92 × 56 mm. Extend photos and background colours to the outer edge. Keep names and phone numbers inside the printer’s safe area.'
    ],
    related:['afterimage-press','查 A3、A2 海報尺寸','Look up A3 and A2 poster sizes']
  },
  'afterimage-press': {
    zh: [
      'A3、A2 海報尺寸幾公分？出血與像素換算｜疊印',
      '直式 A3 海報是 29.7 × 42 公分，A2 是 42 × 59.4 公分。比較牆面空間和出血尺寸，依解析度換算圖片像素，選紙色與印量試算雙色海報費用。',
      'A3 和 A2 海報尺寸差多少？',
      '直式 A3 尺寸是 297 × 420 mm（29.7 × 42 公分），A2 尺寸是 420 × 594 mm（42 × 59.4 公分）。兩張直式 A3 左右並排，剛好是一張橫式 A2。橫放時把寬和高對調。',
      '如果公告欄可用範圍是寬 35、高 50 公分，貼一張直式 A3，左右合計剩 5.3 公分，上下合計剩 8 公分。A2 光是短邊就有 42 公分，轉向也放不下。挑尺寸看裁好的海報，交印時再加出血。'
    ],
    en: [
      'A3 and A2 poster dimensions, bleed and pixels | Afterimage Press',
      'Compare 29.7 × 42 cm A3 and 42 × 59.4 cm A2 posters. Fit a noticeboard, check pixel dimensions with bleed and estimate a two-ink print run.',
      'How much bigger is an A2 poster than A3?',
      'A portrait A3 poster measures 297 × 420 mm (29.7 × 42 cm). A2 measures 420 × 594 mm (42 × 59.4 cm). Two portrait A3 sheets side by side make one landscape A2. Swap width and height for landscape.',
      'On a 35 × 50 cm noticeboard, portrait A3 leaves 5.3 cm of spare width and 8 cm of spare height in total. Even the short side of A2 measures 42 cm, so it will not fit either way. Measure the space using trim size and add bleed only for printing.'
    ],
    related:['paper-light','查橫式、直式名片尺寸','Look up portrait and landscape business card sizes']
  }
};

export function printEntry(main, en, slug) {
  const card=slug==='paper-light';
  const anchor=card ? /<a [^>]*data-collection="cards"[^>]*>.*?<\/a>/g
    : /<h2 id="print-title">[^<]*<\/h2>\s*<p>[^<]*/g;
  assert.equal((main.match(anchor)||[]).length,1,slug);
  const label = card ? (en?'Card size and bleed':'名片尺寸與出血')
    : (en?'Compare A3 and A2 sizes':'比較 A3、A2 海報尺寸');
  return main.replace(anchor,'$&'+(card?'\n        ':'<br>')+
    '<a id="gq-to-print" href="#gq-note">'+label+' ↓</a>');
}

export function printReference(en, slug) {
  const card=slug==='paper-light';
  const format=card?'card':'A3', bleed=card?'1':'3';
  const rows=[];
  for (const size of (card?[format]:[format,'A2'])) {
    for (const edge of ['0',bleed]) {
      const {file,pixels}=dimensions(size,card?'landscape':'portrait',edge,'300');
      const label = (card?'':size+' ') + (edge==='0' ? (en?'Trim':'成品') :
        (en?'With bleed':'含出血'));
      rows.push('<tr><th scope="row">'+label+'</th><td>'+file.join(' × ')+'</td><td>'+pixels.join(' × ')+'</td></tr>');
    }
  }
  const note=en?'Values here leave your print choices unchanged.':'這裡的數字不會改動上方的選項。';
  return `<table>
    <caption>${card?(en?'Landscape card':'橫式名片'):(en?'Portrait poster':'直式海報')}${en?' · 300 PPI, '+bleed+' mm bleed per edge':'範例，每邊出血 '+bleed+' mm，解析度 300 PPI'}</caption>
    <thead><tr><th scope="col">${en?'Size':'尺寸'}</th><th scope="col">${en?'W × H (mm)':'寬 × 高（mm）'}</th><th scope="col">${en?'Min. pixels (px)':'最少像素（px）'}</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>
  <template id="gq-print-template">
    <section id="gq-print" aria-labelledby="gq-print-title"${card?' data-fixed="card"':''}>
      <h3 id="gq-print-title">${en?'Calculate image size with bleed':'算出含出血的圖片尺寸'}</h3>
      <p id="gq-print-hint">${en?'Use your printer’s specifications. Enter 0 to see trim size.':'請照印刷廠的規格填寫。只看成品尺寸時，出血填 0。'}${en?' ':''}${note}</p>
      <div class="gq-print-fields">
        ${card?'':'<label>'+(en?'Poster':'海報')+'<select data-print="format" autocomplete="off"><option>A3</option><option>A2</option></select></label>'}
        <label>${en?'Orientation':'方向'}<select data-print="orientation" autocomplete="off">
          <option value="portrait"${card?'':' selected'}>${en?'Portrait':'直式'}</option>
          <option value="landscape"${card?' selected':''}>${en?'Landscape':'橫式'}</option>
        </select></label>
        <label>${en?'Bleed per edge (mm)':'每邊出血（mm）'}<input type="text" inputmode="decimal" autocomplete="off" data-print="bleed" aria-describedby="gq-print-hint" value="${bleed}"></label>
        <label>${en?'Resolution (PPI)':'解析度（PPI）'}<input type="text" inputmode="numeric" autocomplete="off" data-print="ppi" value="300"></label>
      </div>
      <output aria-label="${en?'Image dimensions':'換算結果'}" aria-live="polite" aria-atomic="true"></output>
    </section>
  </template>
  <h3>${en?'How do I get the pixel dimensions?':'印刷檔的像素怎麼算？'}</h3>
  <p>${en?'For each side, add twice the bleed to the trim length in mm. Divide by 25.4 and multiply by the required pixels per inch (PPI). Round up for a full-page image. The sample bleed and resolution may differ from your printer’s specs.':'寬和高分開算。每一邊用「（成品毫米數 ＋ 2 × 每邊出血毫米數）÷ 25.4 × 每英吋像素數（PPI）」，有小數就進位，得到鋪滿整版所需的最少像素。出血和解析度是試算範例，交件請依印刷廠規格。'}</p>
  <a href="${card?'#quote':'#print'}">${card?(en?'Build your print brief':'回到紙品訂製需求'):(en?'Estimate a print run':'回到海報印量與估價')} ↑</a>`;
}
