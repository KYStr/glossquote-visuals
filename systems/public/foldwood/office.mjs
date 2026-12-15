import {connect} from '../client.mjs';
import {shows,price,amount,seats,ended,code,occupancy,available} from './seats.mjs';

const $=s=>document.querySelector(s);
const money=v=>'NT$'+v.toLocaleString('en-US');
const fields=['family','adult','kits'];
const ref=o=>({id:o.id,revision:o.revision});
function node(tag,text){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  return el;
}
function button(text,fn){
  const b=node('button',text);
  b.type='button';b.onclick=fn;
  return b;
}

export function boxOffice(tr,en){
  const form=$('#book'),desk=$('#desk'),notice=$('#feedback'),summary=$('#summary'),submit=$('#submit');
  const titles={
    family:tr('親子雙人票','Family pair'),
    adult:tr('成人單人票','Adult'),
    kits:tr('加購材料包','Extra kit')
  };
  const status={reserved:tr('待入場','Reserved'),checked:tr('已報到','Checked in'),cancelled:tr('已取消','Cancelled')};
  const info={family:tr('1 大 1 小','1 adult + 1 child'),adult:tr('1 席','1 seat'),kits:tr('不含座位','No seat')};
  const dates=new Intl.DateTimeFormat(en?'en-US':'zh-TW',{month:'numeric',day:'numeric',weekday:'short',timeZone:'UTC'});
  const dateName=date=>dates.format(new Date(date+'T00:00Z'));
  const breakdown=o=>fields.filter(f=>o[f]).map(f=>titles[f]+' × '+o[f]).join(' · ');
  let state,actor,used={},editing=null,requestId,mode='passes',busy=false,confirm=null;
  let draft={date:null,family:1,adult:0,kits:0};
  const left=date=>available(used,date,editing);
  const mine=o=>actor.role==='guest'||o.buyer===actor.id;
  const visibleOrders=()=>state.orders.filter(o=>mode==='gate'||mine(o));
  const current=()=>state.orders.find(o=>o.id===editing?.id);
  const steps={};

  function choose(date){
    draft.date=date;
    if(left(date)===1&&seats(draft)>1&&!editing){
      draft.family=0;draft.adult=1;draft.kits=Math.min(1,draft.kits);
    }
    draw();
  }
  function change(field,delta){
    draft[field]+=delta;
    draft.kits=Math.min(draft.kits,seats(draft));
    draw();
  }
  for(const f of fields){
    const row=node('div'),label=node('span'),n=node('output');
    row.className='count';
    label.append(node('b',titles[f]),info[f]+' · '+money(price[f]));
    const minus=button('−',()=>change(f,-1)),plus=button('+',()=>change(f,1));
    minus.setAttribute('aria-label',tr('減少','Remove ')+titles[f]);
    plus.setAttribute('aria-label',tr('增加','Add ')+titles[f]);
    n.setAttribute('aria-label',titles[f]);row.dataset.item=f;
    row.append(label,minus,n,plus);$('#counts').append(row);
    steps[f]={minus,n,plus};
  }
  function draw(){
    if(!state||form.hidden)return;
    const stale=editing&&(current()?.revision!==editing.revision||current()?.status!=='reserved');
    const schedule=shows(),tray=$('#dates');
    if(!editing&&!schedule.includes(draft.date)){
      draft.date=schedule.find(d=>left(d)>=seats(draft))||schedule.find(d=>left(d))||schedule[0];
    }
    if(tray.firstChild?.dataset.date!==schedule[0]){
      tray.replaceChildren(...schedule.map(date=>{
        const b=button(null,()=>choose(date));
        b.dataset.date=date;
        b.append(node('span',dateName(date)),node('small'));
        return b;
      }));
    }
    for(const b of tray.children){
      const date=b.dataset.date,n=left(date);
      b.lastChild.textContent=n?tr('餘 '+n+' 席',n+' left'):tr('額滿','Sold out');
      b.disabled=busy||!n;
      b.setAttribute('aria-pressed',String(date===draft.date));
    }
    const qty=seats(draft),remaining=left(draft.date);
    for(const f of fields){
      const {minus,n,plus}=steps[f];
      n.value=draft[f];
      minus.disabled=busy||!draft[f];
      plus.disabled=busy||(f==='kits'?draft.kits>=qty:qty+(f==='family'?2:1)>Math.min(6,remaining));
    }
    $('#sum').value=money(amount(draft));
    $('#bookingTitle').textContent=editing?tr('更改訂位','Change booking'):tr('選場訂位','Book seats');
    $('#stopEdit').hidden=!editing;
    $('#stopEdit').disabled=busy;
    const same=editing&&[...fields,'date'].every(f=>draft[f]===editing[f]);
    let problem='';
    if(stale||!schedule.includes(draft.date))problem=tr('場次或票券已更新，請重新選擇。','This show or pass has changed. Select again.');
    else if(!qty)problem=tr('請選擇至少一席。','Choose at least one seat.');
    else if(qty>remaining)problem=tr('座位不足，請減少席數或換場。','Reduce seats or choose another date.');
    else if(same)problem=tr('修改場次或票數後即可換票。','Choose a new date or quantity.');
    summary.textContent=problem||dateName(draft.date)+' 14:30 · '+tr(qty+' 席',qty===1?'1 seat':qty+' seats');
    submit.disabled=busy||!!problem;
    submit.textContent=busy?tr('處理中…','Saving…'):editing?tr('確認換票','Save changes'):tr('確認訂位','Reserve');
  }
  function reset(){
    editing=null;requestId=null;
    draft={date:null,family:1,adult:0,kits:0};
    draw();
  }
  $('#stopEdit').onclick=()=>{reset();openDesk('passes')};
  function edit(o){
    editing={...o};
    const {date,family,adult,kits}=o;
    draft={date,family,adult,kits};
    desk.close();draw();
    $('#tickets').focus({preventScroll:true});
    form.scrollIntoView({block:'center'});
  }
  function openDesk(tab,message=''){
    mode=tab;confirm=null;
    $('#deskTitle').textContent=tab==='gate'?tr('報到台','Check-in desk'):tr('我的票','My passes');
    $('#lookup').hidden=tab!=='gate';
    $('#query').value='';
    notice.textContent=message;
    list();
    if(!desk.open)desk.showModal();
    desk.scrollTop=0;
    if(tab==='gate')$('#query').focus();
  }
  $('#query').oninput=()=>{notice.textContent='';confirm=null;list()};
  $('#close').onclick=()=>desk.close();
  for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>openDesk(b.dataset.open);
  function list(){
    const panel=$('#passes'),filter=$('#query').value.trim().toUpperCase();
    const rows=visibleOrders().filter(o=>!filter||code(o).includes(filter));
    const gate=mode==='gate';
    panel.replaceChildren();
    if(!rows.length){
      panel.append(node('p',gate?tr('找不到票號，請核對最新版本。','No pass found. Check its latest number.'):tr('尚未訂位。','No bookings yet.')));
      if(!gate){
        const link=node('a',tr('選場訂位 →','Book seats →'));
        link.href='#tickets';link.onclick=()=>desk.close();panel.append(link);
      }
    }
    for(const o of rows){
      const card=node('article'),head=node('h3'),actions=node('div');
      card.className='pass';card.dataset.code=code(o);actions.className='actions';
      const active=o.status==='reserved'&&!ended(o);
      head.append(node('span',code(o)),node('span',o.status==='reserved'&&!active?tr('已開演','Started'):status[o.status]));
      card.append(head,node('p',o.date+' 14:30 · '+tr(seats(o)+' 席',seats(o)===1?'1 seat':seats(o)+' seats')),
        node('p',breakdown(o)+(!gate?' · '+money(o.total):'')));
      const add=(name,text,fn,primary=false)=>{
        const b=button(text,fn);
        b.dataset.action=name;b.disabled=busy;
        if(primary)b.className='primary';
        actions.append(b);return b;
      };
      if(active){
        if(confirm===code(o)){
          card.append(node('p',gate?tr('已核對票號與席數？報到後不能再更改。','Matched the number and seats? Check-in is final.'):
            tr('要取消這筆訂位並釋出座位嗎？','Cancel this booking and release its seats?')));
          add('back',tr('返回','Back'),()=>{confirm=null;list()});
          add('confirm',gate?tr('確認報到','Confirm check-in'):tr('確認取消','Confirm cancellation'),()=>finish(o,gate),true);
        }else{
          if(!gate){
            add('download',tr('下載入場卡','Download pass'),()=>download(o),true);
            add('revise',tr('更改','Edit'),()=>edit(o));
          }
          add(gate?'checkIn':'cancel',gate?tr('核對報到','Check in'):tr('取消訂位','Cancel'),()=>{
            confirm=code(o);notice.textContent='';list();
            const c=panel.querySelector('[data-action=confirm]');
            c.focus({preventScroll:true});c.scrollIntoView({block:'nearest'});
          },gate);
        }
        card.append(actions);
      }
      panel.append(card);
    }
  }
  async function finish(o,gate){
    if(busy)return;
    busy=true;list();
    try{
      await api.send(gate?'checkIn':'cancel',ref(o));
      if(o.id===editing?.id)reset();
      notice.textContent=code(o)+' · '+(gate?tr('報到完成','Checked in'):tr('已取消訂位','Booking cancelled'));
    }catch(error){notice.textContent=error.message}
    finally{busy=false;confirm=null;list();draw();desk.scrollTop=0}
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy||submit.disabled)return;
    const changing=!!editing;
    if(!changing)requestId??=crypto.randomUUID();
    const payload={...draft,...(changing?ref(editing):{requestId})};
    busy=true;draw();
    try{
      await api.send(changing?'revise':'book',payload);
      reset();openDesk('passes',changing?tr('已換票，請重新下載入場卡。','Updated. Download your new pass.'):
        tr('訂位成功，請於 14:10 持入場卡報到。','Reserved. Present your pass at 14:10.'));
      if(changing)document.querySelector('[data-code^="'+payload.id+'-"]')?.scrollIntoView({block:'nearest'});
    }catch(error){busy=false;draw();summary.textContent=error.message;return}
    finally{busy=false}
    draw();list();
  };
  function download(o){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="520" viewBox="0 0 900 520">
      <rect width="900" height="520" fill="#103e35"/><rect x="20" y="20" width="860" height="480" fill="#faf3df"/>
      <path d="M0 365H900" stroke="#ad3718" stroke-width="3" stroke-dasharray="7 10"/>
      <g font-family="sans-serif" fill="#103e35" font-weight="bold">
      <text x="62" y="90" font-size="24" letter-spacing="4">FOLDWOOD  /  THE FOREST POST</text>
      <text x="60" y="173" font-size="54">${tr('森林郵差・入場卡','Forest Post · Pass')}</text>
      <text x="62" y="240" font-size="36">${o.date}   14:30   ·   ${tr('台北山摺二號室','Taipei · Studio 2')}</text>
      <text x="62" y="305" font-size="25">${breakdown(o)}  ·  ${money(o.total)}</text>
      <text x="62" y="435" font-size="40" fill="#ac3716">${code(o)}</text>
      <text x="565" y="430" font-size="21">${tr('14:10 開放報到','Doors at 14:10')}</text>
      <text x="566" y="467" font-size="18">${tr('示範票券，非實際訂位','Demo pass only')}</text></g>
      <g transform="translate(695 62) scale(2.3)"><path fill="#cd4923" d="M6 0 21 9 30 8 39 9 54 0 50 21 57 27 30 42 3 27 10 21Z"/><path fill="#fff2ce" d="M8 26Q22 23 30 35Q38 23 52 26L30 43Z"/><path fill="#154939" d="M25 35H35L30 41Z"/><circle fill="#154939" cx="20" cy="22" r="2"/><circle fill="#154939" cx="40" cy="22" r="2"/></g>
    </svg>`;
    const a=node('a');a.download=code(o)+'.svg';
    a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }

  const api=connect('foldwood',(data,user)=>{
    state=data;actor=user;used=data.used||occupancy(data.orders);
    form.hidden=user.role==='staff';
    for(const b of document.querySelectorAll('[data-open]'))b.hidden=b.dataset.open==='gate'?user.role==='guest':user.role==='staff';
    if(user.role==='staff'){
      const cta=$('.buy a');
      cta.querySelector('span').textContent=tr('報到台','Check-in');
      cta.onclick=e=>{e.preventDefault();openDesk('gate')};
    }
    $('#load').hidden=true;
    draw();
    if(desk.open)list();
  });
  api.ready.catch(error=>{$('#load').hidden=false;$('#load').textContent=error.message});
}
