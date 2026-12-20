import { connect,lang } from '../client.mjs'
import { voices, fields, phases, quote } from './catalog.mjs'
import { glass } from './glass.mjs'
import { deck, wav } from './audio.mjs'
const english=lang==='en',t=(zh,en)=>english?en:zh
const $=s=>document.querySelector(s)
if(english){
  document.title='HALO · Sonic identity studio'
  for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en
  $('.back').href='/?lang=en'
  $('.back').ariaLabel='Portfolio'
  Object.assign($('.locale'),{href:'./',lang:'zh-Hant',hreflang:'zh-Hant',textContent:'繁中'})
}
document.body.classList.add('ready')
const scene=glass(t)
const money=value=>'NT$'+value.toLocaleString('en-US')
const label=(key,id)=>fields[key].find(item=>item[0]===id)[english?2:1]
const selection={voice:'ripple',tail:'float',usage:'digital',cut:'logo'}
const listen=$('#listen'),audition=$('#audition')
let actor,editing,busy=false,nonce=crypto.randomUUID(),changed
function switchText(playing){
  listen.setAttribute('aria-label',playing?t('停止試聽','Stop sound'):t('試聽','Play sound'))
  listen.querySelector('path').toggleAttribute('hidden',playing)
  listen.querySelector('rect').toggleAttribute('hidden',!playing)
  audition.textContent=playing?t('■　停止試聽','■　Stop'):t('▶　試聽這個組合','▶　Play this mix')
}
const player=deck((playing,position,level)=>{
  if(playing!==changed){switchText(playing);changed=playing}
  const time='00:0'+Math.min(4,Math.floor(position))
  if($('#time').textContent!==time)$('#time').textContent=time
  scene.audio(playing,level)
})
function play(){
  player.play(selection).catch(()=>{
    player.stop()
    const message=t('無法播放，請檢查瀏覽器的音訊設定。','Check audio in your browser settings.')
    $('#guide').textContent=$('#notice').textContent=message
  })
}
function toggle(){if(player.playing)player.stop();else play()}
listen.onclick=audition.onclick=toggle
switchText(false)
function el(tag,parent,content,cl){
  const node=document.createElement(tag)
  if(content)node.textContent=content
  if(cl)node.className=cl
  parent.append(node)
  return node
}
function update(){
  const {voice,tail}=selection
  for(const btn of document.querySelectorAll('[data-choice]'))btn.setAttribute('aria-pressed',btn.dataset.id===selection[btn.dataset.choice])
  const index=voices.findIndex(v=>v[0]===voice)
  scene.setVoice(index)
  $('#summary').textContent=label('voice',voice)+'  /  '+label('tail',tail)
  $('#tone').textContent=voices[index][english?4:3]
  $('#total').textContent=money(quote(selection))
  $('#abandon').hidden=!editing
  $('#submit').textContent=editing?t('儲存修改','Save changes'):t('提交試用委託','Request demo project')
  $('#submit').disabled=busy||!actor
  $('#submit').hidden=actor?.role==='staff'
}
const labels={
  voice:t('音色','Tone'),tail:t('收尾','Ending'),usage:t('授權用途','Usage'),cut:t('交付版本','Deliverables')
}
function choice(list,key,row,switchIndex){
  const [id,zh,en]=row
  const btn=el('button',list)
  Object.assign(btn.dataset,{choice:key,id})
  if(switchIndex!=null)el('small',btn,'0'+(switchIndex+1))
  el('span',btn,t(zh,en))
  btn.onclick=()=>{
    if(selection[key]!==id)nonce=crypto.randomUUID()
    selection[key]=id;update()
    if(key==='voice'||key==='tail')play()
  }
}
voices.forEach((v,i)=>choice($('#switches'),'voice',v,i))
for(const [key,list] of Object.entries(fields)){
  const section=el('div',$('#choices'),'','picker')
  el('b',section,labels[key])
  const buttons=el('div',section,'','choices')
  buttons.role='group';buttons.setAttribute('aria-label',labels[key])
  for(const row of list)choice(buttons,key,row)
}
function download(name,blob){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob);link.download=name;link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
function brief(data){
  const lines=['HALO  /  '+(data.id||'Sound brief'),...Object.keys(fields).map(k=>labels[k]+'    '+label(k,data[k])),
    money(quote(data)),t('七個工作天交初稿，含兩次調整。僅供試用，不收費。','First draft in 7 working days. Includes 2 revisions. Demo only, no payment.')]
  download('HALO-'+(data.id||data.voice)+'.txt',new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}))
}
$('#brief').onclick=()=>brief(selection)
$('#abandon').onclick=()=>{editing=null;nonce=crypto.randomUUID();update();$('#notice').textContent=''}
const links={accept:t('接案','Accept'),deliver:t('交付音檔','Deliver'),cancel:t('取消','Cancel')}
function showOrders(state,viewer){
  actor=viewer
  const staff=actor.role==='staff',guest=actor.role==='guest'
  const title=guest?t('我的委託','My projects'):t('工作室委託','Studio projects')
  $('#order-heading').textContent=title
  $('a[href="#requests"]').textContent=guest?t('我的委託','Projects'):t('委託','Projects')
  const list=$('#orders')
  list.replaceChildren()
  if(!state.orders.length)el('p',list,t('尚無委託。先往上選擇喜歡的音色。','No projects yet. Choose a sound above.'))
  if(editing&&!state.orders.some(o=>o.id===editing.id&&o.revision===editing.revision)){
    if(!busy)$('#notice').textContent=t('委託狀態已更新，請核對最新內容。','Project updated. Check the latest details.')
    editing=null
  }
  for(const order of state.orders){
    const {id,stage,revision}=order
    const row=el('article',list)
    const info=el('div',row)
    el('strong',info,id+'　'+t(...phases[stage]))
    const detail=Object.keys(fields).map(k=>label(k,order[k]))
    if(!staff)detail.push(money(order.total))
    el('p',info,detail.join(' · '))
    const actions=el('div',row,'','actions')
    const btn=(title,fn)=>{el('button',actions,title).onclick=fn}
    const transition=action=>btn(links[action],async()=>{
      if(busy)return
      const dialog=$('#confirm')
      $('#confirm h3').textContent=links[action]+'　'+id
      $('#confirm p').textContent=detail.join(' · ')
      $('#confirm .solid').textContent=t('確認','Confirm')
      dialog.returnValue=''
      dialog.showModal()
      await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}))
      if(dialog.returnValue==='yes')await send(action,{id,revision})
    })
    if(!staff)btn(t('企劃 ↓','Brief ↓'),()=>brief(order))
    if(stage==='new'&&!staff){
      btn(t('修改','Edit'),()=>{
        player.stop()
        editing={id,revision}
        for(const key of Object.keys(fields))selection[key]=order[key]
        update()
        $('#notice').textContent=t('正在修改 ','Editing ')+id
        $('#compose').scrollIntoView()
      })
      transition('cancel')
    }
    if(!guest&&stage==='new')transition('accept')
    if(!guest&&stage==='active')transition('deliver')
    if(stage==='done'){
      btn(t('音標 ↓','WAV ↓'),()=>download('HALO-'+id+'.wav',wav(order)))
      if(order.cut==='pair')btn(t('提示音 ↓','Cue ↓'),()=>download('HALO-'+id+'-cue.wav',wav(order,true)))
    }
  }
  update()
}
async function send(action,payload){
  if(busy)return
  busy=true;update()
  const placing=['place','revise'].includes(action)
  $('#notice').textContent=$('#notice2').textContent=''
  try{
    const next=await api.send(action,payload)
    const order=next.orders.find(o=>action==='place'?o.requestId===payload.requestId:o.id===payload.id)||next.orders[0]
    if(placing){
      editing=null;nonce=crypto.randomUUID()
      $('#requests').scrollIntoView()
    }
    $('#notice2').textContent=order.id+'　'+t(...phases[order.stage])
  }catch(error){$(placing?'#notice':'#notice2').textContent=error.message}
  finally{busy=false;update()}
}
$('#submit').onclick=()=>editing?send('revise',{...selection,...editing}):send('place',{...selection,requestId:nonce})
update()
const api=connect('halo',showOrders)
