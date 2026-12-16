import {connect,lang} from '../client.mjs'
import {pieces,recipe,classic,gifts,goal,price,maxBoxes,validAlias,available} from './collection.mjs'
import {show} from './show.mjs'

const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const en=lang==='en',t=(zh,english)=>en?english:zh
if(en){
  for(const el of all('[data-en]'))el.textContent=el.dataset.en
  for(const el of all('[data-alt]'))el.alt=el.dataset.alt
  for(const el of all('[data-label]'))el.setAttribute('aria-label',el.dataset.label)
  document.title='BONBON | Six-piece chocolate gift box'
  const info='Choose six chocolates, see their fillings, and collect stamps for a two-piece gift.'
  const url=$('link[hreflang=en]').href
  $('link[rel=canonical]').href=url
  $('meta[name=description]').content=info
  const properties={title:document.title,description:info,url,locale:'en_US',image:url+'cover.webp','image:alt':'Six filled chocolates in a striped pink gift box'}
  for(const [key,value] of Object.entries(properties))$('meta[property="og:'+key+'"]').content=value
  const link=$('[data-language]')
  link.textContent='繁中';link.lang='zh-Hant';link.href='./'
  $('[data-portfolio]').href='/?lang=en'
}
const name=id=>t(...recipe(id).name)
const allergens=id=>t(...recipe(id).contains)
const allergy=t('過敏原','Allergens')
const art=(id,cut=false)=>'<img src="./'+(cut?'filling':'shell')+classic.indexOf(id)+'.webp" width="336" height="336" alt="">'
const money=n=>'NT$'+n.toLocaleString('en-US')
const token=()=>crypto.randomUUID()
const ref=({id,revision})=>({id,revision})
const when=timestamp=>new Intl.DateTimeFormat(en?'en-GB':'zh-TW',{timeZone:'Asia/Taipei',dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}).format(timestamp)
const kind={placed:t('待核對','Awaiting pickup'),complete:t('已完成','Completed'),cancelled:t('已取消','Cancelled'),issued:t('待領贈品','Gift ready'),collected:t('已領贈品','Gift collected')}
const findGift=r=>gifts.find(g=>g.id===r.gift)
const join=items=>items.join(t('、',', '))
const contains=box=>join([...new Set(box.flatMap(id=>allergens(id).split(t('、',', '))))])
const notes=t('同一製作環境接觸牛奶、大豆、堅果、小麥。','Made around milk, soy, nuts and wheat.')
const trial=t('僅供體驗，不扣款、不寄送、不實際取貨。請使用假名。','Demo only. No payment, delivery or actual pickup. Use a fictional name.')
const aliasRules=t('假名限 1 至 16 字，請用文字開頭，另可用數字、空格、底線或短線。','Use 1–16 characters starting with a letter. Digits, spaces, hyphens and underscores are allowed.')
const orderTitle=t('我的紀錄','My records')
const deskTitle=t('店端核對','Store desk')
const submitText=t('送出試訂','Place trial order'),saveText=t('儲存修改','Save changes')
const state={orders:[],rewards:[]}
const panel=$('#panel'),body=$('#content'),error=$('#error')
let actor=null,slot=-1,cut=true,editing=null,box=[...classic],qty=1,alias='',requestId=token()
let screen='',busy=false,filter='open'
const my=rows=>actor&&actor.role!=='staff'?rows.filter(row=>actor.role==='guest'||row.member===actor.id):[]
const stamps=()=>available(my(state.orders),my(state.rewards))
const progress=$('#progress')
const repaint=show(t,select)
document.documentElement.classList.add('boot')
$('#menu').innerHTML=pieces.map(p=>'<div>'+art(p.id)+'<h3>'+name(p.id)+'</h3><p>'+t(...p.inside)+'</p><p>'+allergy+' · '+allergens(p.id)+'</p></div>').join('')
$('#choices').innerHTML=pieces.map(p=>'<button data-flavor="'+p.id+'">'+art(p.id)+'<span>'+name(p.id)+'</span></button>').join('')
function paint(){
  repaint(box,slot,cut)
  if(slot===-1)return
  const p=recipe(box[slot])
  $('#step').textContent='0'+(slot+1)+' / 06'
  $('#taste').innerHTML='<h2>'+name(p.id)+'<em>✦ '+t(...p.fruit)+'</em></h2><p>'+t(...p.inside)+'</p><p class="contains">'+allergy+' · '+allergens(p.id)+'</p>'
  for(const b of all('[data-flavor]'))b.setAttribute('aria-pressed',String(b.dataset.flavor===p.id))
  $('#flip').textContent=cut?t('看外殼','Shell'):t('看內餡','Filling')
  $('#edit').hidden=!editing
  if(editing)$('#edit').textContent=t('修改中','Editing')+' · '+editing.id
}
function select(i,focus=true){
  const alreadyOpen=slot>=0
  slot=i;cut=true
  const open=i!==-1
  $('#boutique').classList.toggle('selecting',open)
  $('#story').hidden=open
  $('#picker').hidden=!open
  $('#flip').hidden=!open
  $('#hint').textContent=open?t('點另一格，接著選','Tap another spot'):t('點一顆，看看內餡','Tap a chocolate to see inside')
  paint()
  if(!focus)return
  if(!alreadyOpen||!open){
    $('#boutique').scrollIntoView({block:'start'})
    $(open?'[data-flavor][aria-pressed=true]':'#story .begin').focus({preventScroll:true})
  }
}
for(const link of all('.begin'))link.onclick=event=>{event.preventDefault();select(0)}
$('#next').onclick=()=>select((slot+1)%6)
$('#back').onclick=()=>select(-1)
$('#flip').onclick=()=>{cut=!cut;paint()}
$('#reset').onclick=()=>{box=[...classic];cut=true;paint()}
for(const b of all('[data-flavor]'))b.onclick=()=>{box[slot]=b.dataset.flavor;cut=true;paint()}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!panel.open&&slot!==-1)select(-1)
})

