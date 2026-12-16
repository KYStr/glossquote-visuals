const url = new URL(location.href);
const en = url.searchParams.get('lang') === 'en';
const t = (zh, english) => en ? english : zh;
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const roles = {owner:t('負責人','Owner'), staff:t('同事','Staff'), guest:t('受邀顧客','Guest')};
const visual = document.documentElement.dataset.site === 'visuals';
const brands = new Set(['morrow','pogo','sill','keyform','pelagic','groove','halo','foldwood','aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom']);
const systems = {
  forma: [t('見間','Forma'),t('家具選物','Furniture'),t('逛一圈展間，把喜歡的家具放進家裡。','Browse the showroom and try the furniture in your room.'),t('試擺家具、留下選品並預約看樣。','Place furniture, save finishes and arrange a viewing.')],
  patch: [t('合拍','Patch'),t('電子樂器','Instruments'),t('配好模組，敲一段自己的節奏。','Build a synth and play your first beat.'),t('試奏並選配合成器，由工作室組裝。','Play a rhythm and send a custom build to the studio.')],
  ridge: [t('山線','Ridge'),t('山岳嚮導','Mountain guides'),t('沿等高線找路，挑一趟山旅。','Follow the contours and book a guided hike.'),t('選擇路線與場次，和嚮導確認行程。','Choose a trail and arrange a departure with a guide.')],
  sillage: [t('留香','Sillage'),t('香水','Fragrance'),t('看琥珀色香液注入瓶中，選一組試香。','Watch the bottle fill and select a scent to try.'),t('挑選香氣並交給調香室備貨。','Choose fragrances for the atelier to prepare.')],
  stillroom: [t('銀幕','Stillroom'),t('城市影展','Film festival'),t('從末班車到天亮，排一晚的片單。','From the last train to dawn, plan a night of film.'),t('從片庫選場次，預訂座位並報到。','Book a screening and check in at the festival.')],
  bonbon: [t('糖格','Bonbon'),t('巧克力','Chocolates'),t('挑一顆夾心，裝滿整盒心意。','Fill a gift box with handpicked chocolates.'),t('搭配夾心巧克力禮盒，收集會員印記。','Build a chocolate assortment and collect stamps.')],
  turbine: [t('風序','Turbine'),t('離岸風電','Wind power'),t('調整風場規模，看看發電量怎麼變。','Size a wind farm and explore its output.'),t('更新案例、估算風場發電量與安排洽談。','Publish a project, estimate output and arrange a consultation.')],
  halo: [t('聲沫','Halo'),t('音標設計','Sonic identity'),t('選一段聲音，交給工作室。','Pick a sound and brief the studio.'),t('試聽與選擇使用情境，再由工作室接案和交件。','Audition a sound, choose a use and send the commission to the studio.')],
  foldwood: [t('山摺','Foldwood'),t('親子紙劇場','Paper theatre'),t('選場次，一起做紙劇場。','Reserve a seat in the paper theatre.'),t('家庭選場購票，工作人員核對入場。','Book a family visit and check in with the theatre staff.')],
  aperture: [t('稜光','Aperture'),t('鏡頭訂製','Camera optics'),t('選一顆合手的鏡頭。','Choose the right lens.'),t('配好卡口與飾面，交給門市備貨。','Choose a mount and finish, then prepare the lens for pickup.')],
  loaf: [t('麥日','Loaf'),t('烘焙預購','Bakery production'),t('從預購數量算出明天要烤幾盤。','Turn preorders into a baking plan.'),t('顧客預購，烘焙坊備料出爐，再由門市核對取貨。','Take preorders, plan the bake and confirm pickup at the counter.')],
  stay: [t('汀舍','Stay'),t('旅宿房務','Housekeeping'),t('退房後，哪一間可以再入住？','Which rooms are ready for guests?'),t('櫃檯安排入住退房，房務完成清掃，驗房後再開放。','Coordinate checkouts, cleaning and inspection before the next arrival.')],
  keyform: [t('鍵序','Keyform'),t('鍵盤訂製','Keyboards'),t('選好手感，再組一把。','From switches to a finished build.'),t('顧客配置鍵盤，工作室接單、組裝和交件。','Customize a keyboard and finish assembly at the workshop.')],
  pelagic: [t('洄洋','Pelagic'),t('海洋館夜場','Night aquarium'),t('選好場次，憑票入館。','From reservation to admission.'),t('訪客選時段與票種，館員用另一台裝置核對入場。','Book a time slot and check tickets at the door on a second device.')],
  groove: [t('刻室','Groove'),t('黑膠唱片','Vinyl records'),t('從試聽，到留一張唱片。','From listening to pickup.'),t('選好唱片留下取件單，讓店員備貨交付。','Reserve records for pickup and hand them over at the shop.')],
  morrow: [t('暮枝','Morrow'), t('花禮訂製','Floristry'), t('選一束花，寫一張卡。','From a note to a bouquet.'), t('顧客留下花卡和取件日，花房接單、製作，再交給取件人。','Choose a bouquet and write a card. Prepare the order at the flower shop and mark it collected.')],
  pogo: [t('汽島','Pogo'), t('飲品混箱','Mixed cases'), t('口味自己配，倉庫照單裝箱。','From mix to dispatch.'), t('顧客選口味配一箱，店員在另一台裝置揀貨出貨。','Mix a case of soda and pick and ship it on a second device.')],
  sill: [t('隅所','Sill'), t('空間設計','Interior design'), t('從喜歡的空間，談到預算。','From a space to a plan.'), t('客戶試算、預約初談，設計師確認時段與規劃需求。','Estimate a project and book a consultation. Confirm it as the designer.')],
  ember: [t('炭町','Sumimachi'), t('餐飲點餐','Table ordering'), t('客人一送單，廚房就接手。','From table to kitchen.'), t('一台手機點餐，另一台看廚房出單。','Place an order on one device and see it in the kitchen on another.')],
  stockroom: [t('合庫','Stockroom'), t('進銷存 ERP','Inventory'), t('採購一收貨，倉庫就出貨。','From restock to dispatch.'), t('核對採購與出貨，兩邊看同一份庫存。','Receive a purchase and watch the same stock update in the warehouse.')],
  bloom: [t('留白髮所','Bloom'), t('美髮預約','Salon appointments'), t('預約一送出，櫃檯就排好。','From booking to chair.'), t('客人在手機選時間，櫃檯開班表確認預約。','Book a cut on a phone and check the appointment at the front desk.')],
  relay: [t('巡修','Relay'), t('維修派工','Service dispatch'), t('出門接案，回報就到店。','From dispatch to sign-off.'), t('技師在現場填工料，主管在店裡核帳。','Record parts on site and review the work order back at the office.')],
  kiln: [t('土日陶所','Kiln'), t('課程報名','Class bookings'), t('學員一報名，老師就看見。','From booking to roll call.'), t('一台手機報名，另一台在名冊裡確認席次。','Reserve a seat by phone and check the teacher’s roster on a second device.')],
  proof: [t('映樣','Proof'), t('設計報價','Estimates'), t('傳出報價，接回修改。','From quote to approval.'), t('設計師送出報價，客戶在另一台裝置回覆。','Send a quote as the designer and review it as the client on a second device.')]
};
const home = visual ? (en ? '/en/' : '/zh-hant/') : (en ? '/?lang=en' : '/');
const requested = url.searchParams.get('system');
let selected = Object.hasOwn(systems,requested) && (!visual || brands.has(requested)) ? requested : '';
let current = null;
let busy = false;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gq-account') : null;
const otherLanguage = () => {
  const other = new URL(location.href);
  if (en) other.searchParams.delete('lang');
  else other.searchParams.set('lang','en');
  $('#language').href = other;
};
if (en) {
  document.documentElement.lang = 'en';
  document.title = 'Team trial | GlossQuote Studio';
  document.querySelectorAll('[data-en]').forEach(node => { node.textContent = node.dataset.en; });
  $('.brand').href = home;
  $('#systems').href = home + '#systems';
  $('#language').textContent = '繁中';
  $('#language').lang = 'zh-Hant';
}
if (visual) {
  document.title = t('團隊試用｜GlossQuote Visuals','Team trial | GlossQuote Visuals');
  $('.brand').href = home;
  $('#systems').href = home + '#works';
  $('#systems').textContent = t('作品一覽','All work');
}
otherLanguage();
$('nav').setAttribute('aria-label',t('作品集','Portfolio'));
$('.switch').setAttribute('aria-label',t('選擇登入或建立團隊','Account options'));

