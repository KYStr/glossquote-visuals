import {find,variant,mergeSelection,dimensions,money,units,total,localTime,times,capacity,usage,states,receipt} from './catalog.mjs'

const $=q=>document.querySelector(q)
const ref=o=>({id:o.id,revision:o.revision})
function node(host,tag,text,style){
  const el=document.createElement(tag)
  if(text)el.textContent=text
  if(style)el.className=style
  host.append(el)
  return el
}
export function workspace({connect,t,en,name,toast}){
  const editor=$('#editor'),history=$('#history'),notice=$('#notice')
  let state,actor,editing,items=[],slot='',busy=false,requestId=crypto.randomUUID()
  const thumbnails=new Map()
  const internal=()=>actor?.role!=='guest'
  const staff=()=>actor?.role==='staff'
  const api=connect('forma',(data,user)=>{
    state=data;actor=user
    if(!busy)render()
  })
  api.ready.catch(()=>{if(!state)render()})
  function button(host,action,text,onClick,style='fm-text',label=''){
    const b=node(host,'button',text,style)
    b.dataset.action=action
    if(label)b.setAttribute('aria-label',label)
    b.onclick=onClick
    b.disabled=busy
    return b
  }
  function tell(text='',error=false){
    notice.textContent=text
    notice.dataset.error=String(error)
    if(text){
      notice.focus({preventScroll:true})
      notice.scrollIntoView({block:'center'})
    }
  }
  function reset(record){
    editing=record
    items=structuredClone(record?.items||[])
    slot=record?.slot||''
    requestId=crypto.randomUUID()
    tell();render()
  }
  function add(sku,finish){
    return add.batch([{sku,finish}])
  }
  add.batch=lines=>{
    if(staff()||busy){
      toast(staff()?t('同事帳號僅處理看樣預約。','Staff accounts can only manage visits.'):t('清單更新中，請稍候。','Your list is updating.'))
      return false
    }
    const next=mergeSelection(items,lines)
    if(!next){
      toast(t('未加入。最多 12 件，同款同色最多 6 件。','Nothing added. Limit of 12 pieces and 6 per finish.'))
      return false
    }
    items=next
    render()
    const label=lines.length===1?name(find(lines[0].sku)):t(lines.length+' 件家具',lines.length+' pieces')
    toast(label+t('已加入清單，共 ',' added · ')+units(items)+t(' 件',' pieces'))
    return true
  }
  function download(record){
    const blob=new Blob(['\ufeff',receipt(record,en)],{type:'text/plain;charset=utf-8'})
    const a=node(document.body,'a')
    a.href=URL.createObjectURL(blob)
    a.download='FORMA-'+(record.id||'list')+'.txt'
    a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),15000)
  }
  async function submit(action,record){
    if(!state||busy)return
    const saving=['save','book','revise'].includes(action)
    const payload=saving?{items,slot,...(editing?ref(editing):{requestId})}:ref(record)
    busy=true
    $('#add').disabled=true
    for(const control of document.querySelectorAll('.fm-workspace button,.fm-workspace select'))control.disabled=true
    try{
      const fresh=await api.send(action,payload)
      const entry=record||editing
      const updated=entry?fresh.orders.find(o=>o.id===entry.id):fresh.orders[0]
      if(saving||editing?.id===record?.id&&record)reset()
      const status=t(...states[updated.status])
      tell(updated.id+' · '+status+(action==='revise'?t('，已更新清單。',' · List updated.'):''))
    }catch(error){
      tell(error.message,true)
    }finally{
      busy=false
      render()
    }
  }
  function cancel(record){
    const dialog=$('#cancel-list')
    $('#cancel-description').textContent=record.id+' · '+(record.slot?record.slot.replace('T',' '):t('選物清單','Furniture list'))
    dialog.returnValue=''
    dialog.onclose=()=>{if(dialog.returnValue==='cancel')submit('cancel',record)}
    dialog.showModal()
  }
  function lines(){
    for(const [i,item] of items.entries()){
      const {sku,finish,qty}=item,p=find(sku),title=name(p)+' · '+name(variant(sku,finish))
      const row=node(editor,'div','','fm-item')
      if(!thumbnails.has(finish)){
        const image=new Image()
        image.alt=title
        image.src='./'+finish+'.webp'
        thumbnails.set(finish,image)
      }
      row.append(thumbnails.get(finish))
      const info=node(row,'div')
      node(info,'strong',name(p))
      node(info,'p',dimensions(p))
      const subtotal=node(info,'p')
      const setSubtotal=()=>{subtotal.textContent=money(p.price)+' × '+item.qty+' = '+money(p.price*item.qty)}
      setSubtotal()
      const select=node(info,'select')
      select.disabled=busy
      select.setAttribute('aria-label',t('更換材質 ','Change finish ')+name(p))
      for(const f of p.finishes){
        const choice=new Option(name(f),f.id,false,finish===f.id)
        choice.disabled=items.some(other=>other!==item&&other.sku===sku&&other.finish===f.id)
        select.add(choice)
      }
      function refresh(part){
        render()
        const rows=editor.querySelectorAll('.fm-item')
        const dest=rows[Math.min(i,rows.length-1)]
        const el=dest?.querySelector(part)
        ;(el&&!el.disabled?el:dest?.querySelector('select')||$('#list-title')).focus({preventScroll:true})
      }
      select.onchange=()=>{item.finish=select.value;refresh('select')}
      const right=node(row,'div'),counter=node(right,'div','','fm-qty')
      for(const k of [-1,1]){
        if(k===1)node(counter,'span',String(item.qty))
        const action=k===1?'more':'less'
        const control=button(counter,action,k===1?'+':'−',()=>{
          if(busy||item.qty+k<1||item.qty+k>6||units(items)+k>12)return
          item.qty+=k
          setSubtotal()
          counter.querySelector('span').textContent=String(item.qty)
          syncCount()
          updateAmount()
          for(const [index,r] of [...editor.querySelectorAll('.fm-item')].entries()){
            r.querySelector('[data-action=less]').disabled=items[index].qty<=1
            r.querySelector('[data-action=more]').disabled=units(items)>=12||items[index].qty>=6
          }
          if(control.disabled)counter.querySelector('button:enabled').focus({preventScroll:true})
        },'',(k===1?t('增加 ','Increase '):t('減少 ','Decrease '))+title)
        control.disabled=busy||(k===1?qty>=6||units(items)>=12:qty<=1)
      }
      button(right,'remove',t('移除','Remove'),()=>{
        items.splice(i,1)
        refresh('[data-action=remove]')
      },'fm-text',t('移除 ','Remove ')+title)
    }
  }
  function updateAmount(){
    const amount=$('.fm-amount')
    amount.replaceChildren()
    node(amount,'span',t('參考合計','Estimate')+' · '+units(items)+t(' 件',' pcs'))
    node(amount,'strong',money(total(items)))
  }
  function drawEditor(){
    editor.replaceChildren()
    editor.hidden=staff()
    if(staff())return
    node(editor,'h3',editing?t('修改 ','Edit ')+editing.id:t('我的選物','My selection'))
    if(!items.length){
      node(editor,'p',t('清單還是空的。在展間選好材質，按「加入清單」。','Your list is empty. Choose a finish in the showroom and add a piece.'))
      const link=node(editor,'a',t('挑選家具 ↑','Browse furniture ↑'),'fm-text')
      link.href='#showroom'
      if(editing)button(editor,'discard',t('放棄修改','Discard changes'),()=>reset(),'fm-outline')
      return
    }
    lines()
    node(editor,'div','','fm-amount')
    updateAmount()
    node(editor,'p',t('同款同色最多 6 件，每張清單共 12 件。','Up to 6 per finish, 12 per list.'),'fm-terms')
    const label=node(editor,'label','','fm-visit')
    node(label,'strong',t('台北展間看樣 · 45 分鐘','Taipei showroom · 45 min'))
    const select=node(label,'select')
    select.id='slot'
    select.disabled=busy||!state
    if(!editing?.slot)select.add(new Option(t('只存清單，稍後預約','Save list without a visit'),''))
    const used=state?.used||usage(state?.orders||[])
    const slots=times()
    if(slot&&!slots.includes(slot))slots.unshift(slot)
    for(const time of slots){
      const remaining=capacity-(used[time]||0)+(editing?.slot===time?1:0)
      const option=new Option(time.replace('T','  ')+' · '+(remaining?t('餘 '+remaining+' 組',remaining+' left'):t('已滿','Full')),time)
      option.disabled=!remaining
      select.add(option)
    }
    select.value=slot
    select.onchange=()=>{slot=select.value;drawEditor();$('#slot').focus({preventScroll:true})}
    node(label,'span',t('台北時間，每時段接待兩組。修改預約後需重新確認。','Taipei time. Two groups per slot. Edited visits need reconfirmation.'),'fm-terms')
    const ops=node(editor,'div','','fm-ops')
    const action=editing?'revise':slot?'book':'save'
    const submitLabel=editing?t('儲存修改','Save changes'):slot?t('預約看樣','Request visit'):t('儲存清單','Save list')
    const save=button(ops,action,submitLabel,()=>submit(action),'fm-primary')
    save.disabled=busy||!state||!!select.selectedOptions[0]?.disabled
    if(!slot)button(ops,'visit',t('選擇看樣時段','Choose a time'),()=>{
      const first=Array.from(select.options).find(o=>o.value&&!o.disabled)
      if(!first)return tell(t('目前時段已額滿。','All available times are full.'),true)
      select.value=first.value;select.onchange()
    },'fm-outline')
    if(editing)button(ops,'discard',t('放棄修改','Discard changes'),()=>reset(),'fm-outline')
    button(ops,'export',t('下載清單','Download list'),()=>download({items,slot}))
  }
  function drawHistory(){
    history.replaceChildren()
    node(history,'h3',staff()?t('看樣管理','Viewing desk'):t('清單與預約紀錄','Saved lists & visits'))
    if(!state)return
    if(!state.orders.length)node(history,'p',t('尚無紀錄。','No records yet.'))
    for(const o of state.orders){
      const row=node(history,'article','','fm-record')
      row.dataset.record=o.id
      row.dataset.state=o.status
      const top=node(row,'strong',o.id)
      node(top,'small',t(...states[o.status]))
      for(const line of o.items){
        const p=find(line.sku)
        node(row,'p',name(p)+' · '+name(variant(p.id,line.finish))+' × '+line.qty)
      }
      if(!staff())node(row,'p',money(o.total))
      if(o.slot)node(row,'time',o.slot.replace('T',' ')+' · UTC+8')
      const ops=node(row,'div','','fm-ops')
      const live=!o.slot||o.slot>localTime()
      if(!staff()&&live&&['pending','saved','confirmed'].includes(o.status)){
        button(ops,'edit',o.slot?t('修改預約','Edit visit'):t('修改或預約','Edit or book'),()=>{
          reset(o);$('#list-title').focus()
          $('#list').scrollIntoView()
        })
        button(ops,'cancel',t('取消','Cancel'),()=>cancel(o))
      }
      if(!staff())button(ops,'download',t('下載','Download'),()=>download(o))
      if(internal()){
        if(o.status==='pending'&&live)button(ops,'confirm',t('展間確認','Confirm visit'),()=>submit('confirm',o),'fm-outline')
        if(o.status==='confirmed')button(ops,'complete',t('完成看樣','Mark visited'),()=>submit('complete',o),'fm-outline')
      }
    }
  }
  function syncCount(){
    $('#count').textContent=String(staff()?state.orders.length:units(items))
    $('#add').disabled=busy||staff()
    if(staff())$('.fm-list-link span').textContent=t('看樣管理','Visits')
    $('.fm-list-link').setAttribute('aria-label',$('.fm-list-link span').textContent+' '+$('#count').textContent)
  }
  function render(){
    syncCount()
    drawEditor();drawHistory()
  }
  return {add}
}
