const english = new URLSearchParams(location.search).get('lang') === 'en';
const select = (zh, en) => english ? en : zh;
const catalog = [
  ['loaf','sales','麥日','Loaf','烘焙預購與備料','Bakery preorders',
    '把明天的預購單換算成烤盤數和原料重量，再分到各門市。','Turn tomorrow’s orders into trays and ingredient weights, then split the bake between stores.',
    '麵包預購、取貨門市、訂單修改、配方換算、麵糰與備料、出爐分貨及取貨單','Bread orders, recipes, ingredient weights, baking trays, store allocations and pickup slips'],
  ['stay','ops','汀舍','Stay','旅宿房務與交接','Hotel housekeeping',
    '辦理退房，通知清掃，驗房後再開放入住。','Check out a guest, arrange cleaning and inspect the room before the next arrival.',
    '飯店旅館、空房查詢、訂房改期、櫃檯入住與退房、清潔、驗房、維修鎖房、房況與交接','Hotel bookings, availability, front desk, check-in and checkout, cleaning, room inspection and maintenance'],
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
    '單價折扣、有效期限、客戶回覆、改版紀錄、定稿輸出、客戶資料、合約與分期請款', 'Line items, discounts, expiry, feedback, revisions, export, customer records, contracts and billing']
].map(([id, group, zh, en, title, titleEn, task, taskEn, features, featuresEn]) => ({
  id, group, name: select(zh,en), title: select(title,titleEn),
  task: select(task,taskEn), features: select(features,featuresEn),
  terms: [zh,en,title,titleEn,task,taskEn,features,featuresEn,id].join(" ").normalize("NFKC").toLowerCase()
}));

const find = selector => document.querySelector(selector);
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'GlossQuote Studio | Business systems';
  document.querySelectorAll('[data-en]').forEach(el => {
    const [top, bottom] = el.dataset.en.split('|');
    el.textContent = top;
    if (bottom) el.append(document.createElement('br'),bottom);
  });
  document.querySelectorAll('[data-aria]').forEach(el => el.setAttribute('aria-label',el.dataset.aria));
  find('.brand').href = '/?lang=en';
  find('#account').href = '/team/?lang=en';
  for (const link of document.querySelectorAll('[data-visuals]')) link.href = 'https://visuals.glossquote.com/en/';
  find('#search').placeholder = 'Search tasks, e.g. waitlists';
  find('meta[name="description"]').content='Try ordering, baking, bookings, hotel housekeeping, inventory, service dispatch, classes and estimates.';
  find('#language').textContent = '繁中';
  find('#language').lang = 'zh-Hant';
  find('#language').href = '/';
  find('#notes').placeholder = 'For example, our team retypes every order into a packing list.';
}
const tickets = {
  ember: ['A 08',select('炭町　廚房單','SUMIMACHI / KITCHEN'),[select('炭烤雞腿','Charcoal chicken'),'× 2'],[select('白飯','Rice'),'× 1'],select('進入點餐','Order food')],
  bloom: ['14:30',select('留白髮所　預約單','BLOOM / BOOKING'),[select('剪髮造型','Haircut'),'60 min'],[select('設計師','Stylist'),'Mia'],select('進入預約','Book a cut')],
  stockroom: ['P 26',select('合庫　採購單','STOCKROOM / RESTOCK'),[select('咖啡豆','Coffee beans'),'12 kg'],[select('濾紙','Filters'),'× 80'],select('進入進銷存','Restock')]
};
const ordered = Object.keys(tickets);
let active = 0;
let signedIn = '';
function print(slug) {
  active = ordered.indexOf(slug);
  const [id,title,first,second,link] = tickets[slug];
  const paper = find('.paper');
  const blocked = signedIn && slug !== signedIn;
  paper.href = blocked ? find('#account').href : '/' + slug + '/' + (english ? '?lang=en' : '');
  paper.querySelector('.receipt-id').textContent = id;
  paper.querySelector('.order-type').textContent = title;
  paper.querySelectorAll('.order-row').forEach((row,i) => {
    const item = i ? second : first;
    row.firstElementChild.textContent = item[0];
    row.lastElementChild.textContent = item[1];
  });
  find('.order-link').textContent = (blocked ? select('切換帳號','Switch team') : link) + ' ↗';
  for (const button of document.querySelectorAll('[data-print]')) {
    button.setAttribute('aria-pressed', String(button.dataset.print === slug));
  }
  paper.classList.remove('printing');
  void paper.offsetWidth;
  paper.classList.add('printing');
}
for (const button of document.querySelectorAll('[data-print]')) button.onclick = () => print(button.dataset.print);
find('.feed').onclick = () => print(ordered[(active+1) % ordered.length]);
print('ember');
fetch('/api/team/me', {cache:'no-store'}).then(res => res.json()).then(data => {
  if (!data.user) return;
  signedIn = data.team.slug;
  print(ordered.includes(signedIn) ? signedIn : ordered[active]);
  find('#account').textContent = select('我的團隊','My team');
  for (const card of document.querySelectorAll('.project')) {
    if (card.pathname === '/' + data.team.slug + '/') {
      card.querySelector('.caption span').textContent += select(' · 我的團隊',' · My team');
    } else {
      card.href = find('#account').href;
      card.querySelector('p').textContent = select('請先登出目前團隊，再試用這一套系統。','Sign out of your current team to try this system.');
    }
  }
}).catch(() => {});
for (const item of catalog) {
  const card = document.createElement('a');
  card.className = 'project ' + item.id;
  card.href = '/' + item.id + '/' + (english ? '?lang=en' : '');
  card.dataset.group = item.group;
  card.innerHTML = `
    <div class="shot"><img src="/shots/${item.id}${english ? '-en' : ''}.webp" width="1200" height="800" alt="" loading="lazy"></div>
    <div class="caption"><span>${item.name}</span><h3>${item.title}</h3><i aria-hidden="true">↗</i></div>
    <p>${item.task}</p>`;
  const entry = document.createElement('article');
  entry.className = 'entry';
  const pick = document.createElement('button');
  pick.type = 'button';
  pick.dataset.pick = item.id;
  entry.append(card,pick);
  const detail=document.createElement('div');
  detail.className='match';
  card.append(detail);
  find('#cards').append(entry);
  const choice = document.createElement('label');
  choice.innerHTML = `<input type="checkbox" name="system" value="${item.id}"><span>${item.title}</span>`;
  find('#choices').append(choice);
}

