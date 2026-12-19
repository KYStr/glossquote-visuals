import {connect,lang} from '../client.mjs'
import {products} from './furniture.mjs'
import {dimensions,find,money,variant} from './catalog.mjs'
import {walkthrough} from './walk.mjs'
import {workspace} from './orders.mjs'

const en=lang==='en',t=(zh,english)=>en?english:zh,$=s=>document.querySelector(s)
const name=o=>t(o.zh,o.en)
if(en){
  document.title='FORMA · Taiwanese furniture & room preview'
  for(const node of document.querySelectorAll('[data-en]'))node.textContent=node.dataset.en
  for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',node.dataset.label)
  $('.portfolio').href='/?lang=en'
  Object.assign($('#language'),{href:'./',lang:'zh-Hant',hreflang:'zh-Hant',textContent:'繁中'})
  const desc='Explore the sunlit Taipei showroom. Choose furniture and finishes, try pieces at home and book a viewing.'
  $('[name="description"]').content=desc
  const root=$('link[hreflang="en"]').href
  $('link[rel="canonical"]').href=root
  for(const [k,v] of Object.entries({locale:'en_US',title:document.title,description:desc,url:root,image:root+'cover.webp'}))
    $('meta[property="og:'+k+'"]').content=v
}
const finishes=Object.fromEntries(products.map(p=>[p.id,p.finishes[0].id]))
let selected=0,toastId
function toast(text){
  const el=$('#toast')
  el.hidden=false
  el.textContent=text
  clearTimeout(toastId)
  toastId=setTimeout(()=>{el.hidden=true},2600)
}
$('.fm-list-link').addEventListener('click',()=>{$('#toast').hidden=true})
const work=workspace({connect,en,t,name,toast})
const tour=walkthrough(t,finishes,select)

// Chrome may omit its compatibility click after a captured canvas drag.
// Respect native keyboard, mouse and assistive activation. For touch, finish
// a tap only on the same control, inside its bounds, without a scroll or drag.
const panel=$('.fm-view')
let touch,activated
panel.addEventListener('pointerdown',event=>{
  activated=null
  touch=null
  if(!event.isPrimary||event.pointerType!=='touch'||event.button!==0)return
  const button=event.target.closest('button:not(:disabled):not([data-step])')
  if(button)touch={button,id:event.pointerId,x:event.clientX,y:event.clientY}
})
panel.addEventListener('pointercancel',()=>{touch=null})
panel.addEventListener('pointerup',event=>{
  if(!touch||event.pointerId!==touch.id)return
  const {button,x,y}=touch
  touch=null
  const r=button.getBoundingClientRect(),u=event.clientX,v=event.clientY
  if(Math.hypot(u-x,v-y)>10||u<r.left||u>r.right||v<r.top||v>r.bottom||button.disabled)return
  activated=button
  button.focus({preventScroll:true})
  button.click()
})
panel.addEventListener('click',event=>{
  if(activated&&event.detail>0&&activated===event.target.closest('button')){
    activated=null
    event.stopImmediatePropagation()
    event.preventDefault()
  }
},true)
function select(i,opening=false){
  selected=i
  update()
  tour.select(i,opening)
}
function choose(sku,finish){
  finishes[sku]=finish
  const i=products.indexOf(find(sku))
  tour.change(i,finish)
  paintSwatches()
  const article=$('#collection').children[i]
  article.querySelector('img').src='./'+finish+'.webp'
  article.querySelector('img').alt=name(find(sku))+' · '+name(variant(sku,finish))
}
function paintSwatches(){
  const p=products[selected],f=finishes[p.id]
  $('#finish').textContent=name(variant(p.id,f))
  for(const b of $('#swatches').children)b.setAttribute('aria-pressed',b.dataset.finish===f)
}
function update(){
  const p=products[selected]
  $('#position').textContent='0'+(selected+1)
  $('#price').textContent=money(p.price)
  $('#product').textContent=name(p)
  $('#dimensions').textContent=t('寬 '+p.width+' × 深 '+p.depth+' × 高 '+p.height+' cm',
    'W '+p.width+' × D '+p.depth+' × H '+p.height+' cm')
  $('#swatches').replaceChildren(...p.finishes.map(f=>{
    const b=document.createElement('button')
    b.setAttribute('aria-label',name(f))
    b.title=name(f)
    b.dataset.finish=f.id
    b.style.setProperty('--tone',f.tone)
    b.onclick=()=>choose(p.id,f.id)
    return b
  }))
  paintSwatches()
}
products.forEach((p,i)=>{
  const article=$('#collection').children[i]
  article.querySelector('h3').textContent=name(p)
  article.querySelector('p').textContent=dimensions(p)+' · '+money(p.price)
  article.querySelector('img').alt=name(p)+' · '+name(p.finishes[0])
  const intro=document.createElement('p'),link=document.createElement('button')
  intro.textContent=t(...p.use)
  link.dataset.show=p.id
  link.className='fm-text'
  link.textContent=t('看材質與試擺 ↗','Finishes & room preview ↗')
  link.setAttribute('aria-label',name(p)+' · '+link.textContent)
  link.onclick=()=>{
    select(i)
    $('#showroom').scrollIntoView()
    $('#swatches [aria-pressed=true]').focus({preventScroll:true})
  }
  article.append(intro,link)
})
$('#prev').onclick=()=>select((selected+3)%4)
$('#next').onclick=()=>select((selected+1)%4)
$('#add').onclick=()=>{
  const {id}=products[selected]
  work.add(id,finishes[id])
}
$('#place').onclick=async()=>{
  const trigger=$('#place'),sku=products[selected].id
  trigger.disabled=true
  tour.block(true)
  try{
    const {openRoom}=await import('./room.mjs')
    await openRoom({sku,finish:finishes[sku],lang,add:work.add})
  }catch{
    toast(t('試擺暫時無法開啟，仍可選材與加入清單。','Room preview unavailable. You can still choose finishes and add pieces.'))
  }finally{
    trigger.disabled=false
    trigger.focus({preventScroll:true})
    tour.block(false)
  }
}
document.documentElement.classList.add('forma-ready')
update()
