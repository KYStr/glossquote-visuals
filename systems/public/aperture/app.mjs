import {connect,lang} from '../client.mjs'
import {show} from './show.mjs'
import {options,fields,standard,price,validName,statuses,next} from './options.mjs'
const $=s=>document.querySelector(s)
const en=lang==='en',t=(zh,english)=>en?english:zh
if(en){
  for(const e of document.querySelectorAll('[data-en]'))e.textContent=e.dataset.en
  document.title='APERTURE | 35mm F1.4 manual prime lens'
  const description='Explore seven optical elements and eleven iris blades. Configure a mount, barrel finish and kit for a trial order.'
  $('meta[name="description"]').content=description
  $('meta[property="og:description"]').content=description
  $('meta[property="og:title"]').content=document.title
  $('meta[property="og:locale"]').content='en_US'
  $('meta[property="og:image:alt"]').content='35mm F1.4 black lens with violet and green coatings'
  $('link[rel=canonical]').href=$('link[hreflang=en]').href
  $('meta[property="og:url"]').content=$('link[hreflang=en]').href
  const link=$('[data-language]')
  link.textContent='繁中';link.lang='zh-Hant';link.href='./'
  $('[data-portfolio]').href='/?lang=en'
}
document.documentElement.classList.add('boot')
const shade=show(t)

const money=n=>'NT$'+n.toLocaleString('en-US')
const label=(f,value)=>t(...options[f].choices[value])
const line=spec=>fields.map(f=>label(f,spec[f])).join(' · ')
const form=$('#config'),panel=$('#panel'),content=$('#content'),checkout=$('#checkout')
const myTitle=t('我的訂單','My orders'),deskTitle=t('門市後台','Store desk')
const verbs={prepare:t('開始備貨','Start preparing'),ready:t('通知可取貨','Mark ready'),collect:t('確認取貨','Confirm pickup'),
  cancel:t('取消試訂','Cancel order'),revise:t('修改試訂','Edit order'),place:t('送出試訂','Submit trial order')}
const roleName={owner:t('負責人','Owner'),guest:t('顧客','Guest'),staff:t('店員','Staff'),demo:t('個人試用','Personal demo')}
const idKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const date=stamp=>new Intl.DateTimeFormat(en?'en-GB':'zh-TW',{timeZone:'Asia/Taipei',dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}).format(stamp)
let actor,orders=[],spec={...standard},editing=null,requestId=idKey(),busy=false,mode='',shopFilter='',outstandingOnly=false
const mine=()=>orders.filter(o=>!o.sample&&(actor.role==='guest'||o.buyer===actor.id))
const record=id=>orders.find(o=>o.id===id)
const identity=o=>({id:o.id,revision:o.revision})
const actionBtn=(action,text,style='lineBtn')=>'<button type="button" data-op="'+action+'" class="'+style+'">'+text+'</button>'
const nameCheck=t('假名限 1 至 20 字，須以文字開頭，可用數字、空格、底線和短線。','Use 1–20 letters, digits, spaces, hyphens or underscores. Start with a letter.')
$('#close').setAttribute('aria-label',t('關閉','Close'))
for(const button of document.querySelectorAll('[data-orders]'))button.setAttribute('aria-label',myTitle)
$('#fields').innerHTML=fields.map(f=>{
  const {label:title,choices}=options[f]
  return '<fieldset><legend>'+t(...title)+'</legend><div class="choices">'+Object.entries(choices).map(([value,info])=>
    '<label class="choice"><input type="radio" name="'+f+'" value="'+value+'"><em>'+
    (f==='finish'?'<i class="finish-dot '+value+'"></i>':'')+label(f,value)+'</em>'+
    (f==='shop'?'':'<small>'+(info[2]?'+'+money(info[2]):t('已含','Included'))+'</small>')+'</label>').join('')+'</div></fieldset>'
}).join('')
function refreshConfig(){
  for(const f of fields)form.elements.namedItem(f).value=spec[f]
  $('#price').textContent=money(price(spec))
  $('#summary').textContent='35mm F1.4　/　'+label('mount',spec.mount)+'　/　'+label('finish',spec.finish)
  $('#product').src=spec.finish==='silver'?'./silver.webp':'./onyx.webp'
  $('#product').alt='APERTURE 35mm F1.4 · '+label('finish',spec.finish)
  $('#finishName').textContent=label('finish',spec.finish)
  for(const el of document.querySelectorAll('[data-tone]'))el.setAttribute('aria-pressed',String(el.dataset.tone===spec.finish))
  shade(spec.finish)
  $('#editNote').hidden=!editing
  $('#editNote').innerHTML=editing?t('修改中 ','Editing ')+editing.id+'<button type="button" id="stopEditing">'+t('放棄修改','Discard changes')+'</button>':''
  checkout.querySelector('span').textContent=actor?.role==='staff'?deskTitle:editing?t('核對修改','Review changes'):t('核對試訂','Review order')
}
function clearEdit(){
  editing=null;requestId=idKey();spec={...standard};refreshConfig()
}
form.addEventListener('change',event=>{
  const el=event.target
  if(el.type==='radio'){spec[el.name]=el.value;refreshConfig()}
})
$('#editNote').onclick=e=>{if(e.target.id==='stopEditing')clearEdit()}
for(const button of document.querySelectorAll('[data-tone]'))button.onclick=()=>{spec.finish=button.dataset.tone;refreshConfig()}
refreshConfig()
function save(o){
  const selection=o?.options??spec
  const receipt=['APERTURE   /   35mm F1.4 ASPH.',t('全片幅手動定焦鏡','Full-frame manual prime'),'']
  if(o){
    receipt.push(o.id+'  /  '+o.nickname,t(...statuses[o.status]),date(o.updated)+'  UTC+8')
    if(!['cancelled','collected'].includes(o.status))receipt.push(t('取貨碼 ','Pickup code ')+o.code)
    receipt.push('')
  }
  receipt.push(...[...$('#specs dl').children].map(div=>div.firstElementChild.textContent+'   '+div.lastElementChild.textContent),'',
    ...fields.map(f=>t(...options[f].label)+'   '+label(f,selection[f])),money(o?.total??price(selection)),'',
    t('僅供試訂展示，不扣款、不提供實際取貨。','Trial only. No charge or actual pickup.'))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+receipt.join('\r\n')+'\r\n'],{type:'text/plain;charset=utf-8'}))
  a.download=(o?.id??'APERTURE-35mm')+(en?'-en':'-zh-Hant')+'.txt'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