const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const local = ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const loginLink = new URL('/team/' + (en ? '?lang=en' : '') + '#login',url.origin).href;
let feedbackTimer;
function notice(message = '', error = false) {
  const feedback = $('#feedback');
  feedback.className = error ? 'error' : '';
  feedback.replaceChildren(message);
  clearTimeout(feedbackTimer);
  if (message) feedbackTimer = setTimeout(() => feedback.replaceChildren(),error ? 8500 : 5000);
}

async function request(op, body) {
  const options = {cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(15000)};
  if (body) Object.assign(options,{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let response, data;
  try {
    response = await fetch('/api/team/' + op, options);
    data = await response.json();
  } catch {
    throw new Error(t('連線中斷，請檢查網路後再試。','Connection interrupted. Check your network and try again.'));
  }
  if (!response.ok) {
    const parts = (data.error || '').split(/ \| | \/ /);
    const error = new Error(parts[en ? 1 : 0] || parts[0] || t('操作失敗，請稍後再試。','Could not complete this action. Please try again.'));
    error.status = response.status;
    throw error;
  }
  return data;
}
function clearDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (/^(ember[.:]|proof:|gq-actor)/.test(key)) sessionStorage.removeItem(key);
    }
  } catch { /* Browser storage may be unavailable. */ }
}
function reloadAccount() {
  clearDrafts();
  location.reload();
}
if (channel) channel.onmessage = reloadAccount;
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
window.addEventListener('pagehide', () => {
  document.querySelectorAll('input[data-secret]').forEach(input => { input.value = ''; });
  $('#workspace').hidden = true;
});

