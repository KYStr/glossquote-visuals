export const projects = [
  ['forma','見間','Forma','家具選物','Furniture','cover.webp','用房間照片試擺沙發，核對牆寬。','Try a sofa in your room photo and check the wall width.'],
  ['patch','合拍','Patch','電子樂器','Instruments','cover.webp','用線上合成器編一段節奏，匯出 WAV。','Sequence a beat on a modular synth and export a WAV.'],
  ['ridge','山線','Ridge','山岳嚮導','Mountain guides','cover.webp','沿等高線找路，挑一趟山旅。','Follow the contours and book a guided hike.'],
  ['sillage','留香','Sillage','香水','Fragrance','cover.webp','看琥珀色香液注入瓶中，選一組試香。','Watch the bottle fill and select a scent to try.'],
  ['stillroom','銀幕','Stillroom','城市影展','Film festival','cover.webp','從末班車到天亮，排一晚的片單。','From the last train to dawn, plan a night of film.'],
  ['bonbon','糖格','Bonbon','巧克力','Chocolates','cover.webp','挑一顆夾心，裝滿整盒心意。','Fill a gift box with handpicked chocolates.'],
  ['turbine','風序','Turbine','離岸風電','Wind power','cover.webp','改變風速和風機座數，試算年發電量。','Vary wind speed and turbine count to estimate annual output.'],
  ['foldwood','山摺','Foldwood','親子劇場','Paper theatre','cover.webp','捲動展開森林，陪狐狸送最後一封信。','Unfold the forest and help a fox deliver one last letter.'],
  ['aperture','稜光','Aperture','攝影鏡頭','Lenses','cover.webp','轉開光圈，看見鏡筒裡的每一層。','Open the iris and explore the optics layer by layer.'],
  ['halo','聲沫','Halo','聲音設計','Sound design','cover.webp','輕點玻璃，聽聽品牌的聲音。','Tap the glass to hear a sonic identity.'],
  ['keyform','鍵序','Keyform','訂製鍵盤','Custom keyboards','layers.webp','拆解機械鍵盤，搭配軸體和鍵帽。','Take apart a mechanical keyboard and choose switches and caps.'],
  ['sill','隅所','Sill','空間設計','Interior design','cover.webp','把平方公尺換成坪，試算裝修費用。','Convert square metres to ping and estimate renovation costs.'],
  ['groove','刻室','Groove','黑膠唱片','Record shop','red.svg','把唱針放下，留一張喜歡的唱片。','Drop the needle and reserve a record.'],
  ['pelagic','洄洋','Pelagic','海洋特展','Aquarium','bloom.webp','跟著水母游，挑一個夜間場次。','Follow the jellyfish and book a night visit.'],
  ['morrow','暮枝','Morrow','花藝工作室','Floral atelier','hero.webp','選一束當季的花，寫一張卡片。','Order a seasonal bouquet with a personal note.'],
  ['pogo','汽島','Pogo','氣泡飲','Fruit soda','guava.webp','混搭三種口味，裝滿一箱氣泡飲。','Mix a case of fruit soda from three flavours.']
];
export const origin = 'https://visuals.glossquote.com';
export function gallery(locale) {
  const en = locale === 'en';
  const t = (zh,eng) => en ? eng : zh;
  const title = t('互動式網頁設計作品集｜GlossQuote Visuals','Interactive web design portfolio | GlossQuote Visuals');
  const description = t('瀏覽 GlossQuote 的 '+projects.length+' 個互動網頁設計案例。用房間照片試擺家具、依坪數試算裝修費，或用線上合成器編曲。各站提供中英文示範，不收款、不出貨。',
    'Explore '+projects.length+' interactive web design examples in Chinese and English. Try furniture in a room photo, estimate renovation costs or compose a loop. No real payments or deliveries.');
  const arrow = (rotation=0) => `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.55"><path transform="rotate(${rotation} 14 14)" d="M2 14h24m-10-10 10 10-10 10"/></svg>`;
  const sign = `<svg class="iris" aria-hidden="true" viewBox="-24 -24 48 48" fill="none" stroke="currentColor" stroke-width="1.9">${Array.from({length:9},(_,i)=>`<ellipse rx="8.5" ry="22" transform="rotate(${i*20})"/>`).join('')}</svg>`;
  return `<!doctype html>
<html lang="${t('zh-Hant','en')}">
<head>
  <meta charset="utf-8">
  <meta name="google-site-verification" content="hLAFTva0AqoC2Xdg50EeOY64I5PVHwxPYXwmVcpb1cM" />
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="theme-color" content="#081629">
  <link rel="canonical" href="${origin}/${locale}/">
  <link rel="alternate" hreflang="zh-Hant" href="${origin}/zh-hant/">
  <link rel="alternate" hreflang="en" href="${origin}/en/">
  <link rel="alternate" hreflang="x-default" href="${origin}/zh-hant/">
  <meta property="og:url" content="${origin}/${locale}/">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${origin}/${locale}/works/pelagic/drift.webp">
  <link rel="icon" href="/media/mark.svg">
  <link rel="stylesheet" href="/edition.css">
  <script type="module" src="./works/pelagic/ocean.mjs"></script>
</head>
<body>
  <a class="skip" href="#works">${t('跳至作品','Skip to work')}</a>
  <main>
    <section class="hero" aria-labelledby="title" id="top">
      <picture><source media="(max-width:700px)" srcset="./works/pelagic/rise.webp">
        <img fetchpriority="high" src="./works/pelagic/drift.webp" width="1578" height="987" alt="">
      </picture>
      <canvas data-art="pelagic" data-self-rendered tabindex="0" role="img" aria-label="${t('粉橘水母在深海中游動。按方向鍵引導，Home 鍵回到原處。','A pink jellyfish drifts in the deep. Guide it with the arrow keys and reset with Home.')}"></canvas>
      <header>
        <a class="mark" href="./">${sign}GlossQuote</a>
        <nav aria-label="${t('主選單','Navigation')}">
          <a href="#works">${t('作品一覽','Index')} <sup>${String(projects.length).padStart(2,'0')}</sup></a>
          <a href="./archive/">${t('舊作品','Archive')}</a>
          <a class="lang" href="/${t('en','zh-hant')}/" lang="${t('en','zh-Hant')}" hreflang="${t('en','zh-Hant')}">${t('EN','繁中')}</a>
        </nav>
      </header>
      <div class="lead">
        <p><i></i> ${t('品牌網站選集','Selected brand websites')}</p>
        <h1 id="title" lang="en">Visuals</h1>
        <a class="explore" href="#works"><span>${arrow(90)}</span>${t('瀏覽 '+projects.length+' 件作品','Explore '+projects.length+' projects')}</a>
      </div>
      <div class="controls">
        <button type="button" data-motion hidden>
          <span data-pause><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M4 2h3v14H4zm7 0h3v14h-3z"/></svg></span>
          <span data-play hidden><svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><path d="M4 1l12 8-12 8z"/></svg></span>
        </button>
        <span data-hint hidden><span class="desktop-hint">${t('移動游標引導水母','Move to guide the jellyfish')}</span><span class="mobile-hint">${t('輕觸引導水母','Tap to guide')}</span></span>
        <a class="feature" href="./works/pelagic/"><em>${t('洄洋','Pelagic')}</em> ${t('PELAGIC','AQUARIUM')} ${arrow(-45)}</a>
      </div>
    </section>
    <section id="works" aria-labelledby="index" tabindex="-1">
      <div class="heading"><h2 id="index">${t('互動網站案例','Interactive sites')}<sup>${String(projects.length).padStart(2,'0')}</sup></h2><span>${t('各站皆為示範，請用虛構資料體驗。','Demo sites. Please use fictional details.')}</span></div>
      <div class="grid">
${projects.map(([slug,zh,name,category,type,photo,detail,detailEn],idx)=>`        <a class="project ${slug}" href="./works/${slug}/">
          <div class="cover"><img loading="lazy" decoding="async" src="${photo.endsWith('.webp')?'/covers/'+slug+'.webp':'./works/'+slug+'/'+photo}" width="1080" height="720" alt="">${slug==='groove'?'<img loading="lazy" src="./works/groove/red-label.svg" alt="" width="240" height="240">':''}</div>
          <div class="caption"><small>${String(idx+1).padStart(2,'0')}</small>
            <div><h3>${t(zh+' <span>'+name.toUpperCase()+'</span>',name)}</h3>
            <p>${t(detail,detailEn)}</p></div>
            <span>${t(category,type)}</span>${arrow(-45)}
          </div>
        </a>`).join('\n')}
      </div>
      <nav class="print-tools" aria-label="${t('印刷完稿工具','Print preparation tools')}">
        <strong>${t('印刷尺寸換算','Print dimensions')}</strong>
        <a href="./works/paper-light/">${t('名片尺寸與出血','Business card size and bleed')} ↗</a>
        <a href="./works/afterimage-press/">${t('A3、A2 海報尺寸與像素','A3 and A2 poster sizes in pixels')} ↗</a>
      </nav>
      <nav class="print-tools" aria-label="${t('空間規劃參考','Room planning guides')}">
        <strong>${t('空間規劃','Room planning')}</strong>
        <a href="./works/sill/">${t('長寬換算坪數','Room area in ping')} ↗</a>
        <a href="./works/forma/">${t('沙發尺寸與試擺','Sofa fit and layout')} ↗</a>
        <a href="./works/prism-materials/">${t('長虹玻璃與霧面玻璃','Reeded vs frosted glass')} ↗</a>
      </nav>
    </section>
  </main>
  <footer><a class="mark" href="#top">${sign}GlossQuote</a>
    <a href="./archive/">${t('舊作品','Archive')}</a>
    <a href="https://demo.glossquote.com/${en?'?lang=en':''}">Studio ↗</a>
    <a href="#top" aria-label="${t('回到頂端','Back to top')}">${arrow(-90)}</a>
  </footer>
</body>
</html>
`;
}
