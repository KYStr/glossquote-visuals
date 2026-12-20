import {connect} from '../client.mjs'
import {trips,gear,statuses,totalFor,editable,kit,route,seats,validAlias} from './trips.mjs'

const $=s=>document.querySelector(s)
const all=s=>document.querySelectorAll(s)
const requestId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const identity=b=>({id:b.id,revision:b.revision})
const fields=b=>({trip:b.trip,alias:b.alias,gear:b.gear,party:b.party,date:b.date,total:b.total})
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const save=(name,lines)=>{
  const blob=new Blob(['\ufeff'+lines.join('\r\n')+'\r\n'],{type:'text/plain;charset=utf-8'})
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download='RIDGE-'+name+'.txt'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),15000)
}

export function reservations({t,en,money,current,select}){
  const form=$('#booking'),panel=$('#panel'),content=$('#content'),alias=$('#alias')
  const problem=$('#problem'),alert=$('#alert'),review=$('#review')
  const role=()=>actor?.role
  const label=pair=>t(...pair)
  const status=b=>label(statuses[b.status])
  const persons=p=>p+t(' 人',p===1?' hiker':' hikers')
  const free=n=>n?t('餘 '+n+' 位',n+' left'):t('已額滿','Full')
  const ref=b=>b.id+'   ·   '+b.date
  const notice=t('僅供示範，無真實交易或行程。地圖不可用於導航。','Demo only. No payment or real trip. Never navigate with this map.')
  const aliasError=t('請輸入 1 至 20 字的假名，以文字開頭，可含數字、空格、底線及短線。','Use an alias of 1–20 letters, digits, spaces, underscores or hyphens. Start with a letter.')
  const stale=t('預約已更新，請關閉後重新核對。','Booking changed. Close and review it again.')
  const tripName=b=>label(route(b.trip).name)
  const gearName=b=>label(kit(b.gear).label)
  const action=(id,text,style='lineBtn')=>`<button type="button" data-op="${id}" class="${style}">${text}</button>`
  const names={
    reserve:t('確認試訂','Submit booking'),change:t('確認修改','Save changes'),cancel:t('確認取消','Confirm cancellation'),
    accept:t('嚮導收單','Accept trip'),checkin:t('全組報到','Check in group')
  }
  const title={mine:t('我的預約','My trips'),guide:t('嚮導名冊','Guide roster'),review:t('核對預約','Review booking'),cancel:t('取消預約','Cancel booking')}
  const ok={
    reserve:t('已儲存試訂，等待嚮導收單。','Booking saved. Awaiting guide acceptance.'),
    change:t('已修改，等待嚮導重新收單。','Changes saved. Awaiting guide acceptance again.'),
    cancel:t('已取消，名額已釋出。','Booking cancelled. Places released.'),
    accept:t('已收單，可在集合時辦理報到。','Trip accepted. Check the group in at the meeting point.'),
    checkin:t('全組已報到。','Group checked in.')
  }
  let state,actor,editing=null,party=1,date=current().dates[0],equipment='own',token=requestId()
  let busy=false,mode='',confirming=null,dateFilter='',message='',unavailable=false
  const mine=()=>!state?[]:state.bookings.filter(b=>!b.sample&&(role()==='guest'||b.buyer===actor.id))
  const find=id=>state?.bookings.find(b=>b.id===id)
  const available=day=>state?seats(state,current(),day,editing?.id):null
  const draft=()=>{
    const b={trip:current().id,party,date,gear:equipment,alias:alias.value.trim()}
    return {...b,total:totalFor(b)}
  }
  const dayLabel=d=>d.replaceAll('-','.')
  const meeting=trip=>trip.start+t(' 溪口站山線櫃檯',' · RIDGE desk, Creek Station')
  function itinerary(b){
    const trip=route(b.trip)
    const back=new Date(Date.parse(b.date)+(trip.days-1)*86400000).toISOString().slice(0,10)
    return [
      tripName(b)+'   ·   '+label(trip.grade)+'   ·   '+label(trip.duration),
      b.date+'   '+meeting(trip),
      t('預計返回 ','Return ')+back+'   '+trip.end,
      trip.distance+' km   /   '+t('營地 ','Camp ')+trip.elevation+' m   /   +'+trip.ascent+' m',
      label(trip.includes)
    ]
  }
  function tripCard(b){
    save((b.id||'plan')+'-'+b.date,[
      t('山線 RIDGE　行前卡','RIDGE   /   Trip card'),
      b.id?b.id+'   ·   '+status(b):t('行程草稿，尚未送出','Plan only · Not submitted'),
      '',...itinerary(b),'',
      (b.alias||t('未填假名','No alias'))+'   ·   '+persons(b.party),
      t('裝備 ','Gear ')+gearName(b)+' × '+b.party,
      '('+money(route(b.trip).price)+' + '+money(kit(b.gear).price)+') × '+b.party+' = '+money(b.total),
      '',t('自備雨衣、飲水、保暖層及未租借的裝備。','Pack rainwear, water, a warm layer and any gear you have not rented.'),
      notice
    ])
  }
  function refresh(){
    const b=draft(),left=available(date),staff=role()==='staff'
    const conflict=editing&&editing.revision!==find(editing.id)?.revision
    const focused=document.activeElement?.dataset.date
    $('#dates').innerHTML=current().dates.map(day=>{
      const count=available(day)
      return `<button type="button" data-date="${day}" aria-pressed="${day===date}" ${count===0?'disabled':''}>${dayLabel(day)}<small>${count===null?(unavailable?t('未連線','Offline'):t('查詢中','Checking')):free(count)}</small></button>`
    }).join('')
    if(focused)$('[data-date="'+focused+'"]')?.focus({preventScroll:true})
    for(const el of all('[data-gear]'))el.setAttribute('aria-pressed',String(equipment===el.dataset.gear))
    $('#editing').hidden=!editing
    $('#editing strong').textContent=editing?t('修改 ','Editing ')+editing.id:''
    $('#party').value=party
    $('#less').disabled=party===1
    $('#more').disabled=party>=Math.min(4,left??4)
    $('#left').textContent=left===null?t('每筆最多 4 人','Up to 4'):free(left)+t('・上限 4 人',' · Max 4')
    $('#formula').textContent='('+money(current().price)+' + '+money(kit(equipment).price)+') × '+party
    $('#amount').textContent=money(b.total)
    $('.alias').hidden=staff
    $('#review span').textContent=staff?title.guide:editing?t('核對修改','Review edits'):title.review
    review.disabled=!state||busy||(!staff&&((editing&&editing.revision!==find(editing.id)?.revision)||left<party))
    if(problem.textContent!==aliasError)problem.textContent=''
    if(conflict)problem.textContent=stale
    else if(state&&left<party&&!staff)problem.textContent=t('餘位不足，請換日期或減少人數。','Too few places. Pick another date or reduce your group.')
    else if(!state&&unavailable)problem.textContent=t('無法查詢餘位，請重新整理。仍可下載草稿。','Availability unavailable. Reload to retry. You can still download a draft.')
  }
  function changed(){
    date=current().dates.find(d=>available(d)===null||available(d)>=party)||current().dates[0]
    problem.textContent=''
    refresh()
  }
  function clear(){
    editing=null;party=1;equipment='own';alias.value='';token=requestId()
    changed()
  }
  function render(stateIn,actorIn){
    state=stateIn;actor=actorIn;unavailable=false
    document.body.dataset.role=role()
    for(const el of all('[data-guide]'))el.hidden=role()==='guest'
    for(const el of all('[data-mine]'))el.hidden=role()==='staff'
    $('#start span').textContent=role()==='staff'?title.guide:t('選日期預約','Book a trek')
    const count=mine().filter(editable).length
    $('#count').textContent=count
    $('#count').hidden=!count
    if(!busy&&(mode==='mine'||mode==='guide'))list()
    if(mode==='review'&&!busy&&available(date)<party)alert.textContent=t('餘位已變更，請返回重選。','Availability changed. Go back and choose again.')
    refresh()
  }
  const api=connect('ridge',render)
  api.ready.catch(()=>{unavailable=true;refresh()})
  alias.placeholder=t('例如 小松','e.g. Pine')
  alias.oninput=()=>{if(problem.textContent===aliasError)problem.textContent=''}
  $('#gear').innerHTML=gear.map(g=>`<button type="button" data-gear="${g.id}">${label(g.label)}<small>${g.price?'+'+money(g.price):t('不加價','Included')}</small></button>`).join('')
  form.onclick=e=>{
    const el=e.target.closest('button')
    if(!el||busy||el.disabled)return
    if(el.dataset.date)date=el.dataset.date
    else if(el.dataset.gear)equipment=el.dataset.gear
    else if(el.id==='less')party=Math.max(1,party-1)
    else if(el.id==='more')party=Math.min(4,party+1)
    else return
    problem.textContent=''
    refresh()
  }
  $('#discard').onclick=clear
  $('#card').onclick=()=>{
    const b=draft()
    if(b.alias&&!validAlias(b.alias)){problem.textContent=aliasError;alias.focus();return}
    tripCard(b)
  }
  function open(next){
    mode=next
    message=''
    alert.textContent=''
    $('#panelTitle').textContent=title[next]
    if(!panel.open)panel.showModal()
    panel.scrollTop=0
    $('#close').focus({preventScroll:true})
  }
  $('#close').onclick=()=>panel.close()
  panel.oncancel=e=>{if(busy)e.preventDefault()}
  panel.onclose=()=>{mode='';confirming=null;message=''}
  function reviewBlock(b){
    return `<div class="record"><h3>${tripName(b)}</h3>
      ${itinerary(b).slice(1).map(line=>'<p>'+line+'</p>').join('')}
      <p>${esc(b.alias)} · ${persons(b.party)} · ${gearName(b)} × ${b.party}</p>
      <strong>${t('合計 ','Total ')}${money(b.total)}</strong></div>`
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if(review.disabled)return
    if(role()==='staff')return showList('guide')
    const b=draft()
    if(!validAlias(b.alias)){problem.textContent=aliasError;alias.focus();return}
    problem.textContent=''
    const actionId=editing?'change':'reserve'
    confirming={action:actionId,payload:{...b,...(editing?identity(editing):{requestId:token})}}
    open('review')
    if(editing)$('#panelTitle').textContent=t('核對修改 ','Review edits ')+editing.id
    content.innerHTML=reviewBlock(b)+`<p>${editing?t('送出後須由嚮導重新收單。','Your guide must accept the changes. '):''}${notice}</p>
      <div class="ops">${action('back',t('返回修改','Back to edit'))}${action(actionId,names[actionId],'cta')}</div>`
  }
  function roster(){
    return state.bookings.filter(b=>(!dateFilter||b.date===dateFilter)&&b.status!=='cancelled')
      .sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
  }
  function guideHeader(rows){
    const total=rows.reduce((sum,b)=>sum+b.party,0)
    const present=rows.reduce((sum,b)=>sum+(b.status==='arrived'?b.party:0),0)
    const dates=trips.flatMap(x=>x.dates.map(d=>[d,label(x.name)])).sort()
    return `<div class="filter"><select id="filter" aria-label="${t('依出發日篩選','Filter by departure')}"><option value="">${t('全部出發日','All departures')}</option>
      ${dates.map(([d,name])=>`<option value="${d}" ${dateFilter===d?'selected':''}>${d} · ${name}</option>`).join('')}</select>
      ${rows.length?action('roster',t('下載名冊','Download roster')):''}</div>
      <p>${t('報到人數 ','Checked in ')}${present} / ${total}</p>`
  }
  function record(b,guide){
    const control=guide?
      (b.status==='accepted'?action('checkin',names.checkin,'cta'):b.status==='pending'?action('accept',names.accept,'cta'):''):
      action('download',t('下載行前卡','Trip card'))+(editable(b)?action('edit',t('修改／改期','Edit / reschedule'))+action('ask',t('取消預約','Cancel booking'),'lineBtn danger'):'')
    return `<article class="record" data-booking="${b.id}" data-revision="${b.revision}" data-state="${b.status}">
      <div class="line"><span>${ref(b)}</span><b>${status(b)}</b></div>
      <h3>${tripName(b)}</h3><p>${esc(b.alias)} · ${persons(b.party)} · ${gearName(b)}${guide?'':' · '+money(b.total)}</p>
      ${control?'<div class="ops">'+control+'</div>':''}
      </article>`
  }
  function list(){
    if(!state){content.innerHTML='<p>'+t('名冊尚未連線，請稍後重試。','Roster unavailable. Retry shortly.')+'</p>';return}
    const guide=mode==='guide'
    const rows=guide?roster():mine()
    const empty=guide?t('這天尚無預約。','No bookings for this departure.'):t('尚無預約。先選一條山徑吧。','No trips yet. Pick a trail to get started.')
    const focus=document.activeElement,key=focus?.closest('[data-booking]')?.dataset.booking
    content.innerHTML=(message?'<p class="success" role="status">'+message+'</p>':'')+(guide?guideHeader(rows):'')+
      (rows.length?rows.map(b=>record(b,guide)).join(''):'<p>'+empty+'</p>'+(guide?'':action('choose',t('選擇行程','Explore trips'),'cta')))
    if(guide)$('#filter').onchange=e=>{dateFilter=e.target.value;message='';list()}
    if(focus?.id==='filter')$('#filter')?.focus({preventScroll:true})
    else if(key)content.querySelector('[data-booking="'+key+'"] [data-op="'+focus.dataset.op+'"]')?.focus({preventScroll:true})
  }
  function showList(which){
    open(which)
    list()
  }
  for(const btn of all('[data-guide]'))btn.onclick=()=>showList('guide')
  for(const btn of all('[data-mine]'))btn.onclick=()=>showList('mine')
  $('#start').onclick=e=>{
    if(role()==='staff'){e.preventDefault();showList('guide')}
  }
  function edit(b){
    panel.close()
    editing={...b}
    select(b.trip)
    party=b.party;date=b.date;equipment=b.gear;alias.value=b.alias
    problem.textContent=''
    refresh()
    $('#book').scrollIntoView({behavior:'instant'})
    $('[data-date="'+date+'"]').focus({preventScroll:true})
  }
  async function send(actionId,payload){
    if(busy)return
    busy=true
    alert.textContent=''
    content.inert=true
    $('#close').disabled=true
    try{
      await api.send(actionId,payload)
      const guide=['accept','checkin'].includes(actionId)
      if(!guide&&(actionId!=='cancel'||editing?.id===payload.id))clear()
      open(guide?'guide':'mine')
      message=ok[actionId]
      if(!guide&&actionId!=='reserve')message=payload.id+' · '+message
      list()
    }catch(error){
      if(mode==='mine'||mode==='guide')list()
      alert.textContent=error.message
      alert.scrollIntoView({block:'nearest'})
    }finally{
      busy=false
      content.inert=false
      $('#close').disabled=false
      $('#close').focus({preventScroll:true})
      refresh()
    }
  }
  content.onclick=e=>{
    const op=e.target.closest('[data-op]')?.dataset.op
    if(!op||busy)return
    alert.textContent=''
    if(op==='back')return panel.close()
    if(op==='choose'){panel.close();$('#trips').scrollIntoView();return}
    if(op==='roster'){
      save('roster-'+(dateFilter||'all'),[title.guide,...roster().map(b=>[ref(b),tripName(b),b.alias,persons(b.party),gearName(b),status(b)].join('   /   ')),notice])
      return
    }
    if(['reserve','change','cancel'].includes(op)&&confirming?.action===op)return send(op,confirming.payload)
    const item=e.target.closest('[data-booking]')?.dataset
    const b=find(item?.booking)
    if(!b||item.revision!==b.revision){alert.textContent=stale;return}
    if(op==='download')tripCard(b)
    if(op==='edit')edit(b)
    if(op==='ask'){
      confirming={action:'cancel',payload:identity(b)}
      open('cancel')
      content.innerHTML=reviewBlock(b)+`<p>${t('確定取消並釋出名額？取消後無法復原。','Release these places? This cannot be undone.')}</p>
        <div class="ops">${action('keep',t('保留預約','Keep trip'))}${action('cancel',names.cancel,'cta')}</div>`
    }
    if(op==='accept'||op==='checkin')send(op,identity(b))
  }
  content.addEventListener('click',e=>{if(!busy&&e.target.closest('[data-op="keep"]'))showList('mine')})
  refresh()
  return {changed}
}