const planner = find('#planner');
const inputs = [...find('#choices').querySelectorAll('input')];
const search = find('#search');
let category = 'all';
const cards = [...document.querySelectorAll('.project')];
function filterCards(){
  const words = search.value.normalize('NFKC').trim().toLowerCase().split(/\s+/);
  let shown=0;
  cards.forEach((card,i)=>{
    const item=catalog[i];
    const match=(category==='all'||item.group===category) && words.every(word=>item.terms.includes(word));
    card.parentElement.hidden=!match;
    if(match)shown++;
    const detail=card.querySelector('.match');
    const hints=item.features.split(/、|, /).filter(part=>words.some(word=>word&&part.toLowerCase().includes(word)));
    detail.hidden=!match || !hints.length;
    detail.textContent=detail.hidden?'':hints.slice(0,3).join(' · ');
  });
  for(const btn of document.querySelectorAll('[data-filter]')) btn.setAttribute('aria-pressed',String(btn.dataset.filter===category));
  find('#no-results').hidden=shown>0;
  find('#clear-search').hidden=!search.value;
  find('#matches').textContent=select('找到 '+shown+' 套系統',shown+' matching systems');
}
search.oninput=filterCards;
find('#clear-search').onclick=()=>{search.value='';filterCards();search.focus()};
find('#no-results button').onclick=()=>{category='all';search.value='';filterCards();search.focus()};
for(const btn of document.querySelectorAll('[data-filter]')){
  btn.onclick=()=>{category=btn.dataset.filter;filterCards()};
}
const picks=[...document.querySelectorAll('[data-pick]')];
const msg=find('#message');
const manual=find('#manual-copy');
function invalidateOutput(){
  msg.textContent='';
  manual.hidden=true;
  manual.value='';
}
function syncBrief(){
  const ids=inputs.filter(box=>box.checked).map(box=>box.value);
  for(const [i,pick] of picks.entries()){
    const active=inputs[i].checked;
    const text=active?select('已加入需求','Added to brief'):select('加入需求','Add to brief');
    pick.textContent=text;
    pick.setAttribute('aria-pressed',String(active));
    pick.setAttribute('aria-label',text+' · '+catalog[i].title);
  }
  find('#bar').hidden=!ids.length;
  find('#review-brief b').textContent=ids.length;
  // Store only catalog identifiers for this tab. Never persist free text.
  try {sessionStorage.setItem('studio-choices', JSON.stringify(ids))} catch {}
  invalidateOutput();
}
try{
  const ids=JSON.parse(sessionStorage.getItem('studio-choices'));
  if(Array.isArray(ids)) for(const box of inputs) box.checked=ids.includes(box.value);
} catch {}
picks.forEach((pick,i)=>pick.onclick=()=>{inputs[i].checked=!inputs[i].checked;syncBrief()});
for(const box of inputs)box.onchange=syncBrief;
find('#notes').oninput=invalidateOutput;
window.addEventListener('pageshow',()=>{filterCards();syncBrief()});
filterCards();
syncBrief();
for(const button of document.querySelectorAll('.brief,#review-brief')) {
  button.onclick=()=>{
    invalidateOutput();
    planner.showModal();
    planner.scrollTop=0;
  };
}
find('.close').onclick=()=>planner.close();
function briefText(){
  const selected=inputs.filter(input=>input.checked).map(input=>input.value);
  if(!selected.length){
    msg.textContent=select('請先選一項工作流程。','Select a workflow to include.');
    inputs[0].focus();
    return '';
  }
  const rows=['GlossQuote Studio  /  '+select('開發需求清單','Project brief'),''];
  for(const item of catalog.filter(item=>selected.includes(item.id))){
    rows.push(item.title+' — '+item.name,item.features,'https://demo.glossquote.com/'+item.id+'/'+(english?'?lang=en':''),'');
  }
  const notes=find('#notes').value.trim();
  if(notes)rows.push(select('現況與需求','Current challenges'),notes);
  return rows.join('\r\n');
}
find('#plan').onsubmit=event=>{
  event.preventDefault();
  const content=briefText();
  if(!content)return;
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/plain;charset=utf-8'}));
  link.download=select('GlossQuote-開發需求.txt','GlossQuote-brief.txt');
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  msg.textContent=select('已產生清單，可以繼續調整再下載。','Brief prepared. You can revise and download it again.');
};
find('#copy-brief').onclick=async()=>{
  const content=briefText();
  if(!content)return;
  try{
    await navigator.clipboard.writeText(content);
    msg.textContent=select('已複製需求清單。','Project brief copied.');
  }catch{
    msg.textContent=select('請複製下方選取的清單。','Copy the selected text below.');
    manual.hidden=false;manual.value=content;manual.focus();manual.select();
  }
};