function preview(area, slug) {
  const node = $(area);
  node.className = slug || 'general';
  $(area + ' img').src = slug ? '/shots/' + slug + (en ? '-en' : '') + '.webp' : (visual ? '/shots/pelagic.webp' : '/workbench.webp');
}
function displaySystem(slug) {
  selected = slug;
  const product = systems[slug];
  preview('#poster', slug);
  $('#headline').textContent = product ? product[2] : t('兩台裝置，一起試用。','Try it together.');
  $('#story').textContent = product ? product[3] : t('從前台到後台，用不同帳號一起完成一筆工作。','Try both sides of a job with separate accounts and shared records.');
}
function setMode(mode) {
  const next = new URL(location.href);
  next.hash = mode;
  if (selected) next.searchParams.set('system', selected);
  history.replaceState(null,'',next);
  otherLanguage();
}

// Form templates contain only fixed, translated strings. Account data is inserted as text.
function field(name, label, hint, attributes) {
  const desc = hint ? '<span class="helper" id="hint-' + name + '">' + hint + '</span>' : '';
  const secret = name === 'password' || name === 'current';
  const show = secret ? '<button type="button" class="reveal" aria-pressed="false">' + t('顯示','Show') + '</button>' : '';
  return '<div class="field"><label for="field-' + name + '">' + label + '</label>' +
    '<div class="input"><input id="field-' + name + '" name="' + name + '" required ' + attributes +
    (hint ? ' aria-describedby="hint-' + name + '"' : '') + '>' + show + '</div>' + desc + '</div>';
}
const username = (newAccount) => field('username',t('帳號','Username'),newAccount ?
  t('3–32 字元，可用英文字母、數字、點、底線與連字號。','3–32 letters, numbers, dots, underscores or hyphens.') : '',
  'type="text" minlength="3" maxlength="32" pattern="[A-Za-z0-9._\\-]{3,32}" spellcheck="false" autocapitalize="none" autocomplete="off"');
const password = (title,options = {}) => field(options.current ? 'current' : 'password', title, options.fresh ?
  t('12–96 字元。請為試用帳號設定專用密碼。','Use 12–96 characters and a unique password for this trial.') : '',
  'data-secret type="password" minlength="12" maxlength="96" autocomplete="off"');
