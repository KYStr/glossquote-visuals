import { connect, lang } from '../client.mjs';
import { icon } from './icons.mjs';
import { breads, ingredients, shops, dates, dayAt, dayOrders, plan, phase, qty, amount, stock, available, maxLine, maxOrder } from './bakery.mjs';

const en = lang === 'en', t = (zh, english) => en ? english : zh;
const name = b => en ? b.en : b.zh;
const shopName = id => t(...shops[id]);
const gram = n => n.toLocaleString('en-US') + ' g';
const money = n => 'NT$' + n.toLocaleString('en-US');
const units = n => en ? (n===1 ? 'pc' : 'pcs') : '個';
const nUnits = n => `${n} ${units(n)}`;
const $ = selector => document.querySelector(selector);
const app = $('#app'), popup = $('#popup'), tabs = $('#tabs'), notice = $('#notice');
const views = { bake:t('烘焙台','Bakehouse'), bag:t('客人預購','Preorder'), shop:t('門市取貨','Pickup') };
const status = { open:t('已預購','Ordered'), baking:t('製作中','Baking'), baked:t('已出爐','Baked'),
  ready:t('可取貨','Ready'), collected:t('已取貨','Collected'), cancelled:t('已取消','Cancelled'), closed:t('未製作結案','Closed · not baked'), expired:t('已逾期','Expired') };
