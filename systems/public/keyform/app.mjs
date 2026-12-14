import {connect,lang} from '../client.mjs';
import {mount} from './motion.mjs';

const en=lang==='en', t=(zh,english)=>en?english:zh;
const $=q=>document.querySelector(q);
const all=q=>[...document.querySelectorAll(q)];
const local=!/^\/(en|zh-hant)\/works\//.test(location.pathname);
if(en){
  for(const el of all('[data-en]'))el.textContent=el.dataset.en;
  document.title='KEYFORM | K65 Custom Mechanical Keyboard';
  $('meta[name=description]').content='Rotate and try the K65. Pick your aluminum case, caps and switches, see the price and download your custom 68-key build.';
  $('link[rel=canonical]').href=$('link[hreflang=en]').href;
  for(const [key,value] of Object.entries({url:$('link[rel=canonical]').href,title:document.title,locale:'en_US',
    description:$('meta[name=description]').content,'image:alt':'K65 keyboard with graphite case, porcelain keycaps and vermilion arrows'})){
    $('meta[property="og:'+key+'"]').content=value;
  }
  $('[data-language]').textContent='繁中';
  $('[data-language]').hreflang='zh-Hant';
  $('[data-language]').href=local?'./':'/zh-hant/works/keyform/';
  $('[data-portfolio]').href=local?'/?lang=en':'/en/';
  $('.display img').alt=$('meta[property="og:image:alt"]').content;
  $('.cut img').alt='Exploded view of the K65 caps, switches, plate and housing';
  for(const el of all('.icon'))el.setAttribute('aria-label','Close');
  $('#nickname').placeholder='e.g. Marmalade';
}
document.documentElement.classList.add('ready');
const scene=mount(t);


import {catalog,fields,total,defaults,basePrice,statuses,nextStep,validName} from './catalog.mjs';

const label=pair=>pair[Number(en)];
const price=value=>'NT$ '+value.toLocaleString('en-US');
const plus=value=>value?'+'+price(value):t('已含','Included');
const choices=$('#options'),form=$('#config'),nickname=$('#nickname');
const builder=$('#build'),dialog=$('#ledger'),tickets=$('#tickets'),info=$('#info');
const problem=$('#problem');
let state={orders:[]},actor={role:'demo',id:'demo'},options={...defaults};
let editing=null,requestId=crypto.randomUUID(),workshop=false,busy=false,origin;
const mine=()=>state.orders.filter(o=>actor.role==='guest'||o.buyer===actor.id);
function create(tag,content,cls){
  const element=document.createElement(tag);
  if(content!==undefined)element.textContent=content;
  if(cls)element.className=cls;
  return element;
}
function button(text,fn,cls){
  const el=create('button',text,cls);el.type='button';el.onclick=fn;return el;
}
for(const field of fields){
  const group=catalog[field];
  const area=create('fieldset');
  area.append(create('legend',label(group.title)));
  const row=create('div',undefined,'choices');
  for(const [key,item] of Object.entries(group.options)){
    const option=create('label');
    const radio=create('input');
    radio.type='radio';radio.name=field;radio.value=key;
    radio.checked=options[field]===key;
    option.append(radio);
    if(item[3]){
      const sample=create('i');
      sample.style.backgroundColor=item[3];option.append(sample);
    }
    option.append(create('b',label(item)),create('small',plus(item[2])));
    row.append(option);
  }
  area.append(row);
  if(field==='stem'||field==='kit'){
    const sub=create('p');sub.id=field+'-detail';area.append(sub);
  }
  choices.append(area);
}