$('#download').onclick=()=>save()
function open(kind,title,html){
  mode=kind
  $('#panelTitle').textContent=title
  $('#alert').textContent=''
  content.innerHTML=html
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
  $('#close').focus({preventScroll:true})
}
$('#close').onclick=()=>{if(!busy)panel.close()}
panel.oncancel=e=>{if(busy)e.preventDefault()}
panel.onclose=()=>{mode='';content.replaceChildren()}
function orderCard(o,desk){
  const {id,status,options:selection,nickname}=o
  const statusLabel=t(...statuses[status])
  const nextAction=next[status]
  const code=(!desk||o.sample||actor.role==='demo')&&o.code&&nextAction?
    '<p>'+t('取貨碼 ','Pickup code ')+'<b data-code>'+o.code+'</b></p>':''
  let buttons=''
  if(desk){
    if(nextAction)buttons+=actionBtn(nextAction,verbs[nextAction],'cta')
  }else{
    if(status==='placed')buttons+=actionBtn('revise',verbs.revise)+actionBtn('cancel',verbs.cancel)
    buttons+=actionBtn('receipt',t('下載憑證','Save receipt'),'cta')
  }
  return '<article data-id="'+id+'"><div class="pair"><strong>'+id+'　'+nickname+'</strong><mark>'+statusLabel+'</mark></div>'+
    '<p>'+line(selection)+'</p><div class="pair"><small>'+date(o.updated)+' UTC+8</small>'+
    (desk?'':'<b>'+money(o.total)+'</b>')+'</div>'+code+(buttons?'<div class="actions">'+buttons+'</div>':'')+'</article>'
}
function list(desk=false,note=''){
  if(!actor||busy)return
  if(desk&&actor.role==='guest'||!desk&&actor.role==='staff')return
  const list=desk?orders.filter(o=>(!shopFilter||o.options.shop===shopFilter)&&(!outstandingOnly||next[o.status])):mine()
  const filters=desk?'<div class="filters"><label>'+t('門市','Store')+'<select id="store"><option value="">'+t('全部門市','All stores')+
    '</option>'+Object.keys(options.shop.choices).map(id=>'<option value="'+id+'" '+(shopFilter===id?'selected':'')+'>'+label('shop',id)+'</option>').join('')+
    '</select></label><button type="button" class="lineBtn" data-op="filter" aria-pressed="'+outstandingOnly+'">'+
    (outstandingOnly?t('顯示全部','Show all'):t('只看待辦','Open orders'))+'</button></div>':''
  const helper=desk?t('依序備貨、標記可取貨，再向顧客核對六位取貨碼。','Prepare the order, mark it ready, then verify the six-digit code.'):
    t('門市備貨前可以修改或取消。憑取貨碼完成門市試取。','Edit or cancel before preparation starts. Show your code at the store.')
  const empty='<p>'+t('目前沒有符合的訂單。','No matching orders.')+'</p>'+(desk?'':actionBtn('build',t('開始選配','Configure lens'),'cta'))
  const trial=actor.role==='demo'?'<div class="actions">'+actionBtn(desk?'orders':'desk',desk?myTitle:deskTitle)+'</div>':''
  const body='<small>'+roleName[actor.role]+'</small>'+(note?'<p class="success" role="status">'+note+'</p>':'')+'<p>'+helper+'</p>'+
    filters+(list.length?list.map(o=>orderCard(o,desk)).join(''):empty)+trial
  const stay=panel.open&&mode===(desk?'desk':'orders')
  const y=stay?panel.scrollTop:0
  open(desk?'desk':'orders',desk?deskTitle:myTitle,body)
  if(y)panel.scrollTop=y
}
function review(){
  if(!actor||busy)return
  if(actor.role==='staff')return list(true)
  const action=editing?'revise':'place'
  const draft={options:{...spec},...(editing?identity(editing):{requestId})}
  const summary='<p>'+line(spec)+'</p><div class="subtotal">'+t('試訂總額','Trial total')+'<strong>'+money(price(spec))+'</strong></div>'
  open('review',editing?verbs.revise:t('核對試訂','Review order'),'<form id="review">'+summary+
    '<label>'+t('取貨假名','Pickup alias')+'<input id="alias" type="text" maxlength="20" required autocomplete="off" placeholder="Mika"></label>'+
    '<small>'+nameCheck+'</small><p>'+t('門市開始備貨前可修改或取消。僅供體驗，不扣款。','Changes are possible until preparation begins. Trial only. No charges.')+'</p>'+
    '<div class="actions">'+actionBtn('back',t('返回選配','Go back'))+'<button class="cta">'+(editing?t('儲存修改','Save changes'):verbs.place)+'</button></div></form>')
  $('#alias').value=editing?.nickname||''
  $('#alias').focus()
  $('#review').onsubmit=e=>{
    e.preventDefault()
    const nickname=$('#alias').value.trim()
    if(!validName(nickname)){$('#alert').textContent=nameCheck;$('#alias').focus();return}
    submit(action,{...draft,nickname},false)
  }
}
form.onsubmit=e=>{e.preventDefault();review()}
function confirm(action,o){
  const desk=action!=='cancel'
  const needsCode=action==='collect'
  const payload=identity(o)
  const hint=action==='cancel'?t('取消後無法復原。','Cancellation is permanent.'):action==='prepare'?
    t('開始備貨後，顧客將無法修改或取消。','This locks the customer’s configuration.'):
    action==='ready'?t('確認鏡頭、卡口與配件都已備妥。','Check the lens, mount and accessories are packed.'):t('核對顧客出示的六位取貨碼。','Check the customer’s six-digit pickup code.')
  const input=needsCode?'<label>'+t('取貨碼','Pickup code')+'<input id="pin" type="text" required pattern="[0-9]{6}" maxlength="6" inputmode="numeric" autocomplete="off"></label>':''
  open('confirm',verbs[action],'<form id="confirm"><b>'+o.id+'　'+o.nickname+'</b><p>'+line(o.options)+'</p><p>'+hint+'</p>'+input+
    '<div class="actions">'+actionBtn(desk?'desk':'orders',t('返回','Back'))+'<button class="cta">'+verbs[action]+'</button></div></form>')
  if(needsCode)$('#pin').focus()
  $('#confirm').onsubmit=e=>{
    e.preventDefault()
    if(needsCode)payload.code=$('#pin').value
    submit(action,payload,desk)
  }
}
async function submit(action,payload,desk){
  if(busy)return
  busy=true
  const buttons=Array.from(panel.querySelectorAll('button'))
  for(const button of buttons)button.disabled=true
  $('#alert').textContent=''
  try{
    await api.send(action,payload)
    if(action==='place'||action==='revise'){
      requestId=idKey()
      editing=null;refreshConfig()
    }else if(action==='cancel'&&editing?.id===payload.id)clearEdit()
    busy=false
    list(desk,action==='place'?t('試訂已收到。','Order received.'):t('訂單已更新。','Order updated.'))
  }catch(error){
    $('#alert').textContent=error.message
    $('#alert').scrollIntoView({block:'nearest'})
  }finally{busy=false;for(const button of buttons)button.disabled=false}
}
function toConfig(){
  panel.close()
  $('#build').scrollIntoView()
  $('#fields input:checked').focus({preventScroll:true})
}
content.onchange=e=>{if(e.target.id==='store'){shopFilter=e.target.value;list(true);$('#store').focus()}}
content.onclick=e=>{
  const button=e.target.closest('button[data-op]')
  if(!button||busy)return
  const op=button.dataset.op
  if(op==='desk'||op==='orders')return list(op==='desk')
  if(op==='filter'){outstandingOnly=!outstandingOnly;list(true);return}
  if(op==='back'||op==='build')return toConfig()
  const order=record(button.closest('article')?.dataset.id)
  if(!order)return
  if(op==='receipt')return save(order)
  if(op==='revise'){
    editing={...order}
    spec={...order.options}
    refreshConfig();toConfig();return
  }
  confirm(op,order)
}
for(const button of document.querySelectorAll('[data-desk],[data-orders]')){
  button.disabled=true
  button.onclick=()=>list(button.hasAttribute('data-desk'))
}
const api=connect('aperture',(state,user)=>{
  actor=user;orders=state.orders
  $('#count').textContent=String(mine().length)
  for(const button of document.querySelectorAll('[data-desk],[data-orders]')){
    button.hidden=button.hasAttribute('data-desk')?actor.role==='guest':actor.role==='staff'
    button.disabled=false
  }
  document.body.dataset.role=actor.role
  checkout.disabled=false
  if(actor.role==='staff')checkout.querySelector('span').textContent=deskTitle
  if(panel.open&&!busy&&['desk','orders'].includes(mode))list(mode==='desk')
})