const labels = { demo:t('個人試用','Personal demo'), staff:t('店員','Staff'), owner:t('負責人','Owner'), guest:t('顧客','Guest') };
const shopIds = Object.keys(shops);
let state, actor, view, date, split=false, showPrep=false, shop='daan', sending=false, openItem='', timer;
let cart={}, store='daan', editing=null, requestKey, detailId, dialogAction;
const myOrders = () => state.orders.filter(o=>!o.sample && o.by === actor.id);
const canBuy = () => actor.role !== 'staff';
const canBake = () => actor.role !== 'guest';
const rowFor = id => state.orders.find(o=>o.id===id);
const picked = () => dayOrders(state,date);
const controls = () => [...document.querySelectorAll('[data-act]')];
const getKey = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
const button = (act,label,cls='',attr='') => `<button type="button" class="${cls}" data-act="${act}" ${attr}>${label}</button>`;
const img = b => `<img src="./${b.id}.webp" width="468" height="312" alt="">`;
const badge = (text,done=false) => `<span class="badge${done?' done':''}">${text}</span>`;
const disabled = condition => condition ? 'disabled' : '';
const pressed = condition => `aria-pressed="${condition}"`;
const aria = text => `aria-label="${text}"`;
const tag = (id,txt) => `<span class="inline">${icon(id,18)}${txt}</span>`;
const pic = '<img class="basket" src="./basket.webp" width="864" height="576" alt="">';
const verified = n => `<strong>${n}</strong>`;
const pref = en ? 'en-US' : 'zh-TW';
function format(d,year=false) {
  return new Date(d+'T12:00:00+08:00').toLocaleDateString(pref,{ timeZone:'Asia/Taipei', month:en?'short':'numeric',
    day:'numeric',weekday:'short', ...(year?{year:'numeric'}:{}) });
}
const relative = d => d===dayAt() ? t('今天','Today') : d===dayAt(1) ? t('明天','Tomorrow') : '';
const firstOpen = () => dates().slice(1).find(d=>available(state,d)) || dates().find(d=>available(state,d)) || dayAt(1);
function range() {
  const all = new Set(dates());
  if (canBake() && view !== 'bag') state.orders.forEach(o=>all.add(o.date));
  return [...all].sort();
}
function announce(text) {
  clearTimeout(timer);
  notice.textContent=text;
  timer=setTimeout(()=>notice.replaceChildren(),4200);
}
function navigation() {
  tabs.innerHTML = Object.entries(views).filter(([id]) => id==='bag' ? canBuy() : canBake()).map(([id,title]) =>
    button('view:'+id, icon(id,21)+title, '', pressed(view===id))).join('');
  tabs.setAttribute('aria-label', t('工作區','Workspace'));
  $('#trial').innerHTML = `<span>${labels[actor.role]}</span> ${t('示範預購，不實際扣款或出貨。','Demo orders only. No charges or deliveries.')}`;
  document.title = `${t('麥日 LOAF','LOAF')} · ${views[view]}`;
}
function calendar() {
  const days=range(), index=days.indexOf(date);
  return `<div class="calendar">${button('prev',icon('left',18),'',aria(t('前一天','Previous date'))+' '+disabled(index<=0))}
  ${button('dates',icon('cal',18)+format(date)+icon('down',16),'','aria-haspopup="dialog"')}
  ${button('next',icon('right',18),'',aria(t('後一天','Next date'))+' '+disabled(index>=days.length-1))}</div>`;
}
function datePopup() {
  const choices=range().map(d=>{
    const caption = view==='bag' ? (available(state,d) ? t('可預購','Open') : t('已截止','Closed')) :
      `${dayOrders(state,d).length} ${t('筆預購','orders')}`;
    return button('date:'+d,`<span>${format(d)} ${relative(d)}</span><small>${caption}</small>`,'choice',pressed(d===date));
  }).join('');
  dialog(t('選擇取貨日','Choose a pickup date'),`<div class="dates">${choices}</div>`);
  popup.querySelector('[aria-pressed="true"]')?.focus();
}
function hero(sheet) {
  const batch=state.batches[date], done=batch?.finished;
  const ended = date<dayAt();
  const label = done ? status.baked : batch ? status.baking : (ended?t('已過期','Expired'):t('待製作','Planned'));
  const head = date===dayAt(1) ? t('明日出爐','Tomorrow’s bake') :
    date===dayAt() ? t('今日出爐','Today’s bake') : t('出爐排程','Bake schedule');
  const action = done ? button('view:shop',icon('shop')+t('門市取貨','Go to pickup'),'primary') :
    batch ? button('finish',icon('tick')+t('確認出爐','Finish batch'),'primary') :
    ended && sheet.lines.length ? button('expire',t('未製作結案','Close day'),'primary') :
    button('start',icon('fire',22)+t('開始製作','Start baking'),'primary',disabled(!sheet.lines.length || ended));
  const metric = (v,label) => `<span><b>${v}</b>${label}</span>`;
  return `<section class="hero"><div class="hero-inner">
    <div class="hero-top"><h1>${head}</h1>${badge(label,!!done)}</div>
    ${calendar()}
    <div class="metrics">${metric(sheet.pieces,t('個麵包',sheet.pieces===1?'piece':'pieces'))}${metric(sheet.trays,t('盤',sheet.trays===1?'tray':'trays'))}${metric(sheet.orders.length,t('筆預購',sheet.orders.length===1?'order':'orders'))}</div>
    <div class="actions">${action}${button('export',icon('download')+t('下載備料表','Prep sheet'),'outline',disabled(!sheet.lines.length))}</div>
  </div><div class="art" aria-hidden="true">${pic}<i></i><i></i><i></i></div></section>`;
}
function trays(b) {
  return `<span class="trays" aria-hidden="true">${Array.from({length:b.trays},(_,i)=>
    `<span class="tray t${b.tray}">${Array.from({length:b.tray},(_,k)=>`<i class="${i*b.tray+k<b.count?'filled':''}"></i>`).join('')}</span>`).join('')}</span>`;
}
function breakdown(b) {
  return `<div class="detail"><b>${t('本款用料','Ingredients for this batch')}</b>
   <div class="ingredients">${Object.entries(b.grams).map(([k,v])=>`<span>${t(...ingredients[k])} ${gram(v)}</span>`).join('')}</div>
   <div>${t('每盤數量','Pieces per tray')}　${Array.from({length:b.trays},(_,i)=>Math.min(b.count-i*b.tray,b.tray)).join(' / ')}</div></div>`;
}
function production(sheet) {
  const list=sheet.lines.map(b=>{
    const open=b.id===openItem;
    const capacity=t(`每盤 ${b.tray} 個`,`${b.tray} per tray`);
    const main=`<span class="product">${img(b)}<span><strong>${name(b)}</strong><small>${capacity}</small></span></span>`;
    const quantities=split?shopIds.map(s=>`<span class="count">${b.byShop[s]}</span>`).join(''):
      `<span class="count">${b.count} <small>${units(b.count)}</small></span>
       <span class="part">${trays(b)}<span class="count">${b.trays} <small>${t('盤',b.trays===1?'tray':'trays')}</small></span></span>`;
    return button('bread:'+b.id,main+quantities+icon('down',17),'line columns',`aria-expanded="${open}"`)+(open?breakdown(b):'');
  }).join('');
  const headings = split ? shopIds.map(s=>`<span>${shopName(s)}</span>`).join('') :
    `<span>${t('數量','Pieces')}</span><span>${t('盤數','Trays')}</span>`;
  return `<section class="sheet ${split?'allocation':''}">
    <div class="section-title"><h2>${icon('tray',26)}${t('製作清單','Bake list')}</h2>
    <div class="switch">${button('trays',t('烤盤','Trays'),'',pressed(!split))}${button('split',t('門市分貨','By shop'),'',pressed(split))}</div></div>
    ${list?`<div class="columns heads"><span>${t('麵包品項','Bread')}</span>${headings}</div>${list}`:
      empty(t('這天還沒有有效預購。','No active orders for this date.'))}
    ${list && split ? `<div class="columns sums"><strong>${t('分貨合計','Shop totals')}</strong>${shopIds.map(s=>verified(sheet.lines.reduce((n,b)=>n+b.byShop[s],0))).join('')}</div>`:''}
  </section>`;
}
const checked = new Set();
const prepId = key => [date,state.changes[date],key].join('/');
function prep(sheet) {
  const keys = Object.keys(ingredients).filter(k=>sheet.totals[k]);
  const count = keys.filter(k=>checked.has(prepId(k))).length;
  return `<section class="prep">
    <div class="section-title"><h2>${icon('wheat',25)}${t('備料清單','Ingredients')}</h2>
    <span class="progress" aria-live="polite">${count} / ${keys.length}</span></div>
    ${keys.map(k=>button('weigh:'+k,`<span class="box">${icon('tick',16)}</span><span>${t(...ingredients[k])}</span><strong>${gram(sheet.totals[k])}</strong>`,'ingredient',pressed(checked.has(prepId(k))))).join('')}
    ${!keys.length?empty(t('有訂單後會自動計算用料。','Ingredient totals appear with orders.')):''}
    ${count?button('clearChecks',t('清除勾選','Clear checks'),'text'):''}
  </section>`;
}
function kitchen() {
  const sheet=plan(state,date);
  const due=range().filter(d=>d<dayAt() && !state.batches[d] && dayOrders(state,d).length);
  const alert=due.length?`<div class="late">${tag('clock',t(`有 ${due.length} 天的預購逾期未製作`,`Unbaked orders on ${due.length} past date(s)`))}
    ${button('past:'+due[0],t('核對結案','Review orders'),'text')}</div>`:'';
  return alert+hero(sheet)+`<div class="mobile-switch switch">${button('list',t('製作清單','Bake list'),'',pressed(!showPrep))}${button('prep',t('備料清單','Ingredients'),'',pressed(showPrep))}</div>
    <div class="workspace ${showPrep?'show-prep':''}">${production(sheet)}${prep(sheet)}</div>`;
}
const empty = text => `<p class="empty">${text}</p>`;

