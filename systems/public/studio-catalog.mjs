const projects = [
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
];

export function catalogFor(english) {
  const select = (zh, en) => english ? en : zh;
  return projects.map(([id, group, zh, en, title, titleEn, task, taskEn, features, featuresEn]) => ({
    id, group, name: select(zh,en), title: select(title,titleEn),
    task: select(task,taskEn), features: select(features,featuresEn),
    terms: [zh,en,title,titleEn,task,taskEn,features,featuresEn,id].join(" ").normalize("NFKC").toLowerCase()
  }));
}

// Only literal strings from the public demo catalog are rendered here.
export function cardMarkup(item, english) {
  return `<article class="entry">
  <a class="project ${item.id}" href="/${item.id}/${english ? '?lang=en' : ''}" data-group="${item.group}">
    <div class="shot"><img src="/shots/${item.id}${english ? '-en' : ''}.webp" width="1200" height="800" alt="" loading="lazy"></div>
    <div class="caption"><span>${item.name}</span><h3>${item.title}</h3><i aria-hidden="true">↗</i></div>
    <p>${item.task}</p><div class="match" hidden></div>
  </a>
</article>`;
}
