const english = new URLSearchParams(location.search).get('lang') === 'en';
const select = (zh, en) => english ? en : zh;
const catalog = [
  ['ember', 'sales', '炭町', 'Sumimachi', '餐飲點餐與廚房出單', 'Table ordering & kitchen tickets',
    '選餐、調整口味、送出桌單，再到廚房接單出餐。', 'Customize a dish, place a table order, then prepare it in the kitchen.',
    '桌邊點餐、口味加註、訂單進度、廚房接單、售完設定、菜單編輯、桌況與收銀、營收日報', 'Table ordering, customizations, kitchen queue, availability, menu, cash register, daily sales'],
  ['stockroom', 'ops', '合庫', 'Stockroom', '進銷存 ERP', 'Inventory & purchasing',
    '從缺貨訂單開採購單，入庫、出貨後核對庫存。', 'Restock a short order, receive the beans and verify dispatch.',
    '客戶訂單、庫存保留、缺料採購、收發貨、異動明細、供應商、應收應付與收支對帳', 'Sales orders, reservations, purchasing, receipts, stock ledger, suppliers, receivables and payables'],
  ['bloom', 'booking', '留白髮所', 'Bloom', '美髮預約與排班', 'Salon appointments',
    '替自己約個時間，切到櫃檯安排設計師的班表。', 'Book a cut, then manage your stylist’s calendar at the front desk.',
    '服務時長、設計師空檔、線上預約、休息鎖定、改期、會員服務史、行事曆提醒、完工與抽成結算', 'Service durations, availability, booking, time off, rescheduling, history, calendar, commission settlement'],
  ['relay', 'ops', '巡修', 'Relay', '到府維修與派工', 'Service dispatch',
    '分派維修案件，跟著師傅到場、記錄工料並結案。', 'Assign the right technician, log parts and labor, and close a job.',
    '案件登記、時段衝突、師傅指派、完工紀錄、工料核對、照片、路線、客戶歷程與月結', 'Intake, conflict checks, assignments, work records, charges, completion photos, routes and monthly accounts'],
  ['kiln', 'booking', '土日陶所', 'Kiln', '課程報名與候補', 'Classes & waitlists',
    '報名陶藝課，從老師的名冊看取消後誰能遞補。', 'Join a pottery class and watch the roster update when a seat opens.',
    '課程人數、團體報名、候補順序、取消遞補、簽到、開課、學員名冊、收退費與結算', 'Capacity, group bookings, waitlists, promotion, attendance, class creation, students, payments and refunds'],
  ['proof', 'sales', '映樣', 'Proof', '設計報價與客戶簽核', 'Estimates & approval',
    '送出一份設計報價，依客戶意見修訂並確認定稿。', 'Quote a project, handle client feedback and approve the final version.',
    '單價折扣、有效期限、客戶回覆、改版紀錄、定稿輸出、客戶資料、合約與分期請款', 'Line items, discounts, expiry, feedback, revisions, export, customer records, contracts and billing'],
  ['morrow','brand','暮枝','Morrow','花束訂製與取件','Bespoke bouquets',
    '挑一束花、寫好花卡，預約到店取件。','Select a bouquet, write a card and arrange pickup.',
    '花束型錄、尺寸選擇、花卡預覽與下載、取件日期、改單、花房製作與領取紀錄','Bouquet catalog, sizes, card preview and download, pickup date, edits, preparation and collection'],
  ['pogo','brand','汽島','Pogo','氣泡飲混箱與出貨','Custom soda cases',
    '搭配三種果味，把一箱飲料交給店員揀貨。','Build a case from three fruit sodas and pick the order in the shop.',
    '風味切換、混搭箱、餘量提示、運費試算、扣回庫存、口味單下載、揀貨與出貨','Flavor selector, custom packing, capacity, shipping cost, stock updates, packing list download and dispatch'],
  ['sill','brand','隅所','Sill','室內設計試算與初談','Interior design estimates',
    '從喜歡的案例開始，試算裝修預算、約設計師聊聊。','Choose an interior, estimate your budget and book a consultation.',
    '空間作品、裝修級別、設計費與工程試算、時段預約、改期、規劃摘要與案件追蹤','Interior portfolio, finish levels, design and construction estimates, bookings, rescheduling, project summary and tracking']
].map(([id, group, zh, en, title, titleEn, task, taskEn, features, featuresEn]) => ({
  id, group, name: select(zh,en), title: select(title,titleEn),
  task: select(task,taskEn), features: select(features,featuresEn)
}));

