import {connect,lang} from '../client.mjs'
import {light} from './light.mjs'
import {blends,stages,sizes,standard,totalFor,validMark,codes} from './formulas.mjs'
import {money,download} from './card.mjs'
import {counter} from './orders.mjs'

const $=q=>document.querySelector(q)
const en=lang==='en',t=(zh,english)=>en?english:zh
const form=$('#config'),mark=$('#mark'),gift=form.elements.gift
const still=$('#still'),mobile=$('picture source'),portrait=$('#portrait')
const poster=['cover','rose','bois']
const myOrders=t('我的訂單','My orders')
let index=0,volume=50,qty=1,editing,actor,store
const drafts=new Map()
const draftKey=()=>editing?.id||'new'
if(en){
  for(const node of document.querySelectorAll('[data-en]'))node.textContent=node.dataset.en
  document.title='SILLAGE | Eau de parfum atelier'
  const desc='Meet three eaux de parfum. Follow the notes of Ambre, Velours and Bois, personalise a bottle and save your scent card.'
  $('meta[name=description]').content=desc
  $('meta[property="og:title"]').content=document.title
  $('meta[property="og:description"]').content=desc
  $('meta[property="og:locale"]').content='en_US'
  $('meta[property="og:locale:alternate"]').content='zh_TW'
  const alt=$('link[hreflang="en"]').href
  $('link[rel=canonical]').href=alt
  $('meta[property="og:url"]').content=alt
  $('meta[property="og:image"]').content=alt+'cover.webp'
  $('meta[property="og:image:alt"]').content='The thick amber glass of Ambre reflected in water at sunset.'
  const link=$('[data-language]')
  link.lang='zh-Hant';link.href='./';link.textContent='繁中'
  $('[data-portfolio]').href='/?lang=en'
}
for(const [id,text] of Object.entries({prev:t('上一款','Previous scent'),next:t('下一款','Next scent'),
  minus:t('減少一瓶','Remove one bottle'),plus:t('增加一瓶','Add one bottle'),close:t('關閉','Close')}))$('#'+id).setAttribute('aria-label',text)
