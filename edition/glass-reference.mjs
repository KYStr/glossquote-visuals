import assert from 'node:assert/strict';

// These labels refer to the three existing PRISM specimens. Their surface
// names and order data belong to the app, not to this editorial comparison.
export const glassNotes = {
  'prism-materials': {
    zh: [
      '長虹玻璃和霧面玻璃差在哪？櫃門選樣比較｜折光材料室',
      '想看見杯子的輪廓，還是要讀清罐子上的字？比較長虹玻璃、霧面玻璃與清玻璃。用同一張字卡試兩個距離，再把選好的試片加入清單。',
      '櫃門後的字，看得清嗎？',
      '長虹玻璃是帶平行直紋的壓花玻璃，隔著它看，文字的筆畫可能會錯開。霧面玻璃會讓邊緣變柔和。想看清瓶身標籤，先用清玻璃當對照。',
      '拿一張寫著「茶」的字卡，先放在實體試片後方 2 公分，再移到 30 公分。固定眼睛與試片的距離，分別在白天和開燈後看一次。記下能不能讀出字、能不能認出卡片的輪廓。'
    ],
    en: [
      'Reeded vs frosted glass for cabinet doors | PRISM Materials',
      'Compare reeded, frosted and clear glass with a label behind a cabinet door. Try two distances, check the outline and build a sample list.',
      'Can you read a label through the door?',
      'Reeded glass has parallel ribs that can split the strokes of a letter. Frosted glass softens edges. Start with clear glass if you need to read a jar label.',
      'Write “Tea” on a card. Place it 2 cm behind a physical sample, then move it back to 30 cm. Keep your viewing distance fixed. Repeat in daylight and with the lights on. Record whether you can read the word and whether you can see the outline of the card.'
    ]
  }
};

const specimens = [
  ['CL–01', '光學清透', 'Optic Clear',
    '隔著清玻璃讀標籤。這一片用來確認字體夠大、光線也夠亮。',
    'Read the label through clear glass first. Check that the text is large enough and the lighting is adequate.'],
  ['RB–03', '直紋折影', 'Linear Rib',
    '把直紋朝上，左右移動一步。觀察筆畫在哪裡斷開，換個位置後能否重新讀出。',
    'Hold the ribs upright and take a step sideways. Look for breaks in the letters and check whether the word comes back into focus.'],
  ['ST–02', '柔霧蝕刻', 'Etched Satin',
    '用這片霧面試片重試。即使字已經模糊，也可能還看得到整張字卡。',
    'Repeat with the etched sample. The card may still be visible even when the letters are hard to read.']
];

export function compareGlass(main, en, question, first, second) {
  const intro = /<p class="hero-intro">[^<]+<\/p>/g;
  const builder = '<section id="sample-builder"';
  assert.equal(main.match(intro)?.length, 1, 'PRISM introduction changed');
  assert.equal(main.split(builder).length, 2, 'PRISM sample builder changed');
  assert(!main.includes('id="gq-glass"'));
  const text = (zh, english) => en ? english : zh;
  const cards = specimens.map(([code,zh,name,check,checkEn]) => {
    const label = text(zh,name);
    const source = main.split('data-code="'+code+'"')[1]?.split('</article>')[0];
    assert(source?.includes('<h3 data-name>'+label+'</h3>'), 'Check PRISM specimen '+code);
    return `        <li><span class="mono">${code}</span><h3>${label}</h3><p>${text(check,checkEn)}</p></li>`;
  });
  const summary = text('長虹玻璃的直紋會切分輪廓，霧面玻璃則讓線條柔化。試試哪種表面適合你的櫃門。',
    'Reeded glass breaks up outlines. Frosted glass softens them. Compare the two with clear glass for your cabinet.');
  const entry = `<p class="hero-intro">${summary}</p>`;
  const link = `<p><a class="text-link" id="gq-glass" href="#gq-note">${text('用字卡比較三種玻璃','Compare three glass finishes')}<span aria-hidden="true">↓</span></a></p>`;
  const note = `<aside id="gq-note" class="frame section" aria-labelledby="gq-question" tabindex="-1">
      <header class="section-head">
        <div><p class="eyebrow">${text('櫃門選樣','Cabinet doors')}</p><h2 id="gq-question">${question}</h2></div>
        <p>${first}</p>
      </header>
      <p>${second}</p>
      <p><a href="#materials" class="text-link">${text('回看三款試片規格','Review the glass specifications')}</a></p>
      <ol class="process-grid">
${cards.join('\n')}
      </ol>
      <h3><a href="#sample-builder" class="text-link">${text('建立兩款選樣清單','Build a two-finish list')}</a></h3>
      <p>${text('在選樣工作台選「直紋折影」，數量填 1，按「加入清單」。再把「柔霧蝕刻」加 1 片，確認清單列出兩款各 1 片。用「下載選樣需求」保留紀錄。這項操作需要 JavaScript，只會產生檔案，沒有寄送服務。',
        'In the sample builder, choose Linear Rib, enter 1 and select “Add to list”. Add 1 Etched Satin sample. Check for two finishes with one sample each, then select “Download sample brief”. This requires JavaScript and saves a file. No samples are shipped.')}</p>
      <p>${text('線上光影僅供示意。實際遮蔽程度會因光線、距離和紋路而改變，請用實體樣板確認。',
        'The on-screen view is illustrative. Check actual samples under your lighting. Distance and texture affect what you can see.')}</p>
    </aside>

    `;
  // The interactive form, product cards and original shader remain intact.
  const action = /<a class="button" href="#sample-builder">[^<]+<span aria-hidden="true">↘<\/span><\/a>/g;
  assert.equal(main.match(action)?.length, 1, 'PRISM primary action changed');
  return main.replace(intro, entry).replace(action, '$&\n        '+link).replace(builder, note+builder);
}
