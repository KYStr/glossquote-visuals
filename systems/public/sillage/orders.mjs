import {statusText,advance,validAlias,codes,findBlend} from './formulas.mjs'
import {describe,escapeXML as escape,download} from './card.mjs'

const $=selector=>document.querySelector(selector)
const ref=({id,revision})=>({id,revision})
const idKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const button=(op,title,primary=false)=>`<button type="button" class="${primary?'primary':'line'}" data-op="${op}">${title}</button>`
export function counter({en,t,edit,done,send,remember}){
  const panel=$('#panel'),title=$('#title'),content=$('#content'),warning=$('#warning')
  const labels={
    place:t('送出試訂','Submit trial order'),revise:t('儲存修改','Save changes'),
    cancel:t('確認取消','Confirm cancellation'),blend:t('開始調製','Start blending'),
    pack:t('完成裝盒','Mark packed'),ship:t('模擬出貨','Simulate shipment')
  }
  const listTitle=t('我的訂單','My orders'),studioTitle=t('工作室後台','Workshop')
  const success={
    place:t('試訂已儲存。開始調製前都可修改或取消。','Trial order saved. You can edit or cancel until blending starts.'),
    revise:t('已儲存修改。','Changes saved.'),cancel:t('已取消試訂並釋出調製名額。','Order cancelled. Batch capacity restored.'),
    blend:t('已開始調製，顧客無法再修改。','Blending started. Changes are now closed.'),
    pack:t('已裝盒，可模擬出貨。','Packed and ready for simulated shipment.'),
    ship:t('已記錄模擬出貨，沒有實際寄送。','Simulated shipment recorded. Nothing will be sent.')
  }
  let orders=[],actor,busy=false,view='',draft,editing,requestId=idKey(),confirmation,studio=false
  function mine(){return orders.filter(o=>!o.sample&&(actor.role==='guest'||o.buyer===actor.id))}
  function show(heading,html,mode){
    view=mode
    title.textContent=heading
    content.innerHTML=html
    warning.textContent=''
    if(!panel.open)panel.showModal()
    panel.scrollTop=0
    $('#close').focus({preventScroll:true})
  }
  function detail(o){
    const rows=describe(o,en)
    const notes=findBlend(o.options.formula).notes.map(n=>t(...n)).join(' · ')
    return '<dl>'+rows.map(([k,v])=>'<dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd>').join('')+'</dl><p class="terms">'+notes+'</p>'
  }
  function review(spec,revision){
    draft=spec
    editing=revision
    studio=false
    const header=editing?t('核對修改 ','Review changes ')+editing.id:t('核對試訂','Review trial order')
    show(header,`${detail(spec)}<form id="checkout" novalidate>
      <label for="nickname">${t('試訂假名','Fictional name')}</label>
      <input name="nickname" id="nickname" type="text" maxlength="20" autocomplete="off" required value="${escape(spec.nickname)}" placeholder="Mori" aria-describedby="aliasHint">
      <p class="terms" id="aliasHint">${t('請以文字開頭，限 20 字。示範用，不收款、不實際寄送。','Start with a letter, 20 characters max. No payment or actual delivery.')}</p>
      <div class="actions"><button id="confirm" class="primary">${labels[editing?'revise':'place']}</button>${button('back',t('返回選配','Back to options'))}</div>
    </form>`,'review')
    $('#nickname').oninput=event=>{
      event.target.removeAttribute('aria-invalid')
      warning.replaceChildren()
      remember(event.target.value)
    }
    $('#nickname').focus({preventScroll:true})
    $('#checkout').onsubmit=event=>{
      event.preventDefault()
      const nickname=$('#nickname').value.trim()
      if(!validAlias(nickname)){
        warning.textContent=t(...codes.nickname)
        $('#nickname').setAttribute('aria-invalid','true')
        $('#nickname').focus();return
      }
      transact(editing?'revise':'place',{...draft,nickname,...(editing||{requestId})})
    }
  }
  function row(o){
    const stamp=new Intl.DateTimeFormat(en?'en-GB':'zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short',hourCycle:'h23'}).format(o.updated)
    let buttons=''
    if(studio&&advance[o.status]){
      const operation=advance[o.status]
      buttons=button(operation,labels[operation],true)
    }
    if(!studio&&o.status==='placed')buttons=button('edit',t('修改試訂','Edit order'),true)+button('cancel',t('取消試訂','Cancel order'))
    if(!studio||actor.role!=='staff')buttons+=button('download',t('下載配方卡','Download scent card'))
    return `<section data-id="${o.id}" data-revision="${o.revision}">
      <div class="spread"><b>${o.id}</b><strong>${t(...statusText[o.status])}</strong></div>
      <small>${o.sample?t('範例 · ','Sample · '):''}${stamp} (UTC+8)</small>
      ${detail(o)}${buttons?'<div class="actions">'+buttons+'</div>':''}</section>`
  }
  function open(isStudio=false,message='',pin=''){
    studio=isStudio
    const heading=studio?studioTitle:listTitle
    if(!actor){
      show(heading,'<p>'+t('尚未取得訂單，請確認連線。','Orders unavailable. Check the connection.')+'</p>','list')
      return
    }
    const ordersHere=studio?[...orders]:mine()
    if(pin)ordersHere.sort((a,b)=>Number(b.id===pin)-Number(a.id===pin))
    const switchDesk=['demo','owner'].includes(actor.role)?button('switch',studio?listTitle:studioTitle):''
    const words=studio?t('依序調製、裝盒、模擬出貨。範例與試訂均不會寄送。','Blend, pack and simulate shipment. No items are sent.'):
      t('調製前可修改或取消。不扣款、不寄送。','Edit or cancel before blending. No charges or shipping.')
    const empty=studio?t('目前沒有工作室訂單。','No workshop orders yet.'):t('還沒有試訂，從一款香氣開始。','No orders yet. Start with a scent.')
    show(heading,`${message?'<p role="status">'+escape(message)+'</p>':''}
      <p class="terms">${words}</p>${switchDesk}
      ${ordersHere.length?ordersHere.map(row).join(''):'<p>'+empty+'</p>'}
      ${studio?'':button('browse',t('選配香水','Personalise a bottle'))}`,'list')
  }
  function confirm(action,order){
    confirmation={action,...ref(order)}
    const text=action==='cancel'?t('取消後將釋出本次名額，無法復原。','Cancellation releases your place and cannot be undone.'):
      action==='blend'?t('開始調製後，顧客無法再修改或取消。','Starting the blend closes customer edits and cancellation.'):
      t('只更新示範訂單紀錄，不實際寄送。','Only the demo record will change. No shipment will be sent.')
    show(labels[action],`<p>${order.id} · ${t(...statusText[order.status])}</p>${detail(order)}
      <p class="terms">${text}</p><div class="actions">${button('proceed',labels[action],true)}
      ${button('list',t('返回','Back'))}</div>`,'confirm')
  }
  async function transact(action,payload){
    if(busy)return
    busy=true
    const controls=[...panel.querySelectorAll('button,input')]
    controls.forEach(el=>{el.disabled=true})
    warning.textContent=t('儲存中…','Saving…')
    try{
      await send(action,payload)
      if(action==='place')requestId=idKey()
      if(action==='place'||action==='revise')done()
      const id=payload.id||mine()[0]?.id
      open(studio,(id?id+' · ':'')+success[action],id)
    }catch(error){
      warning.textContent=error.message
      if(error.status===409||action==='place'||action==='revise'){
        warning.insertAdjacentHTML('beforeend',' '+button('list',studio?studioTitle:listTitle))
      }
    }finally{
      busy=false
      controls.forEach(el=>{el.disabled=false})
      if(!panel.contains(document.activeElement))$('#close').focus({preventScroll:true})
    }
  }
  panel.onclick=event=>{
    const el=event.target.closest('[data-op]')
    if(!el||busy)return
    const action=el.dataset.op
    if(action==='switch')return open(!studio)
    if(action==='back')return panel.close()
    if(action==='list')return open(studio)
    if(action==='browse'){
      panel.close();$('#compose').focus({preventScroll:true});$('#compose').scrollIntoView();return
    }
    if(action==='proceed')return transact(confirmation.action,ref(confirmation))
    const parent=el.closest('[data-id]')
    const o=orders.find(o=>o.id===parent?.dataset.id&&o.revision===parent.dataset.revision)
    if(!o)return open(studio,t('這筆訂單已有變更，請重新核對。','This order changed. Review it again.'))
    if(action==='download')return download(o,en)
    if(action==='edit'){panel.close();edit(o);return}
    confirm(action,o)
  }
  $('#close').onclick=()=>panel.close()
  panel.oncancel=event=>{if(busy)event.preventDefault()}
  function sync(s,user){
    actor=user;orders=s.orders
    const count=mine().filter(o=>!['cancelled','shipped'].includes(o.status)).length
    $('#count').textContent=count>99?'99+':String(count)
    $('#count').hidden=!count||actor.role==='staff'
    if(panel.open&&view==='list'&&!busy)open(studio,t('已同步最新訂單。','Orders updated.'))
  }
  return {open,review,sync,discard(){requestId=idKey()}}
}