const find = selector => document.querySelector(selector);
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'GlossQuote Studio | Brand sites & business tools';
  document.querySelectorAll('[data-en]').forEach(el => {
    const [top, bottom] = el.dataset.en.split('|');
    el.textContent = top;
    if (bottom) el.append(document.createElement('br'),bottom);
  });
  document.querySelectorAll('[data-aria]').forEach(el => el.setAttribute('aria-label',el.dataset.aria));
  for (const feature of document.querySelectorAll('.feature')) feature.href = feature.pathname + '?lang=en';
  find('.brand').href = '/?lang=en';
  find('#account').href = '/team/?lang=en';
  find('.mobile-brands').href = find('#brands').href = 'https://visuals.glossquote.com/en/';
  find('#language').textContent = '繁中';
  find('#language').lang = 'zh-Hant';
  find('#language').href = '/';
  find('#notes').placeholder = 'For example, our team retypes every order into a packing list.';
}
fetch('/api/team/me', {cache:'no-store'}).then(res => res.json()).then(data => {
  if (!data.user) return;
  find('#account').textContent = select('我的團隊','My team');
  for (const feature of document.querySelectorAll('.feature')) {
    if (feature.pathname === '/' + data.team.slug + '/') continue;
    feature.href = find('#account').href;
    feature.querySelector('.line span').textContent = select('登出團隊後試用','Sign out first to try');
  }
  for (const card of document.querySelectorAll('.project')) {
    if (card.pathname === '/' + data.team.slug + '/') {
      card.querySelector('.caption span').textContent += select(' · 我的團隊',' · My team');
    } else {
      card.href = find('#account').href;
      card.querySelector('p').textContent = select('請先登出目前團隊，再試用這一套系統。','Sign out of your current team to try this system.');
    }
  }
}).catch(() => {});
// Keep the nine full-size preview captures out of the cover's first load.
function loadPreview(img) {
  img.src = img.dataset.source;
  previews?.unobserve(img);
}
const previews = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) loadPreview(entry.target);
},{rootMargin:'140px'}) : null;
for (const item of catalog) {
  const card = document.createElement('a');
  card.className = 'project ' + item.id;
  card.href = '/' + item.id + '/' + (english ? '?lang=en' : '');
  card.dataset.group = item.group;
  card.innerHTML = `
    <div class="shot"><img data-source="/shots/${item.id}${english ? '-en' : ''}.webp" width="1200" height="800" alt="" loading="lazy"></div>
    <div class="caption"><span>${item.name}</span><h3>${item.title}</h3><i aria-hidden="true">↗</i></div>
    <p>${item.task}</p>`;
  find('#cards').append(card);
  const img = card.querySelector('img');
  if (previews) previews.observe(img);
  else loadPreview(img);
  const choice = document.createElement('label');
  choice.innerHTML = `<input type="checkbox" name="system" value="${item.id}"><span>${item.title}</span>`;
  find('#choices').append(choice);
}

document.querySelectorAll('[data-filter]').forEach(btn => {
  btn.onclick = () => {
    const {filter} = btn.dataset;
    document.querySelectorAll('[data-filter]').forEach(other => other.setAttribute('aria-pressed',String(btn === other)));
    document.querySelectorAll('.project').forEach(card => {
      card.hidden = filter !== 'all' && filter !== card.dataset.group;
    });
  };
});
const planner = find('#planner');
document.querySelectorAll('.brief').forEach(button => {
  button.onclick = () => {
    find('#message').textContent = '';
    planner.showModal();
  };
});
find('.close').onclick = () => planner.close();
find('#plan').onsubmit = event => {
  event.preventDefault();
  const selected = new FormData(event.currentTarget).getAll('system');
  const msg = find('#message');
  if (!selected.length) {
    msg.textContent = select('請先選一項工作流程。','Select a workflow to include.');
    find('#choices input').focus();
    return;
  }
  const rows = ['GlossQuote Studio  /  ' + select('開發需求清單', 'Project brief'), ''];
  for (const item of catalog.filter(item => selected.includes(item.id))) {
    rows.push(item.title + ' — ' + item.name, item.features, '');
  }
  const notes = find('#notes').value.trim();
  if (notes) rows.push(select('現況與需求','Current challenges'),notes);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff',rows.join('\r\n')],{type:'text/plain;charset=utf-8'}));
  link.download = select('GlossQuote-開發需求.txt','GlossQuote-brief.txt');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),10000);
  msg.textContent = select('已產生清單，可以繼續調整再下載。','Brief prepared. You can revise and download it again.');
};