for(const node of document.querySelectorAll('[data-orders]'))node.setAttribute('aria-label',myOrders)
for(const [i,el] of [...document.querySelectorAll('[data-notes]')].entries()){
  const b=blends[i]
  el.innerHTML=stages.map((s,n)=>`<details><summary><small>${t(...s)}</small><span>${t(...b.notes[n])}</span></summary><p>${t(...b.readings[n])}</p></details>`).join('')
  const select=$('[data-select="'+i+'"]')
  select.textContent+=(en?' · from ':' · ')+money(b.prices[30])+(en?'':' 起')
  select.onclick=()=>{choose(i);goToConfig()}
}
function option(name,value,label,sub){
  return `<label class="choice"><input type="radio" name="${name}" value="${value}"><span>${label}</span><small>${sub}</small></label>`
}
$('#formulas').innerHTML=blends.map((b,i)=>option('formula',b.key,t(...b.name),en?'Nº 0'+(i+1):b.title)).join('')
$('#volumes').innerHTML=sizes.map(size=>option('size',size,size+' mL','')).join('')
const stage=light({choose:delta=>choose((index+delta+blends.length)%blends.length),t})
function goToConfig(){
  $('#compose').focus({preventScroll:true})
  $('#compose').scrollIntoView()
}
function choose(i){
  index=i
  const b=blends[i],number='0'+(i+1)
  $('#position').textContent=number
  $('#number').textContent='Nº '+number
  $('#heroTitle').textContent=b.title
  $('#family').textContent=t(b.name[0]+'　｜　'+b.family[0]+'淡香精',b.family[1]+' · Eau de parfum')
  $('#trail').innerHTML=b.notes.map((n,k)=>'<span><small>'+t(...stages[k])+'</small>'+t(...n)+'</span>').join('')
  $('#notes').textContent=b.notes.map(n=>t(...n)).join('　·　')
  $('#selection').textContent=t(b.name[0]+' '+b.title,b.title)
  still.alt=portrait.alt=t(b.name[0]+'淡香精與水面倒影',b.title+' eau de parfum reflected in water')
  form.elements.formula.value=b.key
  document.querySelectorAll('#volumes small').forEach((node,j)=>{node.textContent=money(b.prices[sizes[j]])})
  update()
}
function options(){
  return {formula:blends[index].key,size:volume,qty,mark:mark.value.trim(),gift:gift.checked}
}
function remaining(){
  if(!store)return null
  const key=blends[index].key
  const old=editing&&store.orders.find(o=>o.id===editing.id&&o.revision===editing.revision)
  return store.available[key]+(old?.options.formula===key?old.options.qty:0)
}
function problem(){
  if(editing&&!store?.orders.some(o=>o.id===editing.id&&o.revision===editing.revision)){
    return t('訂單已更新，請放棄修改後再從我的訂單開啟。','This order changed. Discard edits and reopen it from My orders.')
  }
  if(remaining()!==null&&qty>remaining())return t(...codes.sold)
  return ''
}
function update(){
  const spec=options(),b=blends[index],room=remaining()
  const url='./'+poster[index]+(volume===50?'':'-'+volume)
  if(mobile.getAttribute('srcset')!==url+'-sm.webp')mobile.srcset=url+'-sm.webp'
  if(still.getAttribute('src')!==url+'.webp')still.src=url+'.webp'
  if(portrait.getAttribute('src')!==url+'-sm.webp')portrait.src=url+'-sm.webp'
  stage(index,volume)
  form.elements.size.value=String(volume)
  $('#unit').textContent=volume+' mL　'+money(b.prices[volume])
  $('.box').hidden=!spec.gift
  $('.engraving').hidden=!spec.mark
  $('.engraving').textContent=spec.mark
  $('#qty').value=String(qty)
  $('#minus').disabled=qty<=1
  $('#plus').disabled=qty>=3
  $('#total').textContent=money(totalFor(spec))
  $('#capacity').textContent=room===null?'':t('本批可選 '+room+' 瓶，每單至多 3 瓶。',room+' in this batch. Limit 3 per order.')
  $('#editLine').hidden=!editing&&!drafts.get('new')
  $('#editLine strong').textContent=editing?t('修改中 ','Editing ')+editing.id:t('試訂草稿','Order draft')
  $('#discard').textContent=editing?t('放棄修改','Discard edits'):t('放棄草稿','Discard draft')
  const staff=actor?.role==='staff'
  const error=staff?'':problem()
  $('#issue').textContent=error
  $('#review').disabled=!actor||!!error
  $('#review').textContent=staff?t('工作室後台','Workshop'):editing?t('核對修改','Review changes'):t('核對試訂','Review order')
}
function load(order){
  editing=order?{id:order.id,revision:order.revision}:null
  const o=order?.options||standard
  if(order&&!drafts.has(order.id))drafts.set(order.id,order.nickname)
  mark.removeAttribute('aria-invalid')
  volume=o.size;qty=o.qty;mark.value=o.mark;gift.checked=o.gift
  choose(blends.findIndex(b=>b.key===o.formula))
  if(order)goToConfig()
}
function collect(){
  const o=options()
  if(!validMark(o.mark)){
    $('#issue').textContent=t(...codes.mark)
    mark.setAttribute('aria-invalid','true')
    mark.focus();return
  }
  return {options:o,total:totalFor(o)}
}
$('#prev').onclick=()=>choose((index+blends.length-1)%blends.length)
$('#next').onclick=()=>choose((index+1)%blends.length)
$('#plus').onclick=()=>{qty=Math.min(qty+1,3);update()}
$('#minus').onclick=()=>{qty=Math.max(qty-1,1);update()}
$('#discard').onclick=()=>{
  drafts.delete(draftKey())
  if(!editing)desk.discard()
  load(null)
}
$('#save').onclick=()=>{
  const spec=collect()
  if(spec)download(spec,en)
}
form.oninput=e=>{
  mark.removeAttribute('aria-invalid')
  if(e.target.name==='formula')return choose(blends.findIndex(b=>b.key===e.target.value))
  if(e.target.name==='size')volume=Number(e.target.value)
  update()
}
form.onsubmit=e=>{
  e.preventDefault()
  if(actor?.role==='staff'){desk.open(true);return}
  if(!actor||problem()){update();return}
  const spec=collect()
  if(spec)desk.review({...spec,nickname:drafts.get(draftKey())||''},editing)
}
const desk=counter({en,t,edit:load,remember:name=>{drafts.set(draftKey(),name);update()},done:()=>{
  drafts.delete(draftKey());editing=null
  update()
},send:(action,payload)=>client.send(action,payload)})
for(const node of document.querySelectorAll('[data-orders]'))node.onclick=()=>desk.open(false)
$('[data-studio]').onclick=()=>desk.open(true)
choose(0)
document.documentElement.classList.add('boot')
const client=connect('sillage',(s,a)=>{
  actor=a;store=s
  for(const node of document.querySelectorAll('[data-orders]')){
    if(actor.role==='staff'){
      node.setAttribute('aria-label',t('工作室後台','Workshop'))
      const text=node.querySelector('span')||node
      text.textContent=t('工作室後台','Workshop')
      node.onclick=()=>desk.open(true)
    }
  }
  $('[data-studio]').hidden=!['owner','demo'].includes(a.role)
  desk.sync(s,a)
  update()
})