function sync(next,user){
  Object.assign(state,next);actor=user
  const staff=actor.role==='staff'
  for(const b of all('[data-desk]'))b.hidden=actor.role==='guest'
  const pending=rows=>rows.filter(o=>!o.sample&&['placed','issued'].includes(o.status)).length
  $('#count').textContent=pending(staff?state.orders:my(state.orders))+pending(staff?state.rewards:my(state.rewards))
  if(staff){
    for(const b of all('[data-orders]')){
      if(b.matches('nav button')){b.querySelector('span').textContent=deskTitle;b.setAttribute('aria-label',deskTitle)}
      else b.hidden=true
    }
    $('nav [data-desk]').hidden=true
    $('#balance').textContent=t('店員模式','Staff view')
    progress.textContent=t('店員可核對訂單與贈品。','Verify orders and gifts at the store desk.')
  }else{
    const n=stamps().length
    $('#balance').textContent=t('可用 '+n+' 章',n+' stamp'+(n===1?'':'s')+' available')
    $('#stamps').innerHTML=[0,1,2].map(k=>k<n?'<svg viewBox="0 0 80 80"><use href="#seal" width="80" height="80"/></svg>':'<i>0'+(k+1)+'</i>').join('')
    progress.textContent=n>=goal?t('已解鎖 '+Math.floor(n/goal)+' 份雙入贈品',Math.floor(n/goal)+' two-piece gift'+(n>=6?'s':'')+' unlocked'):t('再集 '+(goal-n)+' 章可兌換贈品', (goal-n)+' more stamp'+(n===2?'':'s')+' until your gift')
    $('[data-gifts]').textContent=n>=goal?t('挑選贈品','Choose gift'):t('預覽贈品','Preview gifts')
    if(actor.role==='demo')$('#trial').textContent=t('個人試玩已附三筆完成紀錄，無須消費即可試換。所有訂單與贈品皆為示範。','Your demo starts with three completed orders. Try a free redemption. All orders and gifts are simulated.')
  }
  if(!busy&&panel.open){
    if(screen==='records')records()
    else if(screen==='desk'&&!$('input:focus'))desk()
    else if(screen==='review'){$('#submitOrder')?.removeAttribute('disabled')}
  }
}
const api=connect('bonbon',sync)
api.ready.catch(()=>{progress.textContent=t('暫時無法連線。仍可選配與下載清單。','Offline. You can still build and download a box.')})