function wireForm(node) {
  node.querySelectorAll('.reveal').forEach(button => {
    const input = button.previousElementSibling;
    const toggle = show => {
      input.type = show ? 'text' : 'password';
      button.textContent = show ? t('隱藏','Hide') : t('顯示','Show');
      button.setAttribute('aria-pressed',String(show));
      button.setAttribute('aria-label',button.textContent + ' ' + input.labels[0].textContent);
    };
    toggle(false);
    button.onclick = () => toggle(input.type === 'password');
  });
  node.onsubmit = event => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(node));
    if (body.username) body.username = body.username.trim().toLowerCase();
    if (body.name) body.name = body.name.trim();
    submit(node.getAttribute('id'),body,node.querySelector('[type=submit]'),node.querySelector('[role=alert]'));
  };
}
const problem = '<p role="alert" class="error"></p>';
function entry(creating) {
  $('#workspace').hidden = true;
  $('#entry').hidden = false;
  $('#show-login').setAttribute('aria-pressed', String(!creating));
  $('#show-register').setAttribute('aria-pressed', String(creating));
  $('#access-title').textContent = creating ? t('建立試用團隊','Create a trial team') : t('登入團隊','Team sign-in');
  $('#introduction').textContent = creating ?
    t('一個團隊試用一套系統。你是負責人，可再新增 9 位成員。','Choose one system. As the owner, you can add up to nine more people.') :
    t('初次登入的成員，請向負責人取得帳號和初始密碼。','Use your team account. New members can ask the owner for a username and initial password.');
  const action = creating ? t('建立並登入','Create and sign in') : t('登入','Sign in');
  const extra = creating ? '<div class="field"><label for="system">' + t('試用系統','System') +
    '</label><select id="system" name="slug" required></select></div>' +
    field('name',t('團隊名稱','Team name'),'','type="text" maxlength="40" pattern=".*\\S.*" autocomplete="off"') : '';
  $('#access').innerHTML = '<form method="post" autocomplete="off" id="' + (creating ? 'register' : 'login') + '">' +
    extra + username(creating) + password(t('密碼','Password'),{fresh:creating}) + problem +
    '<button type="submit" class="primary"><span>' + action + '</span><span aria-hidden="true">→</span></button></form>';
  if (creating) {
    const select = $('#system');
    for (const [slug,[name,type]] of Object.entries(systems)) {
      if (visual === brands.has(slug) || selected === slug) select.add(new Option(name + ' · ' + type,slug));
    }
    select.value = selected || (visual ? 'pelagic' : 'ember');
    select.onchange = () => { displaySystem(select.value); setMode('register'); };
    displaySystem(select.value);
  } else displaySystem(selected);
  wireForm($('#access form'));
}
function changeMode(creating) {
  if (busy || Boolean($('#register')) === creating) return;
  notice();
  entry(creating);
  setMode(creating ? 'register' : 'login');
}
$('#show-login').onclick = () => changeMode(false);
$('#show-register').onclick = () => changeMode(true);