const record=$('[data-orders]');
const demoActions=all('[data-workshop]');
const canWork=()=>actor.role!=='guest';
function summary(showSwitch=false){
  const sum=price(total(options));
  $('output').textContent=sum;
  $('#stem-detail').textContent=catalog.stem.options[options.stem][4];
  $('#kit-detail').textContent=label(catalog.kit.options[options.kit][4]);
  $('[data-submit]').textContent=editing?t('儲存修改','Save changes'):t('送出試訂單','Place demo order');
  $('#builder-title').textContent=editing?t('修改 ','Edit ')+editing.id:t('訂製 K65','Customize K65');
  scene.update(options,showSwitch);
}
choices.onchange=e=>{
  const {name,value}=e.target;
  options[name]=value;
  problem.textContent='';
  summary(name==='stem');
};
nickname.oninput=()=>{problem.textContent='';nickname.removeAttribute('aria-invalid');};
function start(source,order=null,stem=null,fresh=false){
  if(actor.role==='staff'){show(true);return;}
  if(dialog.open)dialog.close();
  if(order||fresh){
    editing=order?{id:order.id,revision:order.revision}:null;
    options={...(order?.options??defaults)};
    nickname.value=order?.nickname??'';
    requestId=crypto.randomUUID();
  }
  if(stem)options.stem=stem;
  for(const radio of all('#options input'))radio.checked=options[radio.name]===radio.value;
  problem.textContent='';nickname.removeAttribute('aria-invalid');
  origin=source?.isConnected?source:$('.primary');
  builder.hidden=false;document.body.classList.add('custom');
  form.scrollTop=0;
  summary(Boolean(stem));
  window.scrollTo(0,0);
  $('#builder-title').focus({preventScroll:true});
}
function close(){
  builder.hidden=true;document.body.classList.remove('custom');
  origin?.focus({preventScroll:true});
  if(origin&&origin.getBoundingClientRect().top>innerHeight)origin.scrollIntoView({block:'center'});
}
for(const el of all('[data-build]'))el.onclick=e=>{e.preventDefault();start(el,null,el.dataset.build);};
$('[data-close]').onclick=close;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open&&!builder.hidden)close();});
function itemSummary(o){
  return fields.map(field=>{
    const item=catalog[field].options[o.options[field]];
    const spec=field==='stem'?' · '+item[4]:field==='kit'?' · '+label(item[4]):'';
    return label(catalog[field].title)+'  /  '+label(item)+spec+(o.total!==undefined?'  ('+plus(item[2])+')':'');
  });
}
function download(order){
  const o=order??{nickname:nickname.value.trim(),options,total:total(options)};
  const lines=['KEYFORM    /    K65',t('示範規格單 · 無實際付款或配送','Demo build · No payment or shipment'),
    t('68 鍵 · 65% · 鋁殼 · USB-C 有線 · 數量 1','68 keys · 65% · Aluminum · Wired USB-C · Qty 1'),
    order?[o.id,'v'+o.revision,label(statuses[o.status]),o.updated+' (UTC+8)'].join('  /  '):t('未送出草稿','Unsubmitted draft')];
  if(validName(o.nickname))lines.push(t('假名','Nickname')+'  /  '+o.nickname);
  if(o.total!==undefined)lines.push(t('底價','Base price')+'  /  '+price(basePrice));
  lines.push('',...itemSummary(o));
  if(o.total!==undefined)lines.push('',t('總價','Total')+'  /  '+price(o.total));
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
  const a=create('a');a.href=url;a.download=(o.id??'K65-draft')+'-'+lang+'.txt';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
$('[data-download]').onclick=()=>download();
const stageActions={accept:['接單','Accept'],assemble:['完成組裝','Mark assembled'],deliver:['確認交付','Mark delivered']};
function renderOrders(){
  tickets.replaceChildren();
  const list=workshop?state.orders:mine();
  $('#ledger-name').textContent=workshop?t('工作室','Workshop'):t('我的訂單','My orders');
  $('[data-swap]').hidden=!canWork()||actor.role==='staff';
  $('[data-swap]').textContent=workshop?t('我的訂單','My orders'):t('切換至工作室','Open workshop');
  $('[data-new]').hidden=actor.role==='staff';
  if(!list.length)tickets.append(create('p',t('還沒有訂單，先為 K65 選一組配色。','No orders yet. Choose a finish for your K65.')));
  for(const o of list){
    const card=create('article');
    card.dataset.order=o.id;
    const title=create('h3',o.id+'  /  '+o.nickname);
    title.append(create('span',label(statuses[o.status])));
    const revision={id:o.id,revision:o.revision};
    card.append(title,create('small',o.updated+'  ·  UTC+8   /   V'+o.revision,'mono'));
    for(const line of itemSummary(o))card.append(create('p',line));
    if(o.total!==undefined)card.append(create('strong',price(o.total)));
    const controls=create('div',undefined,'row');
    controls.append(button(t('下載配置','Download specs'),()=>download(o)));
    if(workshop){
      const action=nextStep[o.status];
      if(action)controls.append(button(label(stageActions[action]),()=>command(action,revision),'primary-step'));
    }else if(o.status==='placed'){
      controls.append(button(t('修改','Edit'),()=>start(record,o)),
        button(t('取消訂單','Cancel order'),()=>{
          controls.replaceChildren(create('span',t('要取消這張訂單嗎？','Cancel this order?')),
            button(t('保留','Keep'),renderOrders),
            button(t('確認取消','Confirm cancellation'),()=>command('cancel',revision),'primary-step'));
          controls.querySelector('button').focus();
        }));
    }
    card.append(controls);tickets.append(card);
  }
}
function show(asStudio,message=''){
  workshop=actor.role==='staff'||(asStudio&&canWork());
  renderOrders();
  info.textContent=message||(workshop?t('示範作業 · 接單後鎖定規格。','Demo workflow · Accepting locks the specifications.'):
    t('接單前可修改或取消。試訂單不收款、不寄送。','Edit or cancel before acceptance. No charge or shipment.'));
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
for(const el of demoActions)el.onclick=()=>show(true);
record.onclick=()=>show(false);
$('[data-dismiss]').onclick=()=>dialog.close();
$('[data-swap]').onclick=()=>show(!workshop);
$('[data-new]').onclick=()=>start(record,null,null,true);
function render(next,user={role:'demo',id:'demo'}){
  state=next;actor=user;
  for(const el of demoActions)el.hidden=!canWork();
  if(actor.role==='staff'){
    for(const el of all('[data-build]'))el.querySelector('span').textContent=t('工作室','Workshop');
    for(const el of all('.switches [data-build]'))el.hidden=true;
  }
  record.hidden=user.role==='staff';
  $('#count').textContent=mine().filter(o=>o.status!=='cancelled').length;
  if(dialog.open)renderOrders();
  if(editing&&mine().find(o=>o.id===editing.id)?.revision!==editing.revision&&!busy){
    problem.textContent=t('訂單有更新。請從我的訂單重新開啟最新版本。','Order updated. Reopen the latest version in My orders.');
  }
}
const api=connect('keyform',render);
async function command(action,payload){
  if(busy)return;
  busy=true;
  const saving=action==='place'||action==='revise';
  const note=saving?problem:info;
  note.textContent=t('儲存中…','Saving…');
  for(const b of all('#config button,#config input,#ledger button'))b.disabled=true;
  try{
    await api.send(action,payload);
    note.textContent='';
    if(saving){
      const order=mine().find(o=>o.id===payload.id||(payload.requestId&&o.requestId===payload.requestId))||mine()[0];
      editing=null;requestId=crypto.randomUUID();nickname.value='';
      close();
      show(false,order.id+t(' 已儲存。這是試訂單，不會扣款或寄送。',' saved. Demo only. No payment or shipment.'));
    }else{
      info.textContent=payload.id+' · '+label(statuses[state.orders.find(o=>o.id===payload.id).status]);
      const card=[...tickets.children].find(el=>el.dataset.order===payload.id);
      card?.scrollIntoView({block:'nearest'});
      card?.querySelector('.primary-step, button:last-child')?.focus({preventScroll:true});
    }
  }catch(error){
    note.textContent=error.message;
    note.scrollIntoView({block:'nearest'});
  }finally{
    busy=false;
    for(const b of all('#config button,#config input,#ledger button'))b.disabled=false;
  }
}
form.onsubmit=event=>{
  event.preventDefault();
  if(!validName(nickname.value)){
    nickname.setAttribute('aria-invalid','true');nickname.focus();
    problem.textContent=t('假名請用 1 至 20 字，限文字開頭，可加數字、空格、短線或底線。','Start with a letter. Use 1–20 letters, digits, spaces, hyphens or underscores.');
    return;
  }
  const spec={nickname:nickname.value.trim(),options:{...options}};
  if(editing)command('revise',{...editing,...spec});
  else command('place',{requestId,...spec});
};
summary();