function open(mode,title,html,notice=''){
  screen=mode
  $('#heading').textContent=title
  error.textContent=''
  body.innerHTML=html
  if(notice){
    const note=document.createElement('p')
    note.className='notice';note.setAttribute('role','status');note.textContent=notice
    body.prepend(note)
  }
  if(!panel.open)panel.showModal()
  $('#close').focus({preventScroll:true})
  panel.scrollTop=0
}
function close(){
  if(!busy)panel.close()
}
$('#close').onclick=close
panel.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
panel.addEventListener('close',()=>{screen='';body.replaceChildren()})
function warn(reason){error.textContent=reason;error.scrollIntoView({block:'nearest'})}
const btn=(op,label,style='minor')=>'<button type="button" data-op="'+op+'" class="'+style+'">'+label+'</button>'
const deskLink=()=>actor&&actor.role!=='guest'?btn('desk',deskTitle+' →','link'):''
const grid=arr=>'<div class="list'+(arr.length===2?' duo':'')+'">'+arr.map((id,i)=>'<span>'+art(id)+(arr.length===6?i+1+' · ':'')+name(id)+'</span>').join('')+'</div><p class="note">'+allergy+' · '+contains(arr)+'</p>'
const amount=o=>o.qty+t(' 盒',' × 6')+' · '+money(o.total)
const listBtn=()=>btn('download',t('下載清單','Download list'),'link')
function download(o){
  const lines=['糖格 BONBON',t('六入夾心巧克力禮盒','Six-piece chocolate gift box'),o.id?o.id+' · '+kind[o.status]:t('自選清單','Custom selection'),
    o.alias?t('假名','Alias')+' · '+o.alias:'',amount(o),t('每盒 72 g，每顆約 12 g。','72 g per box, about 12 g per piece.'),t('每盒內容','In each box'),'',
    ...o.box.flatMap((id,i)=>[(i+1)+' · '+name(id),t(...recipe(id).inside),allergy+' · '+allergens(id),'']),
    notes,trial]
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url;a.download='BONBON-'+(o.id||'box')+(en?'-en':'-zh')+'.txt';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function review(){
  const staff=actor?.role==='staff'
  const action=staff?deskLink():'<button id="submitOrder" class="primary" '+(actor?'':'disabled')+'>'+(editing?saveText:submitText)+'</button>'
  open('review',editing?t('修改試訂','Edit order')+' · '+editing.id:t('我的六入禮盒','My six-piece box'),
    grid(box)+'<p class="aux">'+notes+'</p><div class="row">'+btn('flavors',t('調整口味','Edit flavors'),'link')+listBtn()+'</div>'+
    '<form id="checkout" novalidate><div class="row"><label for="units">'+t('盒數','Boxes')+' · 72 g</label><div id="qty">'+
    btn('less','−')+'<output id="units" aria-live="polite">'+qty+'</output>'+btn('more','+')+'</div></div>'+
    '<div class="row total"><span>'+t('合計','Total')+'</span><output id="cost" aria-live="polite"></output></div>'+
    (staff?'':'<label>'+t('取貨假名','Pickup alias')+'<input id="alias" autocomplete="off" maxlength="32" placeholder="'+t('例如 小莓','e.g. Coco')+'"><span class="aux">'+aliasRules+'</span></label>')+
    '<p class="note">'+(staff?t('店員可下載清單或核對訂單。','Staff can download lists or verify orders.'):trial)+'</p>'+
    '<div class="actions">'+action+(editing?btn('stopEdit',t('放棄修改','Discard changes')):'')+'</div></form>')
  if(!actor)warn(t('尚未連線，仍可下載清單。','Not connected yet. Downloads remain available.'))
  if(!staff){
    $('#alias').value=alias
    $('#alias').oninput=e=>{alias=e.target.value}
  }
  quantity(0)
}
function quantity(delta){
  qty=Math.max(1,Math.min(maxBoxes,qty+delta))
  $('#units').textContent=qty
  $('#cost').textContent=money(qty*price)
  for(const [key,label,disabled] of [['less',t('減一盒','Remove a box'),qty===1],['more',t('加一盒','Add a box'),qty===maxBoxes]]){
    const b=$('[data-op='+key+']')
    b.disabled=disabled;b.setAttribute('aria-label',label)
  }
}
function clearDraft(){
  box=[...classic];qty=1;alias='';requestId=token();editing=null
  select(-1,false)
}
$('#review').onclick=review

const openItem=o=>['placed','issued'].includes(o.status)
function entry(o,internal){
  const gift=!!o.gift
  const b=gift?findGift(o).box:o.box
  const title=gift?t(...findGift(o).name)+' · '+t('贈品','Gift'):o.alias+' · '+amount(o)
  const change=!internal&&!o.sample&&o.status==='placed'
  const codeLabel=t('取貨碼','Pickup code')
  const code=openItem(o)&&(!internal||o.sample||actor.role==='demo'||o.member===actor.id)?'<p class="code">'+codeLabel+'　'+o.code+'</p>':''
  const action=gift?t('確認領取','Confirm gift pickup'):t('完成訂單','Complete order')
  const demo=o.sample?t(' · 示範',' · Sample'):''
  const form=internal&&openItem(o)?'<form class="row submit"><label>'+t('核對六位碼','Verify six-digit code')+
    '<input name="code" autocomplete="off" inputmode="numeric" type="text" required pattern="[0-9]{6}" maxlength="6" placeholder="000000"></label>'+
    '<button class="primary" data-verify="'+(gift?'collect':'complete')+'">'+action+'</button></form>':''
  const controls=internal?'':(change?btn('revise',t('修改試訂','Edit order'))+btn('cancel',t('取消試訂','Cancel order'),'minor danger'):'')+(gift?'':listBtn())
  return '<article class="record'+(openItem(o)?'':' done')+'" data-record="'+o.id+'" data-revision="'+o.revision+'">'+
    '<div class="row"><span class="serial">'+o.id+demo+'</span><strong>'+kind[o.status]+'</strong></div>'+
    '<h3>'+title+'</h3><span class="aux">'+when(o.updated)+'</span><p>'+join(b.map(name))+'</p>'+
    '<details><summary>'+t('逐格內容與過敏原','Contents and allergens')+'</summary>'+grid(b)+'</details>'+code+
    (gift&&!internal?'<p class="note">'+t('使用印章','Stamps used')+' · '+join(o.stamps)+'</p>':'')+
    (controls?'<div class="actions">'+controls+'</div>':'')+form+'</article>'
}
const sorted=rows=>[...rows].sort((a,b)=>b.updated-a.updated)
function records(notice=''){
  if(actor?.role==='staff')return desk(notice)
  const items=sorted([...my(state.orders),...my(state.rewards)])
  const own=items.filter(o=>!o.sample),sample=items.filter(o=>o.sample)
  const none='<p>'+t('還沒有自己的試訂或兌換紀錄。','No personal orders or redemptions yet.')+'</p>'
  open('records',orderTitle,'<p class="note">'+t('店端核對前可改單或取消。時間為台北時間。','Edit or cancel before pickup. Times shown in Taipei time.')+'</p>'+
    '<div class="actions">'+btn('new',t('自選新禮盒','New box'))+btn('rewards',t('會員贈品','Member gifts'))+deskLink()+'</div>'+
    (own.length?own.map(o=>entry(o,false)).join(''):none)+
    (sample.length?'<details><summary>'+t('試玩紀錄','Demo history')+' ('+sample.length+')</summary>'+sample.map(o=>entry(o,false)).join('')+'</details>':''),
    notice)
}
function desk(notice=''){
  if(!actor||actor.role==='guest')return
  const rows=sorted([...state.orders,...state.rewards]).filter(o=>filter!=='open'||openItem(o))
  const intro=actor.role==='demo'?t('個人試玩模式。請輸入紀錄上的取貨碼，試著為訂單集章或核銷贈品。','Solo demo. Enter the code shown on a record to stamp an order or confirm a gift pickup.'):
    t('請向會員核對取貨碼。核對後不可改單或取消。','Ask the member for their pickup code. Confirmation is final.')
  open('desk',deskTitle,'<p>'+intro+'</p><p class="aux">'+t('僅為示範，不實際交貨。','Simulation only. No physical fulfillment.')+'</p>'+
    '<div class="actions">'+btn('filter',filter==='open'?t('顯示全部','Show all'):t('只看待核對','Pending only'))+
    (actor.role==='staff'?'':btn('records',t('返回我的紀錄','My records'),'link'))+'</div>'+
    (rows.length?rows.map(o=>entry(o,true)).join(''):'<p>'+t('沒有待核對的紀錄。','No pickups waiting.')+'</p>'),notice)
}
let preview=null,voiding=null
function rewards(){
  const credits=stamps()
  const eligible=credits.length>=goal
  open('preview',t('雙入贈品','Two-piece gifts'),'<p>'+t('可用 '+credits.length+' 章，每份需三章。','You have '+credits.length+' stamps. Each gift costs three.')+'</p>'+
    '<p class="aux">'+notes+'</p>'+gifts.map(g=>'<article><h3>'+t(...g.name)+' · 24 g</h3>'+grid(g.box)+
    (eligible?btn('preview-'+g.id,t('選這份','Choose this gift'),'primary'):'')+'</article>').join('')+
    (actor?.role==='staff'?deskLink():btn('records',orderTitle,'link')))
}
function giftConfirm(id){
  const g=gifts.find(item=>item.id===id)
  const credits=stamps().slice(0,goal)
  if(credits.length!==goal)return rewards()
  preview={gift:id,stamps:credits.map(o=>o.revision),requestId:token()}
  open('redeem',t('確認兌換','Review redemption'),'<h3>'+t(...g.name)+'</h3>'+grid(g.box)+
    '<p>'+t('將扣除三章，兌換後不可撤銷。','This will spend three stamps. Redemptions are final.')+'</p>'+
    '<p>'+join(credits.map(o=>o.id))+'</p><p class="aux">'+t('僅供試玩，不實際寄送。','Demo only. No shipping.')+
    '</p><div class="actions">'+btn('redeem',t('用三章兌換','Redeem 3 stamps'),'primary')+btn('rewards',t('重新選擇','Choose again'),'link')+'</div>')
}
function confirmCancel(o){
  voiding=ref(o)
  open('cancel',t('取消這筆試訂？','Cancel this order?'),'<h3>'+o.id+' · '+o.alias+' · '+amount(o)+'</h3>'+grid(o.box)+
    '<p>'+t('取消後不可復原，也不會集章。','This cannot be undone. Cancelled orders earn no stamps.')+
    '</p><div class="actions">'+btn('void',t('確認取消','Confirm cancellation'),'primary')+btn('records',t('保留試訂','Keep order'))+'</div>')
}
function replaceDraft(o){
  editing=ref(o);box=[...o.box];alias=o.alias;qty=o.qty
  close();select(0)
}
async function commit(action,payload,success){
  if(busy)return
  busy=true;error.textContent=''
  panel.setAttribute('aria-busy','true')
  const buttons=[...body.querySelectorAll('button:enabled,input:enabled'),$('#close')]
  buttons.forEach(el=>{el.disabled=true})
  try{
    await api.send(action,payload)
    success()
  }catch(err){
    warn(err.message)
    if(err.status===409){
      const b=document.createElement('button')
      b.textContent=t('重看紀錄','Review records');b.className='link'
      b.onclick=()=>screen==='desk'?desk():records()
      error.append(' ',b)
    }
  }finally{
    busy=false
    panel.removeAttribute('aria-busy')
    buttons.forEach(el=>{el.disabled=false})
  }
}
body.addEventListener('submit',e=>{
  e.preventDefault()
  if(busy||!actor)return
  if(e.target.id==='checkout'){
    if(actor.role==='staff')return
    const who=alias.trim()
    if(!validAlias(who)){
      warn(aliasRules);$('#alias').focus()
      return
    }
    const updatingOrder=!!editing
    const payload={...(editing||{requestId}),alias:who,box,qty,total:qty*price}
    commit(updatingOrder?'revise':'place',payload,()=>{
      clearDraft()
      records(updatingOrder?t('修改已儲存。','Changes saved.'):t('已收到試訂。請在店端核對六位碼後集章。','Trial order saved. Verify the code at the store desk to earn a stamp.'))
    })
  }else{
    const {record:id,revision}=e.target.closest('[data-record]').dataset
    const action=e.target.querySelector('[data-verify]').dataset.verify
    const code=e.target.elements.code.value
    commit(action,{id,revision,code},()=>desk(id+' · '+(action==='collect'?t('贈品已核銷。','Gift pickup confirmed.'):t('核對完成，會員已集一章。','Order complete. Member earned a stamp.'))))
  }
})
body.addEventListener('click',e=>{
  const b=e.target.closest('[data-op]')
  if(!b||busy)return
  const op=b.dataset.op
  const node=b.closest('[data-record]')
  const o=node&&state.orders.find(item=>item.id===node.dataset.record&&item.revision===node.dataset.revision)
  if(node&&!o)return records(t('訂單已變更，請重新確認。','Order updated. Review it again.'))
  if(op.startsWith('preview-'))return giftConfirm(op.slice(8))
  switch(op){
    case 'flavors':close();select(Math.max(0,slot));break
    case 'new':close();clearDraft();select(0);break
    case 'stopEdit':clearDraft();records();break
    case 'less':quantity(-1);break
    case 'more':quantity(1);break
    case 'download':download(o||{box,qty,total:qty*price,alias:validAlias(alias.trim())?alias.trim():''});break
    case 'records':records();break
    case 'rewards':rewards();break
    case 'desk':filter='open';desk();break
    case 'filter':filter=filter==='open'?'all':'open';desk();break
    case 'revise':replaceDraft(o);break
    case 'cancel':confirmCancel(o);break
    case 'void':commit('cancel',voiding,()=>{
      if(editing?.id===voiding.id)clearDraft()
      records(voiding.id+' · '+t('試訂已取消。','Order cancelled.'))
    });break
    case 'redeem':commit('redeem',preview,()=>records(t('已扣三章。請出示贈品取貨碼。','Three stamps spent. Show the gift pickup code.')));break
  }
})
for(const b of all('[data-gifts]'))b.onclick=rewards
for(const b of all('[data-orders]'))b.onclick=()=>records()
for(const b of all('[data-desk]'))b.onclick=()=>{filter='open';desk()}
