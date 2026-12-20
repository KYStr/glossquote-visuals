import {connect,lang} from '../client.mjs'
import {parts,modules,finishes,names,base,fields,phases,estimate,starter} from './kit.mjs'
import {studio} from './studio.mjs'

const english=lang==='en'
const t=(zh,en)=>english?en:zh
const $=q=>document.querySelector(q),all=q=>document.querySelectorAll(q)
const money=n=>'NT$'+n.toLocaleString('en-US')
if(english){
  for(const n of all('[data-en]'))n.textContent=n.dataset.en
  for(const n of all('[data-label]'))n.setAttribute('aria-label',n.dataset.label)
  for(const n of all('[data-alt]'))n.alt=n.dataset.alt
  const live=location.pathname.startsWith('/en/works/')
  $('.locale').textContent='繁中'
  Object.assign($('.locale'),{lang:'zh-Hant',hreflang:'zh-Hant',href:live?'/zh-hant/works/patch/':'./'})
  for(const a of all('.back'))a.href=live?'/en/':'/?lang=en'
  document.title='PATCH P–01 | Modular rhythm synthesizer'
  const description='Play the P–01, write an 8 or 16 step loop and choose modules. Download a WAV, sequence and quote.'
  $('meta[name="description"]').content=$('meta[property="og:description"]').content=description
  $('meta[property="og:title"]').content=document.title
  $('meta[property="og:locale"]').content='en_US'
  $('meta[property="og:locale:alternate"]').content='zh_TW'
  $('meta[property="og:image:alt"]').content=$('#photo').alt
  $('link[rel="canonical"]').href=$('meta[property="og:url"]').content='https://visuals.glossquote.com/en/works/patch/'
  $('meta[property="og:image"]').content='https://visuals.glossquote.com/en/works/patch/cover.webp'
}
function el(tag,parent,text,cl){
  const node=document.createElement(tag)
  if(cl)node.className=cl
  if(text!=null)node.textContent=text
  parent.append(node)
  return node
}
function icon(id,parent){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const use=document.createElementNS(svg.namespaceURI,'use')
  use.setAttribute('href','#'+id)
  svg.setAttribute('aria-hidden','true')
  svg.append(use);parent.append(svg)
}
function download(name,blob){
  const a=document.createElement('a')
  a.download=name;a.href=URL.createObjectURL(blob);a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function token(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}
let kit=starter(),editing,requestId=token(),actor,busy=false,transaction,stale=false
const heading=$('#order-title'),sheet=$('#sheet'),submit=$('#submit')
const staff=()=>actor?.role==='staff'
const guest=()=>actor?.role==='guest'
const demo=t('示範訂單，不收款、不寄送。開始組裝後即無法修改或取消。','Demo only. No charge or shipment. Edits and cancellation close when assembly starts.')
const actionNames={
  place:t('送出示範訂單','Place demo order'),revise:t('儲存修改','Save changes'),
  cancel:t('取消訂單','Cancel order'),assemble:t('開始組裝','Start assembly'),complete:t('完成組裝','Finish assembly')
}
const getKit=()=>kit
function changed(){
  requestId=token()
}
const stacked=matchMedia('(max-width:920px)')
function orderControls(){
  const builder=$('.builder'),price=$('.price'),focused=document.activeElement
  if(stacked.matches)builder.before(price)
  else builder.after(price)
  if(price.contains(focused))focused.focus({preventScroll:true})
}
stacked.onchange=orderControls
orderControls()
document.body.classList.add('ready')
const music=studio({$,all,t,el,icon,download,getKit,changed})
const label=id=>t(...modules[id].name)
const config=k=>[t(...names[k.finish]),...parts.filter(id=>k[id]).map(label)].join(' · ')
const sequence=k=>k.song.bpm+' BPM · '+k.song.steps+t(' 步',' steps')
function quoteLines(k){
  const lines=[[t('機身','Base')+' · '+t(...names[k.finish]),money(base)]]
  for(const id of parts)if(k[id])lines.push([label(id),money(modules[id].price)])
  return lines
}
function saveQuote(k){
  const {total,ma,slots,issues}=estimate(k)
  const lines=['PATCH   /   P–01    '+t('配備報價','Kit quote'),t('數量 1 台','Quantity 1')]
  if(k.id)lines.push(k.id+'   '+t(...phases[k.stage]))
  lines.push(...quoteLines(k).map(a=>a.join('    ')),t('總計','Total')+'    '+money(total),t('預算','Budget')+'    '+money(k.budget),
    t('槽位','Slots')+'    '+slots+' / 5',t('電流','Power')+'    '+ma+' / 900 mA',t('開機音序','Startup loop')+'    '+sequence(k))
  if(issues.length)lines.push(...issues.map(p=>t(...p)))
  lines.push('',demo)
  download('PATCH-'+(k.id||'P01')+'-'+t('報價','quote')+'.txt',new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}))
}
function update(){
  const {total,slots,ma,issues}=estimate(kit)
  kit.total=total
  $('#color').textContent=t(...names[kit.finish])
  $('#photo').alt='PATCH P–01 · '+config(kit)
  for(const b of all('[data-finish]'))b.setAttribute('aria-pressed',String(b.dataset.finish===kit.finish))
  for(const b of all('[data-module]'))b.setAttribute('aria-pressed',String(kit[b.dataset.module]))
  $('#slots').textContent=slots+' / 5'
  $('#power').textContent=ma+' / 900 mA'
  $('#price').textContent=money(total)
  $('#issues').textContent=issues.map(a=>t(...a)).join(' ')
  $('#discard').hidden=!editing
  $('#editing').textContent=editing?(stale?t('這份訂單已有變動，請放棄修改後重新開啟。','Order changed. Discard changes and reopen the order.'):t('正在修改 ','Editing ')+editing.id):''
  $('#quote span').textContent=editing?t('核對修改','Review edits'):t('查看報價','Review kit')
  if(sheet.open&&!transaction)review()
}
for(const [id,channels] of Object.entries(finishes)){
  const b=el('button',$('#colors'))
  b.dataset.finish=id
  b.ariaLabel=b.title=t(...names[id])
  b.style.setProperty('--swatch','rgb('+channels.map(c=>Math.round(c*255)).join(',')+')')
  el('i',b)
  b.onclick=()=>{
    if(kit.finish===id)return
    kit.finish=id;changed();update();music.refresh()
  }
}
for(const id of parts){
  const {price,slots,ma,detail}=modules[id]
  const b=el('button',$('#options'))
  b.dataset.module=id
  icon(id,b);el('span',b,label(id))
  el('small',b,'+ '+money(price))
  icon('tick',el('i',b))
  b.onclick=()=>{
    music.stop();kit[id]=!kit[id];changed();update();music.refresh()
  }
  const item=el('article',$('#catalog'))
  icon(id,item)
  el('h3',item,label(id))
  el('p',item,t(...detail))
  el('div',item,slots+t(' 槽',slots===1?' slot':' slots')+' · '+ma+' mA','stats')
  el('strong',item,money(price))
}
function review(){
  const k=transaction?.order||kit
  const operation=transaction?.action||(editing?'revise':'place')
  const {ma,slots,issues,total}=estimate(k)
  const lines=$('#review')
  lines.replaceChildren()
  $('#sheet-title').textContent=transaction?actionNames[operation]:t('P–01 配備報價','P–01 kit quote')
  el('p',lines,(transaction?k.id:editing?.id||'P–01')+' · '+t('1 台','1 unit')+' · '+sequence(k))
  function row(name,value,cls=''){
    const r=el('div',lines,'','row '+cls)
    el('span',r,name);el('b',r,value)
  }
  if(!staff()||!transaction){
    for(const [name,price] of quoteLines(k))row(name,price)
    row(t('總計','Total'),money(total),'grand')
  }else el('p',lines,config(k))
  el('p',lines,slots+t(' / 5 槽',' / 5 slots')+'  ·  '+ma+' / 900 mA')
  $('#limit').hidden=!!transaction
  if(!transaction){
    $('#budget').value=k.budget
    $('output[for=budget]').textContent=money(k.budget)
  }
  const conflict=transaction?.stale||(!transaction&&editing&&stale)
  $('#warnings').textContent=conflict?t('訂單狀態已變動，請重新開啟。','Order changed. Reopen it to continue.'):issues.map(p=>t(...p)).join(' ')
  $('#explain').textContent=operation==='cancel'?t('取消後無法復原。','Cancellation cannot be undone.'):
    transaction?t('這項操作會更新示範組裝進度。','This updates the simulated assembly stage.'):
    staff()?t('店員可在訂單區更新組裝進度。','Staff can update assembly in Orders.'):demo
  if(!actor)$('#explain').textContent=t('尚未連上訂單服務，仍可下載報價。','Ordering is offline. You can still download your quote.')
  submit.textContent=busy?t('處理中…','Saving…'):transaction?t('確認','Confirm')+' · '+actionNames[operation]:actionNames[operation]
  submit.hidden=!transaction&&staff()
  submit.disabled=busy||!actor||!!conflict||!!issues.length
  $('#save-quote').hidden=!!transaction
  $('#return').textContent=transaction?t('返回訂單','Back to orders'):t('返回選配','Back to kit')
  for(const node of [$('#close'),$('#return'),$('#budget')])node.disabled=busy
}
function open(order,action){
  music.stop()
  transaction=order?{order,action}:null
  $('#submit-error').textContent=''
  review();sheet.showModal();sheet.scrollTop=0
}
$('#close').onclick=$('#return').onclick=()=>sheet.close()
sheet.oncancel=e=>{if(busy)e.preventDefault()}
sheet.onclose=()=>{transaction=null}
$('#budget').oninput=e=>{
  kit.budget=Number(e.target.value);changed();update()
}
$('#save-quote').onclick=()=>saveQuote(kit)
$('#quote').onclick=()=>open()
$('#spec').onclick=()=>{open();$('#budget').focus()}
function load(o){
  editing=o?{id:o.id,revision:o.revision}:null
  stale=false
  kit=o?structuredClone(Object.fromEntries(fields.map(key=>[key,o[key]]))):starter()
  changed();music.load();update()
  $('#top').scrollIntoView()
  $('#colors button[aria-pressed=true]').focus({preventScroll:true})
}
$('#discard').onclick=()=>load()
$('#orders a[href="#top"]').onclick=e=>{if(editing){e.preventDefault();load()}}
function orders(state,viewer){
  actor=viewer
  heading.textContent=guest()?t('我的訂單','My orders'):t('組裝訂單','Assembly orders')
  const list=$('#list')
  list.replaceChildren()
  if(!state.orders.length)el('p',list,t('尚無訂單。選好配備後，從報價送出示範訂單。','No orders yet. Choose your modules and place an order from the quote.'))
  if(editing)stale=!state.orders.some(o=>o.id===editing.id&&o.revision===editing.revision)
  if(transaction)transaction.stale=!state.orders.some(o=>o.id===transaction.order.id&&o.revision===transaction.order.revision)
  for(const o of state.orders){
    const article=el('article',list)
    article.dataset.id=o.id
    const info=el('div',article)
    el('strong',info,o.id+'　'+t(...phases[o.stage]))
    el('p',info,config(o)+' · '+sequence(o)+(staff()?'':' · '+money(o.total)))
    const buttons=el('div',article,'','buttons')
    function button(id,name,fn,cls){
      const b=el('button',buttons,name,cls)
      b.dataset.action=id;b.onclick=fn
    }
    button('song',t('音序 ↓','Loop ↓'),()=>download(o.id+'.json',new Blob([JSON.stringify({
      instrument:'PATCH P–01',id:o.id,language:lang,kit:config(o),song:o.song},null,2)],{type:'application/json'})))
    if(!staff())button('quote',t('報價 ↓','Quote ↓'),()=>saveQuote(o))
    if(o.stage==='new'&&!staff()){
      button('edit',t('修改','Edit'),()=>load(o))
      button('cancel',t('取消','Cancel'),()=>open(o,'cancel'))
    }
    if(!guest()&&['new','building'].includes(o.stage)){
      const key=o.stage==='new'?'assemble':'complete'
      button(key,actionNames[key],()=>open(o,key),'advance')
    }
  }
  update()
  if(transaction&&sheet.open)review()
}
submit.onclick=async()=>{
  if(submit.disabled||busy)return
  const {action,order}=transaction||{action:editing?'revise':'place',order:editing}
  const payload=action==='place'?{...kit,requestId}:action==='revise'?{...kit,...editing}:{id:order.id,revision:order.revision}
  busy=true;review()
  $('#submit-error').textContent=$('#notice').textContent=''
  try{
    const next=await api.send(action,payload)
    const result=action==='place'?next.orders[0]:next.orders.find(o=>o.id===payload.id)
    if(action==='revise'||action==='place'){editing=null;stale=false;changed()}
    sheet.close()
    $('#notice').textContent=result.id+' · '+(action==='revise'?t('修改已儲存','Changes saved'):t(...phases[result.stage]))
    $('#orders').scrollIntoView()
    $('#notice').focus({preventScroll:true})
  }catch(error){$('#submit-error').textContent=error.message}
  finally{busy=false;update();if(sheet.open)review()}
}
update()
const api=connect('patch',orders)