function focusAct(act) {
  controls().find(b=>b.dataset.act===act && !b.disabled)?.focus({preventScroll:true});
}
function render() {
  const focus=document.activeElement?.dataset.act;
  navigation();
  app.innerHTML=view==='bake'?kitchen():view==='bag'?catalog():pickup();
  if (focus && !popup.open) {
    focusAct(focus);
    if(!document.activeElement?.dataset.act && /^(add|less):/.test(focus)){
      const [cmd,id]=focus.split(':');
      focusAct((cmd==='add'?'less:':'add:')+id);
    }
  }
}
function toTop() {
  app.focus({preventScroll:true});
  window.scrollTo(0,0);
}
function move(day) {
  if(!day || !range().includes(day)) return;
  date=day;
  if(view==='bag') cartDate=day;
  if(popup.open)popup.close();
  detailId=null;
  openItem='';
  render();
  focusAct('dates');
}
function switchView(id) {
  if ((id==='bag' && !canBuy()) || (id!=='bag' && !canBake())) return;
  if(view==='bag' && (editing || qty(cart)))cartDate=date;
  view=id;
  if(id==='bag') {
    if(cartDate) date=cartDate;
    else if(!available(state,date)) date=firstOpen();
  }
  if(!range().includes(date))date=dayAt(1);
  render();
  toTop();
}
function dialog(title,body,action=null,confirmLabel='') {
  const epoch=state.epoch;
  dialogAction=action && (()=>epoch===state.epoch ? action() : popup.close());
  popup.innerHTML=`<div class="section-title"><h2 id="title">${title}</h2>${button('close',icon('close'),'x',aria(t('關閉','Close')))}</div>
    ${body}<div class="error" role="alert"></div>
    ${action?`<div class="actions">${button('close',t('返回','Back'),'outline')}${button('confirm',confirmLabel,'primary')}</div>`:''}`;
  if(!popup.open) popup.showModal();
}
async function send(action,payload,message,after) {
  if(sending)return;
  sending=true;
  const confirm=popup.querySelector('[data-act=confirm]');
  if(confirm)confirm.disabled=true;
  try{
    await api.send(action,{...payload,epoch:state.epoch});
    popup.close();
    after?.();
    render();
    announce(message);
    toTop();
  }catch(error){
    if(popup.open)popup.querySelector('.error').textContent=error.message;
    else announce(error.message);
  } finally {
    sending=false;
    if(confirm)confirm.disabled=false;
  }
}
function batchDialog(start) {
  const sheet=plan(state,date), selected=date;
  const payload=start?{date,revision:state.changes[date]}:{date};
  const summary=`<p class="highlight">${format(date)} · ${nUnits(sheet.pieces)} · ${sheet.trays} ${t('盤','trays')}</p>`;
  dialog(start?t('開始製作？','Start baking?'):t('確認整批出爐？','Finish this batch?'),summary+`<p>${start?
    t('開始後會鎖定當天所有預購，無法再新增、修改或取消。','This locks the day’s orders. No further orders, edits or cancellations will be accepted.'):
    t('出爐後請按分貨數量裝袋，再逐店確認備妥。','Pack the bread by shop, then mark each shop ready.')}</p>`,
    ()=>send(start?'startBatch':'finishBatch',payload,start?t('已開始製作，預購已鎖定。','Baking started. Orders locked.'):t('已出爐，請分店備貨。','Baked. Prepare each shop’s orders.'),()=>{
      date=selected;
      if(!start){view='shop';shop=shopIds.find(s=>picked().some(o=>o.shop===s)) || 'daan';}
    }),start?t('確認開始','Start batch'):t('確認出爐','Finish batch'));
}
function click(act) {
  const [cmd,id]=act.split(':');
  switch(cmd) {
    case 'view':return switchView(id);
    case 'close':return popup.close();
    case 'confirm':return dialogAction?.();
    case 'dates':return datePopup();
    case 'prev':case 'next':return move(range()[range().indexOf(date)+(cmd==='next'?1:-1)]);
    case 'date':return move(id);
    case 'trays':case 'split':split=cmd==='split';break;
    case 'prep':case 'list':showPrep=cmd==='prep';break;
    case 'bread':openItem=openItem===id?'':id;break;
    case 'weigh':if(!checked.delete(prepId(id))) checked.add(prepId(id));break;
    case 'clearChecks':Object.keys(ingredients).forEach(k=>checked.delete(prepId(k)));break;
    case 'start':case 'finish':return batchDialog(cmd==='start');
    case 'export':return prepDownload();
    default:return commerce(cmd,id);
  }
  render();
}
document.addEventListener('click',event=>{
  const target=event.target.closest('[data-act]');
  if(target && !sending) click(target.dataset.act);
});
popup.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
if(en) {
  $('#language').href='./';$('#language').textContent='繁中';$('#language').lang='zh-Hant';
  document.querySelector('[data-portfolio]').href='/?lang=en';
  document.querySelector('[data-portfolio]').textContent='← All systems';
  document.querySelector('[name=description]').content='Preorder bread and plan daily trays, ingredients and shop pickups.';
}
let cartDate;
function clearCart() {
  cart={}; editing=null; requestKey=getKey(); cartDate=null;
}
function saveFile(filename,lines) {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob(['\ufeff',lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),15000);
}
function prepDownload(){
  const sheet=plan(state,date);
  saveFile(`LOAF-${date}.txt`,[
    'LOAF · '+date+' · '+t('備料表','Prep sheet'),
    t('預購筆數','Orders')+' '+sheet.orders.length+'   '+nUnits(sheet.pieces)+'   '+sheet.trays+' '+t('盤','trays'),'',
    ...sheet.lines.flatMap(b=>[
      name(b)+'  '+nUnits(b.count)+' · '+b.trays+' '+t('盤','trays')+' ('+Array.from({length:b.trays},(_,i)=>Math.min(b.tray,b.count-i*b.tray)).join(' + ')+')',
      shopIds.map(k=>shopName(k)+' '+b.byShop[k]).join(' / '),
      Object.entries(b.grams).map(([k,g])=>t(...ingredients[k])+' '+gram(g)).join(' · '),''
    ]),
    t('用料合計','Total ingredients'),
    ...Object.entries(sheet.totals).map(([k,g])=>t(...ingredients[k])+'  '+gram(g))
  ]);
}
const contents=items=>breads.filter(b=>items[b.id]).map(b=>name(b)+' × '+items[b.id]).join(' · ');
const summary=o=>`<p class="highlight">${format(o.date,true)} · ${shopName(o.shop)}</p><p>${contents(o.items)}</p>`;
const shopSwitch=(act,selected)=>`<div class="switch">${shopIds.map(k=>button(act+':'+k,shopName(k),'',pressed(k===selected))).join('')}</div>`;
const history=()=>button('orders',icon('receipt')+t('我的預購','My orders')+' · '+myOrders().length,'outline');
function catalog(){
  if(detailId && myOrders().some(o=>o.id===detailId))return receipt(rowFor(detailId));
  const free=stock(state,date,editing?.id);
  const open=available(state,date);
  const stale=editing && (rowFor(editing.id)?.rev!==editing.rev || !available(state,rowFor(editing.id)?.date));
  const total=qty(cart);
  const shortage=breads.some(b=>cart[b.id]>free[b.id]);
  const products=breads.map(b=>{
    const n=cart[b.id]||0;
    const step=(plus,off)=>button((plus?'add:':'less:')+b.id,icon(plus?'plus':'minus',17),'',
      aria(t(plus?'增加':'減少',plus?'Add ':'Remove ')+name(b))+' '+disabled(off));
    return `<article class="bun">${img(b)}<div><h3>${name(b)}</h3>
      <span>${money(b.price)}</span> <small>${t('剩 '+free[b.id]+' 個',free[b.id]+' left')}</small></div>
      <div class="step">${step(false,n===0)}<b>${n}</b>${step(true,!open || n>=maxLine || n>=free[b.id] || total>=maxOrder)}</div></article>`;
  }).join('');
  const reason=stale?t('原單已更新或截止，請先離開修改再查看訂單。','The order changed or closed. Exit editing and check My orders.') :
    !open?t('這天已截止，請選其他日期。','Orders closed. Pick another date.'):
    shortage?t('部分品項超過餘量，請減少數量或更換日期。','Not enough stock. Reduce quantities or change dates.'):'';
  return `<div class="section-title page-head"><h1>${editing?t('修改預購','Edit order'):views.bag}</h1>${history()}</div>
  <div class="workspace purchase">
    <section class="panel menu">
      <div class="section-title"><h2>${t('取貨日','Pickup date')}</h2>${calendar()}</div>
      <p class="note">${t('取貨日早上 6 點或開工時截止，每款限 8 個，每單最多 12 個。','Closes at 06:00 Taipei time on pickup day or when baking starts. Up to 8 per item and 12 per order.')}</p>
      ${!open?button('firstOpen',icon('cal')+t('找可預購日','Next available day'),'outline'):''}
      ${products}
      ${total?button('goBag',icon('bag')+t('查看購物袋','View bag')+' · '+money(amount(cart))+icon('down',16),'primary goBag'):''}
    </section>
    <section class="panel bag">
      <h2>${icon('shop')}${t('取貨門市','Pickup shop')}</h2>${shopSwitch('store',store)}
      <p class="note">${format(date,true)} · ${shopName(store)}</p>
      ${total?breads.filter(b=>cart[b.id]).map(b=>`<p class="pair"><span>${name(b)} × ${cart[b.id]}</span><b>${money(b.price*cart[b.id])}</b></p>`).join(''):
      empty(t('按 ＋ 加入麵包','Use + to add bread'))}
      <p class="pair sum" aria-live="polite">${nUnits(total)}<strong>${money(amount(cart))}</strong></p>
      ${reason?`<p class="error">${reason}</p>`:''}
      ${button('review',icon('bag')+(editing?t('儲存修改','Save changes'):t('核對預購','Review order')),'primary',disabled(!total || !!reason))}
      ${editing?button('abandon',t('離開修改','Exit editing'),'text'):''}
    </section>
  </div>`;
}
function ordersDialog(){
  dialog(t('我的預購','My orders'),myOrders().slice().reverse().map(o=>
    button('receipt:'+o.id,`<span>${o.id} · ${shopName(o.shop)}<small>${format(o.date)} · ${money(o.total)}</small></span>${badge(status[phase(state,o)],!!o.collected)}`,'choice orderRow')).join('') ||
    empty(t('還沒有預購，選好麵包就能下單。','No orders yet. Choose bread to get started.')));
}
function receipt(o){
  const active=available(state,o.date) && !o.cancelled;
  const valid=!o.closed && !o.cancelled && phase(state,o)!=='expired';
  return `<section class="panel receipt">
    <div class="section-title">${button('catalog',icon('back')+t('回到預購','Preorder'),'text')}${history()}</div>
    <div class="section-title"><h1>${o.id}</h1>${badge(status[phase(state,o)],!!o.collected)}</div>
    ${summary(o)}
    <p class="sum pair">${nUnits(qty(o.items))}<strong>${money(o.total)}</strong></p>
    ${valid?`<div class="code">${t('取貨碼','Pickup code')}<b>${o.code}</b></div>
    ${button('ticket:'+o.id,icon('download')+t('下載取貨單','Download pickup slip'),'outline')}`:''}
    <div class="actions">
      ${active?button('edit:'+o.id,t('修改預購','Edit order'),'outline')+button('cancel:'+o.id,t('取消預購','Cancel order'),'text'):''}
      ${canBake()?button('track:'+o.id,t('查看烘焙台','See bake list')+icon('arrow'),'primary'):''}
    </div></section>`;
}
function review(){
  const payload={date,shop:store,items:{...cart},...(editing?{...editing}:{key:requestKey})};
  const change=!!editing;
  dialog(change?t('確認修改？','Save changes?'):t('核對預購','Review order'),summary(payload)+
    `<p class="sum pair">${nUnits(qty(cart))}<strong>${money(amount(cart))}</strong></p>
     <p class="note">${t('試用預購，不會收費或出貨。','Demo only. No payment or delivery.')}</p>`,
    ()=>send(change?'reviseOrder':'placeOrder',payload,t('預購已儲存。','Order saved.'),()=>{
      detailId=change?payload.id:myOrders().find(o=>o.key===payload.key)?.id;
      clearCart();
    }),change?t('確認修改','Save changes'):t('確認預購','Place order'));
}
function pickup(){
  const batch=state.batches[date],ready=batch?.ready[shop];
  const rows=picked().filter(o=>o.shop===shop).sort((a,b)=>Number(!!a.collected)-Number(!!b.collected) || Number(a.sample)-Number(b.sample));
  const pending=rows.filter(o=>!o.collected).length;
  const lines=plan(state,date).lines.filter(b=>b.byShop[shop]);
  const next=!rows.length?empty(t('本店當天沒有預購。','No orders here for this date.')):
    !batch?.finished?button('view:bake',icon('bake')+t('前往烘焙台','Go to bakehouse'),'primary'):
    !ready?button('ready',icon('tick')+t('確認本店備妥','Mark shop ready'),'primary'):
    badge(pending?t('可以取貨','Ready for pickup'):t('全數已取貨','All collected'),true);
  return `<div class="section-title page-head"><h1>${views.shop}</h1>${calendar()}</div>
  <div class="workspace handoff">
  <section class="panel bag">
    <h2>${icon('shop')}${t('門市分貨','Shop allocation')}</h2>${shopSwitch('shop',shop)}
    ${lines.map(b=>`<p class="pair">${name(b)} <b>${nUnits(b.byShop[shop])}</b></p>`).join('')}
    <p class="sum pair">${t('合計','Total')}<strong>${nUnits(lines.reduce((n,b)=>n+b.byShop[shop],0))}</strong></p>
    ${next}
  </section>
  <section class="panel menu">
    <div class="section-title"><h2>${icon('receipt')}${shopName(shop)}</h2>${badge(t('未取 '+pending+' 筆',pending+' pending'),!pending)}</div>
    ${rows.map(o=>`<article class="handover">
      <div><h3>${o.id} ${o.sample?`<small>${t('示範單','Sample')}${ready && !o.collected?' · '+o.code:''}</small>`:''}</h3>
      <p>${contents(o.items)}</p></div>${ready && !o.collected?button('collect:'+o.id,t('核對取貨','Verify code'),'outline'):badge(status[phase(state,o)],!!o.collected)}
      </article>`).join('')||empty(t('請切換門市或日期。','Choose another shop or day.'))}
  </section></div>`;
}
function commerce(cmd,id){
  const o=id && rowFor(id);
  switch(cmd) {
    case 'firstOpen':return move(firstOpen());
    case 'add':case 'less':{
      const n=(cart[id]||0)+(cmd==='add'?1:-1);
      if(n>0)cart[id]=n;else delete cart[id];
      break;
    }
    case 'goBag': {
      const summary=$('.purchase .bag');
      summary.querySelector('button[aria-pressed="true"]').focus({preventScroll:true});
      summary.scrollIntoView({block:'center'});
      return;
    }
    case 'store':store=id;break;
    case 'shop':shop=id;break;
    case 'orders':return ordersDialog();
    case 'review':return review();
    case 'receipt':popup.close();detailId=id;break;
    case 'catalog':detailId=null;break;
    case 'abandon':detailId=editing.id;clearCart();break;
    case 'ticket':
      return saveFile('LOAF-'+id+'.txt',['LOAF · '+id+' · '+status[phase(state,o)],
        o.date+' · '+shopName(o.shop),contents(o.items),money(o.total),t('取貨碼 ','Pickup code ')+o.code,
        t('示範單，並無實際交易。','Demo only. No real transaction.')]);
    case 'edit':{
      const begin=()=>{popup.close();date=o.date;cartDate=date;store=o.shop;cart={...o.items};editing={id,rev:o.rev};detailId=null;render();toTop()};
      if(qty(cart))return dialog(t('取代目前的購物袋？','Replace current bag?'),summary(o),begin,t('開始修改','Edit order'));
      return begin();
    }
    case 'cancel':return dialog(t('取消這筆預購？','Cancel this order?'),summary(o),
      ()=>send('cancelOrder',{id,rev:o.rev},t('預購已取消。','Order cancelled.'),()=>{if(editing?.id===id)clearCart()}),t('確認取消','Confirm cancellation'));
    case 'track':date=o.date;return switchView('bake');
    case 'ready':{
      const payload={date,shop};
      return dialog(t('門市備妥？','Shop ready?'),`<p>${format(date)} · ${shopName(shop)} · ${nUnits(picked().filter(x=>x.shop===shop).reduce((n,x)=>n+qty(x.items),0))}</p>`,
        ()=>send('readyShop',payload,t('可以開始取貨。','Ready for pickup.')),t('確認備妥','Mark ready'));
    }
    case 'collect':{
      dialog(t('取貨核對 ','Verify pickup ')+id,summary(o)+
        `<label class="verify">${t('輸入四位取貨碼','Enter four-digit code')}${o.sample?' · '+o.code:''}
        <input autocomplete="off" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" id="code"></label>`,
        ()=>send('collectOrder',{id,shop:o.shop,date:o.date,code:$('#code').value},t('已完成取貨。','Collected.')),t('確認取貨','Confirm pickup'));
      $('#code').focus();
      return;
    }
    case 'past':date=id;return click('expire');
    case 'expire':{
      render();
      const payload={date,revision:state.changes[date]};
      return dialog(t('結束未製作的預購？','Close unbaked orders?'),
        `<p class="highlight">${format(date,true)} · ${picked().length} ${t('筆','orders')}</p>${picked().map(x=>`<p>${x.id} · ${shopName(x.shop)} · ${nUnits(qty(x.items))}</p>`).join('')}
         <p class="note">${t('當天未製作的預購將標示為結案，無法再取貨。','These unbaked orders will close and cannot be collected.')}</p>`,
        ()=>send('closeExpired',payload,t('未製作的預購已結案。','Unbaked orders closed.'),()=>{date=dayAt()}),t('確認結案','Close orders'));
    }
    default:return;
  }
  render();
  if(['receipt','catalog','abandon'].includes(cmd))toTop();
}
popup.addEventListener('keydown',e=>{
  if(e.target.id==='code' && e.key==='Enter' && !sending){e.preventDefault();dialogAction?.();}
});
const api=connect('loaf',(data,user={role:'demo',id:'demo'})=>{
  if(state && data.epoch!==state.epoch){
    popup.close(); clearCart(); detailId=null; checked.clear(); date=dayAt(1);
    announce(t('試用資料已重設，請重新核對。','Demo reset. Review updated data.'));
  }
  state=data;
  if(!actor){
    actor=user;view=canBake()?'bake':'bag';date=canBake()?dayAt(1):firstOpen();
    requestKey=getKey();
  }
  render();
});