const auditNames = {
  updateDish:t('更新菜單','Edited menu'), checkout:t('結帳','Checked out'),
  addSupplier:t('新增供應商','Added supplier'), editSupplier:t('更新供應商','Edited supplier'),
  settle:t('完成結算','Settled accounts'), setRate:t('調整抽成','Adjusted commission'),
  reconcile:t('月結對帳','Reconciled month'), createSession:t('開立新場次','Added class'),
  collect:t('登記收費','Recorded fee'), refund:t('登記退費','Recorded refund'),
  updateClient:t('修改客戶資料','Updated client'), issue:t('分期請款','Issued invoice'),
  recordPayment:t('登記收款','Recorded payment'), remind:t('登記提醒','Logged reminder'),
  register:t('建立團隊','Created team'), login:t('登入','Signed in'), logout:t('登出','Signed out'),
  password:t('變更密碼','Changed password'), __reset:t('重設試用資料','Reset trial data'),
  placeOrder:t('送出餐單','Placed order'), acceptOrder:t('廚房接單','Accepted order'), serveOrder:t('出餐','Served order'),
  setSoldOut:t('更改供餐狀態','Updated dish availability'), sale:t('建立銷貨單','Created sales order'),
  purchase:t('開立採購單','Placed purchase order'), ship:t('出貨','Dispatched order'), receive:t('入庫','Received stock'),
  book:t('新增預約','Booked appointment'), block:t('封鎖時段','Blocked time'), unblock:t('開放時段','Opened time'),
  reschedule:t('預約改期','Rescheduled appointment'), cancel:t('取消預訂','Cancelled booking'),
  create:t('建立工單','Created work order'), assign:t('指派技師','Assigned technician'), accept:t('接案','Accepted job'),
  arrive:t('到場','Arrived'), finish:t('回報完工','Reported completion'), close:t('結案','Closed job'),
  'app:register':t('報名課程','Booked class'), waitlist:t('加入候補','Joined waitlist'), checkIn:t('簽到','Checked in'),
  save:t('儲存報價','Saved estimate'), send:t('送出報價','Sent estimate'), revise:t('建立修訂版','Created revision'),
  request:t('要求修改','Requested changes'), approve:t('確認報價','Approved estimate')
};
const studioActions = {
  forma: {
    save:t('儲存選品','Saved selection'), book:t('預約看樣','Booked a visit'), revise:t('修改選品或預約','Updated selection or visit'),
    cancel:t('取消清單','Cancelled selection'), confirm:t('確認看樣','Confirmed visit'), complete:t('完成看樣','Completed visit')
  },
  ridge: {
    reserve:t('預訂山旅','Reserved hike'), change:t('更改行程','Changed trip'), cancel:t('取消行程','Cancelled trip'),
    accept:t('嚮導確認','Guide confirmed'), checkin:t('登山報到','Checked in for hike')
  },
  patch: {
    place:t('訂製合成器','Ordered synth'), revise:t('修改模組','Changed modules'), cancel:t('取消訂製','Cancelled build'),
    assemble:t('開始組裝','Started assembly'), complete:t('完成組裝','Completed build')
  },
  sillage: {
    place:t('訂購香水','Ordered fragrance'), revise:t('修改香水訂單','Revised fragrance order'), cancel:t('取消訂單','Cancelled order'),
    blend:t('調製香水','Blended fragrance'), pack:t('包裝香水','Packed order'), ship:t('寄出香水','Dispatched fragrance')
  },
  bonbon: {
    place:t('訂製禮盒','Ordered gift box'), revise:t('修改禮盒','Changed assortment'), cancel:t('取消禮盒','Cancelled order'),
    complete:t('完成禮盒','Prepared gift box'), collect:t('領取禮盒','Collected order'), redeem:t('兌換獎勵','Redeemed reward')
  },
  turbine: {
    request:t('預約洽談','Requested consultation'), revise:t('更新洽談需求','Updated consultation'), cancel:t('取消洽談','Cancelled consultation'),
    schedule:t('安排洽談','Scheduled consultation'), complete:t('完成洽談','Completed consultation'), createCase:t('新增案例','Created case'),
    saveCase:t('編輯案例','Edited case'), publishCase:t('發布案例','Published case'), withdrawCase:t('下架案例','Withdrew case')
  },
  stillroom: {
    save:t('儲存片單','Saved watchlist'), place:t('預訂影展票','Booked screening'), revise:t('修改影展票','Revised booking'),
    cancel:t('退票','Cancelled booking'), verify:t('核對票券','Verified ticket'), admit:t('驗票入場','Admitted guest')
  },
  halo: {
    place:t('委託音標','Requested sound'), revise:t('修改聲音企劃','Revised sound brief'), cancel:t('取消委託','Cancelled project'),
    accept:t('接案製作','Accepted project'), deliver:t('交付音檔','Delivered audio')
  },
  foldwood: {
    book:t('預訂劇場','Booked show'), revise:t('修改劇場訂單','Changed booking'),
    cancel:t('取消劇場訂單','Cancelled booking'), checkIn:t('劇場報到','Checked in')
  },
  aperture: {
    place:t('試訂鏡頭','Ordered lens'), revise:t('修改試訂','Revised lens configuration'), cancel:t('取消試訂','Cancelled order'),
    prepare:t('開始備貨','Started preparation'), ready:t('鏡頭已備妥','Ready for collection'), collect:t('確認取件','Collected lens')
  },
  loaf: {
    placeOrder:t('預購麵包','Preordered bread'), reviseOrder:t('修改預購','Edited preorder'), cancelOrder:t('取消預購','Cancelled preorder'),
    startBatch:t('開始製作','Started bake'), finishBatch:t('完成出爐','Finished bake'),
    readyShop:t('分店備妥','Prepared pickup'), collectOrder:t('核對取貨','Collected bread')
  },
  stay: {
    book:t('新增訂房','Booked room'), amend:t('修改訂房','Revised booking'), cancel:t('取消訂房','Cancelled booking'),
    checkIn:t('辦理入住','Checked in'), checkOut:t('辦理退房','Checked out'), startClean:t('開始清掃','Started cleaning'),
    finishClean:t('送交驗房','Requested inspection'), returnClean:t('退回補清','Returned for cleaning'),
    approve:t('驗房通過','Passed inspection'), lock:t('維修鎖房','Blocked for maintenance'), unlock:t('解除鎖房','Released room')
  },
  keyform: {
    place:t('訂製鍵盤','Ordered keyboard'), revise:t('修改配置','Revised build'), cancel:t('取消訂製','Cancelled build'),
    accept:t('工作室接單','Accepted build'), assemble:t('完成組裝','Assembled keyboard'), deliver:t('交付鍵盤','Delivered keyboard')
  },
  pelagic: {
    book:t('預訂夜場','Reserved admission'), revise:t('變更票券','Revised tickets'), cancel:t('取消預訂','Cancelled admission'),
    checkIn:t('核銷入場','Checked in')
  },
  groove: {
    place:t('預留唱片','Reserved record'), revise:t('修改留片單','Revised hold'), cancel:t('取消留片','Cancelled hold'),
    prepare:t('備妥唱片','Prepared record'), collect:t('唱片已取','Collected record')
  },
  morrow: {
    place:t('訂製花束','Ordered bouquet'), amend:t('修改花禮','Edited bouquet'), cancel:t('取消花禮','Cancelled bouquet'),
    accept:t('花房接單','Accepted bouquet'), arrange:t('開始製作','Began arranging'), ready:t('花束待取','Ready for pickup'),
    collect:t('花束已領','Collected bouquet')
  },
  pogo: {
    place:t('送出混箱單','Ordered case'), revise:t('修改混箱單','Edited case'), cancel:t('取消混箱單','Cancelled case'),
    pick:t('開始揀貨','Picked case'), ship:t('整箱出貨','Dispatched case')
  },
  sill: {
    book:t('預約初談','Booked consultation'), revise:t('調整初談','Edited consultation'), cancel:t('取消初談','Cancelled consultation'),
    confirm:t('確認初談','Confirmed consultation'), complete:t('完成初談','Completed consultation')
  }
};
function actionName(key) {
  const names = studioActions[current?.team?.slug];
  if (names && key.startsWith('app:') && Object.hasOwn(names,key.slice(4))) return names[key.slice(4)];
  if (key.startsWith('add:')) return t('新增成員 ','Added member ') + key.slice(4);
  if (key.startsWith('remove:')) return t('移除成員 ','Removed member ') + key.slice(7);
  if (Object.hasOwn(auditNames,key)) return auditNames[key];
  const action = key.replace(/^app:/,'');
  return Object.hasOwn(auditNames,action) ? auditNames[action] : action;
}
const taipei = new Intl.DateTimeFormat(en ? 'en-GB' : 'zh-TW',{
  timeZone:'Asia/Taipei', month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
function audit(rows,expanded = false) {
  const list = $('#audit');
  list.replaceChildren();
  for (const {username,action,at} of rows.slice(0,expanded ? rows.length : 6)) {
    const row = el('li');
    const detail = el('div');
    detail.append(el('strong',username),el('span',actionName(action)));
    const time = el('time',taipei.format(new Date(at)));
    time.dateTime = at;
    row.append(detail,time);
    list.append(row);
  }
  if (!rows.length) list.append(el('li',t('尚無操作紀錄。','No activity yet.')));
  const more = $('#more');
  more.hidden = rows.length <= 6;
  more.textContent = expanded ? t('收合紀錄','Show less') : t('查看全部紀錄','View all activity') + ' (' + rows.length + ')';
  more.onclick = () => {
    audit(rows,!expanded);
    if (expanded) $('#log-title').scrollIntoView({block:'nearest'});
  };
}
function canAddGuest() {
  const {team,members} = current;
  return !['stockroom','relay','stay'].includes(team.slug) &&
    !(team.slug === 'proof' && members.some(member => member.role === 'guest'));
}
function memberList({user,members}) {
  const list = $('#members');
  list.replaceChildren();
  $('#count').textContent = members.length + ' / 10';
  $('#invite').disabled = members.length >= 10;
  $('#permissions').textContent = members.length >= 10 ? t('已滿 10 人，移除成員後才能再新增。','The team is full. Remove a member to add someone new.') :
    canAddGuest() ? t('同事能處理日常作業。受邀顧客只能使用顧客端。','Staff handle daily work. Guests only see the customer side.') :
    current.team.slug === 'proof' ? t('這份報價已有一位客戶對口，還可新增同事。','This quote already has one client contact. You can still add staff.') :
    t('這套系統僅供內部使用，可新增同事。','This internal system accepts staff accounts only.');
  for (const member of members) {
    const row = el('li');
    const avatar = el('span', member.username[0].toUpperCase(), 'avatar ' + member.role);
    avatar.setAttribute('aria-hidden','true');
    const info = el('div');
    const you = member.id === user.id;
    info.append(el('strong',member.username),el('span',roles[member.role] + (you ? t(' · 我',' · You') : '')));
    row.append(avatar,info);
    if (!you && member.role !== 'owner') {
      const remove = el('button',t('移除','Remove'));
      remove.type = 'button';
      remove.setAttribute('aria-label',remove.textContent + ' ' + member.username);
      remove.onclick = () => openDialog('remove',member);
      row.append(remove);
    }
    list.append(row);
  }
}
function workspace(data) {
  const {team,user} = data;
  const owner = user.role === 'owner';
  const [name,category] = systems[team.slug];
  $('#entry').hidden = true;
  $('#access').replaceChildren();
  $('#workspace').hidden = false;
  $('#username').textContent = user.username;
  $('#role').textContent = roles[user.role];
  $('#category').textContent = name + '  /  ' + category;
  $('#team-name').textContent = team.name;
  preview('#banner',team.slug);
  $('#launch').href = visual ? home + 'works/' + team.slug + '/' : '/' + team.slug + home;
  $('#launch span').textContent = t('進入','Open ') + name;
  $('#guide-title').textContent = owner ? t('在另一台裝置加入團隊','Bring in a second device') : t('換一台裝置接著做','Continue on another device');
  $('#guide').textContent = owner ?
    t('先新增成員，再請對方用自己的帳號登入下方網址。成員會看到同一個團隊的資料，依角色分工。','Add a member, then have them sign in below on another device with their own account. Each role works on the same team data.') :
    t('用自己的帳號登入下方網址。共用裝置使用完畢後，記得登出。','Use your account at this address. Sign out when you finish on a shared device.');
  if (local) {
    $('#guide-title').textContent = t('在本機試用多個帳號','Try multiple accounts locally');
    $('#guide').textContent = owner ?
      t('新增成員後，請在這台電腦的無痕視窗開啟下方網址，用新帳號登入。','Add a member, then open this address in a private window on this computer and sign in with the new account.') :
      t('本機網址僅能在這台電腦使用。共用裝置使用完畢後，記得登出。','This local address works only on this computer. Sign out after using a shared device.');
  }
  $('#device-link').href = loginLink;
  $('#device-link').textContent = loginLink;
  $('#admin').hidden = !owner;
  if (owner) {
    memberList(data);
    audit(data.audit);
  }
}
function openDialog(op,member) {
  if (busy) return;
  notice();
  let fields, title, button, description;
  if (op === 'add') {
    title = t('新增成員','Add member');
    button = t('建立成員帳號','Create member');
    description = t('另行告知本人帳號與初始密碼，請成員登入後立即改密碼。','Give the new member their credentials privately and ask them to change the password after signing in.');
    const handoff = current.team.slug === 'proof' && canAddGuest() ?
      '<label class="handover" hidden><input type="checkbox" disabled><span>' +
      t('我了解此帳號將承接本案所有已送出報價、客戶回覆、合約與待簽核權限。不同客戶請另建團隊。',
        'I understand this account will inherit all sent estimates, client replies, agreements and pending approvals for this project. Use a separate team for a different client.') +
      '</span></label>' : '';
    fields = '<div class="field"><label for="permission">' + t('成員角色','Role') + '</label><select name="role" id="permission">' +
      '<option value="staff">' + t('同事 · 日常作業','Staff · Daily operations') + '</option>' +
      (canAddGuest() ? '<option value="guest">' + t('受邀顧客 · 顧客端','Guest · Customer access') + '</option>' : '') +
      '</select></div>' + handoff + username(true) + password(t('初始密碼','Initial password'),{fresh:true});
  } else if (op === 'password') {
    title = button = t('修改密碼','Change password');
    description = t('變更後，此帳號在其他裝置上的登入會失效。','Changing your password will sign this account out on other devices.');
    fields = password(t('目前密碼','Current password'),{current:true}) + password(t('新密碼','New password'),{fresh:true});
  } else {
    title = t('要移除這位成員嗎？','Remove this member?');
    button = t('確認移除','Remove member');
    description = member.username + t(' 將立即登出所有裝置，無法再存取團隊資料。',' will be signed out on all devices and lose access to team data.');
    fields = '<input type="hidden" name="id">';
  }
  dialog.innerHTML = '<form method="post" autocomplete="off" id="' + op + '"><h2 id="dialog-title">' + title +
    '</h2><p class="description"></p>' + fields + problem + '<div class="controls"><button type="button" class="cancel">' +
    t('取消','Cancel') + '</button><button class="primary" type="submit">' + button + '</button></div></form>';
  $('.description').textContent = description;
  if (member) $('input[name=id]').value = member.id;
  $('.cancel').onclick = () => { if (!busy) dialog.close(); };
  if ($('.handover')) {
    const consent = $('.handover input');
    $('#permission').onchange = event => {
      const needed = event.target.value === 'guest';
      $('.handover').hidden = !needed;
      consent.disabled = !needed;
      consent.required = needed;
      consent.checked = false;
    };
  }
  wireForm($('dialog form'));
  dialog.showModal();
}
dialog.oncancel = event => { if (busy) event.preventDefault(); };
dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
$('#invite').onclick = () => openDialog('add');
$('#change').onclick = () => openDialog('password');
$('#logout').onclick = event => submit('logout',{},event.currentTarget);
$('#refresh').onclick = event => submit('me',undefined,event.currentTarget);

function render(data) {
  current = data;
  $('#pending').hidden = true;
  if (data.user) workspace(data);
  else entry(location.hash === '#register' || (location.hash !== '#login' && !!selected));
}
async function submit(op,body,button,alert) {
  if (busy) return;
  busy = true;
  notice();
  if (alert) alert.textContent = '';
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy','true');
  }
  try {
    const data = await request(op,body);
    if (dialog.open) dialog.close();
    if (['register','login','logout','password'].includes(op)) {
      if (op !== 'password') clearDrafts();
      channel?.postMessage('changed');
      if (op === 'logout') {
        history.replaceState(null,'',loginLink);
        location.reload();
        return;
      }
    }
    if (op === 'me' && current?.user && current.user.id !== data.user?.id) { reloadAccount(); return; }
    render(data);
    if (op === 'register' || op === 'login') {
      window.scrollTo({top:0,behavior:'instant'});
      $('#launch').focus({preventScroll:true});
    }
    if (op === 'add' || op === 'remove' || op === 'password') {
      if (op === 'remove') $('#invite').focus();
      notice(op === 'add' ? t('已建立成員帳號。請將登入資料私下交給對方。','Member added. Share sign-in details privately.') :
        op === 'remove' ? t('已移除成員。','Member removed.') : t('已更新密碼。','Password changed.'));
    }
  } catch (error) {
    if (error.status === 401 && current?.user && op !== 'password') { reloadAccount(); return; }
    if (alert) alert.textContent = error.message;
    else if (!current) {
      $('#pending').textContent = error.message;
      const retry = el('button',t('重新連線','Retry'),'primary');
      retry.onclick = () => submit('me',undefined,retry);
      $('#pending').append(retry);
    } else notice(error.message,true);
  } finally {
    busy = false;
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }
}
// Recheck access when a shared device returns to the page or a member is removed.
let checking = false;
async function checkSession() {
  if (checking || busy || document.hidden || !current?.user) return;
  const previous = current;
  checking = true;
  try {
    const data = await request('me');
    if (current !== previous || busy) return;
    if (previous.user.id !== data.user?.id) {
      history.replaceState(null,'',loginLink);
      reloadAccount();
    } else if (!dialog.open && data.user.role === 'owner' && JSON.stringify(data) !== JSON.stringify(previous)) {
      current = data;
      if (JSON.stringify(previous.members) !== JSON.stringify(data.members)) memberList(data);
      audit(data.audit, $('#audit').children.length > 6);
    }
  } catch { /* Keep any unsent draft. The next refresh will retry. */ }
  finally { checking = false; }
}
window.addEventListener('focus',checkSession);
document.addEventListener('visibilitychange',checkSession);
setInterval(checkSession,12000);
submit('me');
