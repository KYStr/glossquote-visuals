import {lang,connect} from '../client.mjs'
import {films,dates,venues,shows,findShow,tariffs,types,statuses,active,time,seats,clash,chooseShow} from './programme.mjs'
import {projection} from './projector.mjs'
import {itinerary,byTime,money} from './card.mjs'

const $=s=>document.querySelector(s)
const all=s=>[...document.querySelectorAll(s)]
const en=lang==='en'
const t=(zh,english)=>en?english:zh
if(en){
  for(const node of all('[data-en]'))node.textContent=node.dataset.en
  document.title='STILLROOM | Harbour Film Festival & Short Film Archive'
  $('meta[property="og:title"]').content=document.title
  $('meta[property="og:locale"]').content='en_US'
  const description='Scrub through Last Train, Rain Port and First Sun. Explore experimental shorts, choose showtimes and download a festival itinerary.'
  $('meta[name=description]').content=description
  $('meta[property="og:description"]').content=description
  $('meta[property="og:image:alt"]').content='A passenger in red on the last train on a rainy night'
  const canonical=$('link[hreflang=en]').href
  $('link[rel=canonical]').href=canonical
  $('meta[property="og:url"]').content=canonical
  $('meta[property="og:image"]').content=canonical+'cover.webp'
  const language=$('[data-language]')
  language.href='./'
  language.textContent='繁中'
  language.lang='zh-Hant'
  $('[data-portfolio]').href='/?lang=en'
}
const announce=(node,text)=>{node.title=text;node.setAttribute('aria-label',text)}
const planTitle=t('我的行程','My plan')
const deskTitle=t('驗票後台','Ticket desk')
const indexTitle=t('影片索引','Film index')
announce($('[data-index]'),indexTitle)
announce($('#dismiss'),t('關閉','Close'))
const panel=$('#panel'),content=$('#content'),heading=$('#heading'),alert=$('#alert')
const theme=$('#theme'),day=$('#day'),slot=$('#slot'),saved=$('#saved')
const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`
const title=i=>t(...films[i].title)
const names=i=>`${title(i)}　${films[i].length} min`
const showName=s=>[t(...dates[s.day]),time(s),t(...venues[s.venue])].join('　')
const stamp=i=>`<button class="stamp" data-save="${i}">${icon('book')}</button>`
const chip=(data,label,chosen)=>`<button ${data} aria-pressed="${chosen}">${label}</button>`
const option=(label,value)=>`<option value="${value}">${label}</option>`
const info=i=>`<img src="./${films[i].image}.webp" style="object-position:${films[i].focus*100}% center" alt=""><div class="info"><h3>${title(i)}</h3><small>${films[i].format} · ${films[i].length} MIN · ${t(...films[i].director)}</small></div>`
const ref=o=>({id:o.id,revision:o.revision})
const record=id=>state.orders.find(o=>o.id===id)
const staff=()=>actor?.role==='staff'
const mine=()=>!actor||staff()?[]:state.orders.filter(o=>!o.sample&&(actor.role==='guest'||o.buyer===actor.id))
const shelf=()=>state.shelves.find(x=>actor?.role==='guest'||x.buyer===actor?.id)
const pinned=i=>shelf()?.films.includes(i)??false
const remaining=(s,edit)=>state.available
  ? state.available[s.id]+(edit?.show===s.id&&active(edit)?edit.qty:0)
  : seats(state.orders,s,edit?.id)
const clashWith=(s,edit)=>clash(mine(),s,edit?.id)
const selectLabel=t('選票','Tickets')
const demo=t('僅供試訂，不收款。驗票前可改票或取消。','Trial only. No payment. Edit or cancel until verification.')
const viewAll=`<button class="secondary" data-browse>${t('瀏覽放映時刻','Browse showtimes')} ${icon('go')}</button>`
let state={orders:[],shelves:[]},actor,mode='',draft,busy=false,noticeTimer,deskShow='',deskStatus=''
function notice(text) {
  clearTimeout(noticeTimer)
  $('#notice').textContent=text
  noticeTimer=setTimeout(()=>{$('#notice').textContent=''},3000)
}
function displaySaves(){
  for(const el of all('[data-save]')){
    const i=+el.dataset.save
    el.hidden=staff()
    el.setAttribute('aria-pressed',String(pinned(i)))
    announce(el,(pinned(i)?t('取消收藏','Unsave'):t('收藏','Save'))+' · '+title(i))
  }
}
document.documentElement.classList.add('ready')
const screen=projection(t,i=>{
  $('.caption [data-save]').dataset.save=i
  displaySaves()
})
function reset(){
  theme.value=day.value=slot.value=''
  saved.checked=false
  archive()
}
theme.insertAdjacentHTML('beforeend',films.map((f,i)=>option(t(...f.theme),i)).join(''))
day.insertAdjacentHTML('beforeend',dates.map((d,i)=>option(t(...d),i)).join(''))
for(const standard of [theme,day,slot,saved])standard.onchange=archive
function filteredShows(){
  return shows.filter(s=>(!theme.value||s.film===+theme.value)&&(!day.value||s.day===+day.value)&&
    (!slot.value||(slot.value==='late')===(s.start>=1080))&&(!saved.checked||pinned(s.film)))
}
function availability(s,edit){
  if(!actor)return t('查詢中','Checking…')
  const count=remaining(s,edit),other=clashWith(s,edit)
  if(other)return other.show===s.id?t('已在行程','In plan'):t('衝堂','Clash')+' · '+title(findShow(other.show).film)
  return count?t('剩 '+count+' 席',count+' left'):t('已額滿','Sold out')
}
function archive(){
  const rows=filteredShows()
  const empty=`<div class="empty"><p>${t('沒有符合條件的場次。請調整日期、時段或收藏條件。','No matching screenings. Change the dates, times or saved filter.')}</p><button data-reset>${t('清除條件','Clear filters')}</button></div>`
  $('#posters').innerHTML=films.map((f,i)=>rows.some(s=>s.film===i)?`
    <article class="poster">
     <div class="print">
      <img src="./${f.image}.webp" alt="" style="object-position:${f.focus*100}% center">
      <div class="row"><span class="indexNo">0${i+1}</span>${stamp(i)}</div>
      <button class="watch" data-watch="${i}" aria-label="${t('觀看預告','Preview')} ${title(i)}"><strong>${f.title[1].toUpperCase()}</strong>${icon('play')}</button>
     </div>
     <h3>${title(i)}</h3>
     <span class="subline">${t(...f.theme)}　/　${f.format}　/　${f.length} MIN</span>
     <span>${t('導演','Dir.')}　${t(...f.director)}</span>
     <p>${t(...f.synopsis)}</p>
     <button class="secondary" data-film="${i}">${staff()?deskTitle:t('選擇場次','Choose screening')} ${icon('go')}</button>
    </article>`:'').join('')||empty
  $('#schedule').innerHTML=rows.map(s=>{
    const other=clashWith(s)
    return `<div class="showRow">
      <span>${t(...dates[s.day])}</span><time>${time(s)}</time>
      <button class="watch" data-watch="${s.film}">${icon('play')} ${title(s.film)}</button>
      <span>${t(...venues[s.venue])}</span>
      <span class="availability ${other?'warn':''}">${availability(s)}</span>
      <button class="secondary" data-show="${s.id}">${staff()?deskTitle:other?planTitle:remaining(s)?selectLabel:t('其他場次','Other times')}</button>
     </div>`
  }).join('')||empty
  displaySaves()
}

function open(next,label,html,focus=true){
  const before=panel.scrollTop
  const from=panel.open&&content.contains(document.activeElement)?document.activeElement:null
  const match=from?.getAttributeNames().find(k=>k.startsWith('data-'))
  mode=next
  heading.textContent=label
  content.innerHTML=html
  alert.textContent=''
  displaySaves()
  if(!panel.open){
    panel.showModal()
    screen.update()
  }
  const replacement=match&&[...content.querySelectorAll('['+match+']')].find(n=>n.getAttribute(match)===from.getAttribute(match))
  if(!focus&&replacement)replacement.focus({preventScroll:true})
  else if(focus||from)heading.focus({preventScroll:true})
  panel.scrollTop=focus?0:before
}
function close(){
  if(busy)return
  panel.close()
  mode=''
}
$('#dismiss').onclick=close
panel.oncancel=e=>{if(busy)e.preventDefault();else mode=''}
function index(focus=true){
  open('index',indexTitle,films.map((f,i)=>`<section class="stack">
    <div class="row">${info(i)}${stamp(i)}</div>
    <p>${t(...f.synopsis)}</p>
    <div class="actions"><button class="secondary" data-watch="${i}">${icon('play')} 00:${i}0　${t('看片段','Preview')}</button>
    <button class="primary" data-film="${i}">${staff()?deskTitle:selectLabel}</button></div>
   </section>`).join('')+`<button data-archive>${t('前往海報牆','View poster wall')} ${icon('go')}</button>`,focus)
}
function go(where){
  close()
  const section=$(where)
  section.tabIndex=-1
  section.focus({preventScroll:true})
  section.scrollIntoView({block:'start'})
}
function receipt(o,desk=false){
  const s=findShow(o.show),showCode=!desk||o.sample
  return `<article class="receipt" data-record="${o.id}">
    <div class="row"><b class="stampText">${o.id} ${o.sample?t('範例','Sample'):''}</b><b>${t(...statuses[o.status])}</b></div>
    <div class="row">${info(s.film)}</div>
    <b>${showName(s)}</b>
    <p>${t(...types[o.type])} × ${o.qty}${desk?'':'　'+money(o.total)}</p>
    ${showCode&&active(o)?`<p>${t('驗票碼','Ticket code')}　<strong data-code>${o.code}</strong></p>`:''}
    ${!desk&&o.status==='booked'?`<div class="actions">
      <button class="secondary" data-edit="${o.id}">${t('改票','Edit')}</button>
      <button class="secondary" data-cancel="${o.id}">${t('取消預約','Cancel booking')}</button>
    </div>`:''}
    ${desk&&o.status==='booked'?`<form class="stack" data-verify="${o.id}" data-revision="${o.revision}">
      <label class="field">${t('觀眾出示的六位碼','Six-digit code on ticket')}<input class="code" name="code" required maxlength="6" pattern="[0-9]{6}" inputmode="numeric" autocomplete="off"></label>
      <button class="primary">${t('驗票','Verify')}</button>
    </form>`:''}
    ${desk&&o.status==='verified'?`<button class="primary" data-admit="${o.id}" data-revision="${o.revision}">${t('標記入場','Mark admitted')}</button>`:''}
   </article>`
}
function plan(message='',focus=true){
  if(staff())return desk()
  const my=mine(),tickets=my.filter(active).sort(byTime)
  const savedFilms=shelf()?.films??[]
  open('plan',planTitle,`${message?`<b class="flag" role="status">${message}</b>`:''}
   ${tickets.length?`<div class="row"><b>${t('共 '+tickets.length+' 場',tickets.length+' screening(s)')}　${money(tickets.reduce((sum,o)=>sum+o.total,0))}</b>
    <button class="primary" data-download>${t('下載行程卡','Download plan')}</button></div>
    <p>${demo}</p>${tickets.map(o=>receipt(o)).join('')}`:`<p>${t('還沒有預約。選場次時會自動檢查衝堂。','No bookings yet. We check for overlaps when you choose a screening.')}</p>`}
   ${viewAll}
   <h3>${t('收藏片單','Saved films')}</h3>
   ${savedFilms.map(i=>`<div class="row">${info(i)}<button class="secondary" data-film="${i}">${selectLabel}</button>${stamp(i)}</div>`).join('')||`<p>${t('點選海報上的書籤即可收藏。','Use the bookmark on a poster to save a film.')}</p>`}
   ${my.some(o=>!active(o))?`<details><summary>${t('取消紀錄','Cancelled bookings')}</summary>${my.filter(o=>!active(o)).map(o=>receipt(o)).join('')}</details>`:''}`,focus)
}
function download(){
  const blob=new Blob([itinerary(mine(),lang)],{type:'text/html;charset=utf-8'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download='stillroom-'+lang+'.html'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

function desk(message='',focus=true){
  const orders=state.orders.filter(o=>(!deskShow||o.show===deskShow)&&(!deskStatus||o.status===deskStatus))
  open('desk',deskTitle,`<div class="row">
    <select data-room aria-label="${t('場次','Screening')}">${option(t('所有場次','All screenings'),'')}${shows.map(s=>option(t(...dates[s.day])+' '+time(s)+' · '+title(s.film),s.id)).join('')}</select>
    <select data-status-filter aria-label="${t('狀態','Status')}">${option(t('所有狀態','All statuses'),'')}${Object.entries(statuses).map(([k,v])=>option(t(...v),k)).join('')}</select></div>
    ${message?`<b class="flag" role="status">${message}</b>`:''}
    <p>${t('核對場次及票種，輸入行程卡上的驗票碼，再標記整筆入場。範例票已附碼。','Check the screening and ticket type. Verify the code on the plan, then admit the group. Sample codes are provided.')}</p>
    ${orders.map(o=>receipt(o,true)).join('')||`<p>${t('沒有符合條件的票券。','No tickets for this filter.')}</p>`}`,focus)
  $('[data-room]').value=deskShow
  $('[data-status-filter]').value=deskStatus
  $('[data-room]').onchange=e=>{deskShow=e.target.value;desk('',false)}
  $('[data-status-filter]').onchange=e=>{deskStatus=e.target.value;desk('',false)}
}
const editable=()=>!draft.edit||(record(draft.edit.id)?.revision===draft.edit.revision&&record(draft.edit.id).status==='booked')
const free=(s,edit)=>clashWith(s,edit)?0:remaining(s,edit)
function book(film,requested,edit,filtered=false){
  if(staff()){deskShow=requested??'';desk();return}
  const scope=filtered?filteredShows().filter(s=>s.film===film).map(s=>s.id):[]
  const qty=edit?.qty??1
  const show=chooseShow(film,requested,scope,qty,s=>free(s,edit))
  draft={film,scope,show,type:edit?.type??'standard',qty,edit,requestId:crypto.randomUUID()}
  choices()
}
function choices(focus=true){
  if(!editable()){plan(t('票券已更新，請重新核對。','This ticket changed. Review your plan.'));return}
  const {film,scope,type,qty,edit}=draft
  if(!draft.show||free(findShow(draft.show),edit)<=0){
    draft.show=chooseShow(film,null,scope,qty,s=>free(s,edit))
  }
  const {show}=draft
  const expanded=show&&scope.length&&!scope.includes(show)
  const low=show&&remaining(findShow(show),edit)<qty
  const unchanged=edit&&edit.show===show&&edit.type===type&&edit.qty===qty
  const selection=shows.filter(s=>s.film===film).map(s=>{
    const issue=clashWith(s,edit)||!remaining(s,edit)
    return `<button data-pick="${s.id}" aria-pressed="${s.id===show}" ${issue?'disabled':''}>
      <span>${t(...dates[s.day])}　<strong>${time(s)}</strong></span>
      <small>${t(...venues[s.venue])}</small><span class="${issue?'warn':''}">${availability(s,edit)}</span>
     </button>`
  }).join('')
  open('choices',edit?t('改票','Edit ticket'):t('選擇場次與票券','Choose tickets'),`
   ${edit?`<p>${edit.id} · ${title(findShow(edit.show).film)} · ${showName(findShow(edit.show))}</p>
    <label class="field">${t('影片','Film')}<select data-switch>${films.map((_,i)=>option(title(i),i)).join('')}</select></label>`:
    `<div class="row">${info(film)}${stamp(film)}</div>`}
   ${expanded?`<p class="flag">${t('篩選內沒有合適場次，已列出其他時段。','No suitable shows match your filters. Other times are shown below.')}</p>`:''}
   <div class="options">${selection}</div>
   <div class="choices">${Object.keys(types).map(k=>chip('data-type="'+k+'"',t(...types[k])+' '+money(tariffs[k]),k===type)).join('')}</div>
   <div class="choices" role="group" aria-label="${t('張數','Quantity')}">${[1,2,3,4].map(n=>chip('data-qty="'+n+'"',n+t(' 張',n===1?' seat':' seats'),qty===n)).join('')}</div>
   <div class="row summary"><span>${t(...types[type])}　${money(tariffs[type])} × ${qty}</span>${money(tariffs[type]*qty)}</div>
   ${!show||low?`<p class="warn" role="alert">${!show?t('目前沒有可選場次，請查看行程或選擇其他影片。','No available screenings. Check your plan or choose another film.'):t('餘票不足，請減少張數或改場。','Not enough seats. Reduce the quantity or change screenings.')}</p>`:''}
   <p>${t('自由入座。學生票須出示學生證。','Open seating. Student ID required for student tickets.')} ${demo}</p>
   <div class="actions"><button class="secondary" data-plan>${planTitle}</button>
    <button class="primary" data-review ${!actor||!show||low||unchanged?'disabled':''}>${t('核對票券','Review tickets')} ${icon('go')}</button></div>`,focus)
  if(edit){
    $('[data-switch]').value=String(film)
    $('[data-switch]').onchange=e=>{
      draft.film=+e.target.value
      draft.show=chooseShow(draft.film,null,[],qty,s=>free(s,edit))
      choices(false)
    }
  }
}
function review(){
  const {edit,type,qty,show}=draft
  const s=findShow(show)
  open('review',t('核對票券','Review tickets'),`
   <div class="row">${info(s.film)}</div>
   <b>${showName(s)}</b>
   <div class="row summary"><span>${t(...types[type])}　${money(tariffs[type])} × ${qty}</span>${money(tariffs[type]*qty)}</div>
   <p>${demo} ${edit?t('改票後原驗票碼失效。','Editing invalidates the old code.'):''}</p>
   <div class="actions"><button class="secondary" data-return>${t('返回修改','Back')}</button>
   <button class="primary" data-submit>${edit?t('確認改票','Confirm changes'):t('確認試訂','Confirm booking')}</button></div>`)
}
function cancel(o){
  open('cancel',t('確定取消這筆預約？','Cancel this booking?'),`<b>${o.id}　${names(findShow(o.show).film)}</b>
   <p>${showName(findShow(o.show))}</p><p>${t(...types[o.type])} × ${o.qty}　${money(o.total)}</p>
   <div class="actions"><button class="secondary" data-plan>${t('保留預約','Keep booking')}</button>
   <button class="primary" data-confirm="${o.id}" data-revision="${o.revision}">${t('確認取消','Confirm cancellation')}</button></div>`)
}
function refreshPanel(){
  if(!panel.open)return
  if(mode==='plan')plan('',false)
  if(mode==='choices')choices(false)
  if(mode==='review'&&!editable())plan(t('票券已更新，請重新核對。','This ticket changed. Review your plan.'))
  if(mode==='index')index(false)
  if(mode==='desk'){
    const input=panel.querySelector('input:focus')
    const id=input?.form.dataset.verify,value=input?.value
    desk('',false)
    const field=id&&panel.querySelector(`[data-verify="${id}"] input`)
    if(field){field.value=value;field.focus({preventScroll:true})}
  }
}
function render(next,user) {
  const fresh=!actor
  state=next
  actor=user
  $('#count').textContent=String(mine().filter(active).length)
  for(const el of all('header [data-plan], footer [data-plan]')){
    el.hidden=staff()
    announce(el,planTitle+' · '+$('#count').textContent)
  }
  $('[data-desk]').hidden=user.role==='guest'
  $('.savedOnly').hidden=staff()
  if(staff())$('#choose span').textContent=deskTitle
  archive()
  if(!busy||fresh)refreshPanel()
}
const api=connect('stillroom',render)
async function send(action,payload,success){
  if(busy)return
  busy=true
  $('#dismiss').disabled=true
  content.inert=true
  panel.setAttribute('aria-busy','true')
  try{
    await api.send(action,payload)
    content.inert=false
    success()
  }catch(error){
    content.inert=false
    if(error.status===409&&mode==='review')choices()
    else if(error.status===409&&mode==='cancel')plan()
    else refreshPanel()
    if(panel.open){
      alert.textContent=error.message
      alert.scrollIntoView({block:'nearest'})
    }else notice(error.message)
  }finally{
    content.inert=false
    panel.removeAttribute('aria-busy')
    $('#dismiss').disabled=false
    busy=false
  }
}
function submit(){
  const {edit,requestId,show,type,qty}=draft
  const payload={...edit?ref(edit):{requestId},show,type,qty,total:tariffs[type]*qty}
  send(edit?'revise':'place',payload,()=>plan(edit?t('已改票，請重新下載行程卡。','Changed. Download your updated plan.'):t('試訂完成，場次已加入行程。','Trial booking added to your plan.')))
}
function save(i){
  const next=!pinned(i)
  const focused=document.activeElement
  send('save',{film:i,saved:next,revision:shelf()?.revision??null},()=>{
    const message=next?t('已加入收藏','Film saved'):t('已移除收藏','Removed from saved films')
    if(panel.open)refreshPanel()
    else{
      notice(message)
      if(!focused.isConnected)($('#posters [data-save="'+i+'"]')||saved).focus({preventScroll:true})
    }
  })
}
panel.addEventListener('submit',e=>{
  e.preventDefault()
  const {verify:id,revision}=e.target.dataset
  if(id)send('verify',{id,revision,code:e.target.elements.code.value},()=>desk(id+' · '+t('驗票完成','Verified')))
})
document.addEventListener('click',e=>{
  const el=e.target.closest('button,#choose')
  if(!el)return
  if(el.id==='choose')e.preventDefault()
  if(busy)return
  const d=el.dataset
  if('index'in d)return index()
  if('reset'in d)return reset()
  if('archive'in d)return go('#archive')
  if('watch'in d){
    go('#top')
    screen.jump(+d.watch)
    $('[data-jump="'+d.watch+'"]').focus({preventScroll:true})
    return
  }
  if('browse'in d){reset();go('#times');return}
  if(el.id==='choose')return book(screen.film())
  if('film'in d)return book(+d.film,null,null,!!el.closest('.poster'))
  if('show'in d){
    const s=findShow(d.show)
    if(clashWith(s))return plan(availability(s))
    return book(s.film,s.id,null,true)
  }
  if('pick'in d){draft.show=d.pick;draft.scope=[];return choices(false)}
  if('type'in d){draft.type=d.type;return choices(false)}
  if('qty'in d){draft.qty=+d.qty;return choices(false)}
  if('review'in d)return review()
  if('return'in d)return choices()
  if(!actor){
    if(['plan','save','desk'].some(key=>key in d))notice(t('票務連線中，請稍後重試。','Connecting to the box office. Please retry.'))
    return
  }
  if('save'in d)return save(+d.save)
  if('plan'in d)return plan()
  if('download'in d)return download()
  if('edit'in d){
    const o=record(d.edit)
    return book(findShow(o.show).film,o.show,o)
  }
  if('cancel'in d)return cancel(record(d.cancel))
  if('confirm'in d)return send('cancel',{id:d.confirm,revision:d.revision},()=>plan(t('已取消預約。','Booking cancelled.')))
  if('submit'in d)return submit()
  if('desk'in d)return desk()
  if('admit'in d)return send('admit',{id:d.admit,revision:d.revision},()=>desk(d.admit+' · '+t('已標記入場','Admitted')))
})
archive()
