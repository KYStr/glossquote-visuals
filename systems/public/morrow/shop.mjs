import { connect, lang } from '../client.mjs'
import { flowers, sizes, stages, transitions, quote, localDay } from './collection.mjs'
import { printCard, downloadCard, prepared } from './card.mjs'

const $ = selector => document.querySelector(selector)
const all = selector => document.querySelectorAll(selector)
const en = lang === 'en'
const t = (zh, english) => en ? english : zh
const name = entry => t(...entry.name)
const money = value => 'NT$ ' + value.toLocaleString('en-US')
function tag(type, text, style) {
  const node = document.createElement(type)
  if (text) node.textContent = text
  if (style) node.className = style
  return node
}

if (en) {
  document.title = 'MORROW 暮枝 | Late-night floral atelier in Taipei'
  const description = 'Choose a seasonal bouquet, add a personal card and reserve a pickup at our Taipei studio until 11 pm.'
  const url = $('link[hreflang="en"]').href
  $('link[rel="canonical"]').href = url
  $('meta[name="description"]').content = description
  $('meta[property="og:url"]').content = url
  $('meta[property="og:title"]').content = document.title
  $('meta[property="og:description"]').content = description
  $('meta[property="og:image:alt"]').content = $('.still img').dataset.alt
  $('meta[property="og:locale"]').content = 'en_US'
  $('.portfolio').href = '/?lang=en'
  Object.assign($('#language'),{textContent:'繁中',lang:'zh-Hant',ariaLabel:'繁體中文',href:'./'})
  for (const node of all('[data-en]')) node.textContent = node.dataset.en
  for (const node of all('[data-alt]')) node.alt = node.dataset.alt
  for (const node of all('[data-ph]')) node.placeholder = node.dataset.ph
  $('.menu').ariaLabel = 'Menu'
  $('.close').ariaLabel = 'Close'
}
const header = $('header')
const menu = $('.menu')
const narrow = matchMedia('(max-width:760px)')
function toggleMenu(open) {
  header.classList.toggle('open',open)
  menu.setAttribute('aria-expanded', String(open))
}
function configureMenu() {
  header.classList.add('menu-ready')
  menu.hidden = !narrow.matches
  toggleMenu(false)
}
configureMenu()
narrow.addEventListener('change',configureMenu)
menu.onclick = () => {
  const open = !header.classList.contains('open')
  toggleMenu(open)
  if (open) $('#links a').focus({preventScroll:true})
}
document.addEventListener('click',event => {
  if (!menu.contains(event.target)) toggleMenu(false)
})
document.addEventListener('keydown',event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    toggleMenu(false)
    menu.focus()
  }
})
header.addEventListener('focusout',event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) toggleMenu(false)
})


const form = $('#order')
const fields = form.elements
const book = $('#records')
const question = $('#question')
const receiptList = $('#receipts')
const notice = $('#status')
const issue = $('#problem')
const mine = $('#mine')
const nextStep = Object.entries(transitions)
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x=>x.toString(16).padStart(2,'0')).join('')
let editing, cancelCode, state, actor, busy = false, studio = false, proofTimer
let token = newToken()
let lastFlower, lastMessage
function makeOptions(group, list) {
  const holder = $('#'+group+'s')
  for (const [key, entry] of Object.entries(list)) {
    const label = tag('label')
    const input = tag('input')
    Object.assign(input, {type:'radio',name:group,value:key,defaultChecked:!holder.childElementCount})
    const face = tag('span')
    if (group === 'flower') {
      const image = tag('img')
      Object.assign(image,{alt:'',loading:'lazy',src:'./'+key+'.webp'})
      face.append(image)
    }
    const sub = group === 'flower' ? money(entry.price) : entry.width+' cm'
    face.append(name(entry),tag('small',sub))
    label.append(input,face)
    holder.append(label)
  }
}
makeOptions('flower',flowers)
makeOptions('size',sizes)

function refreshDates() {
  const today = Date.now()
  fields.day.min = localDay(1,today)
  fields.day.max = localDay(30,today)
}
refreshDates()
fields.day.defaultValue = fields.day.min
fields.day.onfocus = refreshDates
function updateProof() {
  const { flower, message } = fields
  if (flower.value === lastFlower && message.value === lastMessage) return
  $('#proof').src = printCard(flower.value,message.value)
  lastFlower = flower.value
  lastMessage = message.value
  $('#proof').alt = t('花卡預覽','Card preview')+' · '+name(flowers[flower.value])+' '+message.value
}
function updateForm() {
  $('#amount').value = money(quote(fields.flower.value,fields.size.value))
  const message = fields.message.value
  $('#length').textContent = message.length+' / 80'
  fields.message.setCustomValidity(message.split('\n').length > 5 ? t('花卡最多五行','Use at most five lines') : '')
  clearTimeout(proofTimer)
  proofTimer = setTimeout(updateProof,110)
}
prepared.then(() => {
  lastFlower = undefined
  updateProof()
},updateProof)
form.oninput = event => {
  issue.textContent = ''
  if (event.target !== fields.day && event.target !== fields.alias) updateForm()
}
$('#save').onclick = () => downloadCard(fields.flower.value, fields.message.value)

for (const link of all('[data-flower]')) {
  link.onclick = () => {
    fields.flower.value = link.dataset.flower
    updateForm()
  }
}

function editMode(order) {
  editing = order?.code
  if (order) {
    for (const key of ['day','alias','message','size','flower']) fields[key].value = order[key]
  } else {
    form.reset()
    refreshDates()
    fields.day.value = fields.day.min
  }
  token = newToken()
  $('#discard').hidden = !editing
  $('#custom-title').textContent = editing ? t('修改花禮','Edit order')+' · '+editing : t('訂製花禮','Your bouquet')
  $('#submit span').textContent = editing ? t('儲存修改','Save changes') : t('確認留單','Place order')
  issue.textContent = ''
  updateForm()
}
$('#discard').onclick = () => editMode()
function openForm(order) {
  book.close()
  if (order) editMode(order)
  $('#compose').scrollIntoView()
  $('#flowers input:checked').focus({preventScroll:true})
}

const own = order => actor.role === 'guest' || order.customer === actor.id
const active = order => !['collected','cancelled'].includes(order.stage)
function receive(current, user = { role:'demo',id:'demo' }) {
  const initial = !state
  state = current
  actor = user
  const staff = actor.role === 'staff'
  mine.hidden = staff
  for (const button of all('[data-studio]')) button.hidden = actor.role === 'guest'
  form.hidden = staff
  $('.staff-note').hidden = !staff
  const count = current.orders.filter(order=>own(order) && active(order)).length
  $('#mine b').textContent = count
  $('#mine b').hidden = !count
  refreshDates()
  if (initial) {
    updateForm()
    if (staff) openBook(true)
  }
  if (book.open) drawBook()
  if (editing && !current.orders.some(order=>order.code === editing && order.stage === 'requested')) {
    issue.textContent = t('花房已更新這份訂單，無法再修改。請查看我的花禮。','The studio updated this order. It can no longer be edited. Check My orders.')
  }
}
const api = connect('morrow',receive)

async function send(action,payload,onSuccess) {
  if (busy) return
  busy = true
  const feedback = book.open ? notice : issue
  feedback.textContent = t('正在儲存…','Saving…')
  $('#submit').disabled = true
  receiptList.inert = true
  try {
    const next = await api.send(action,payload)
    feedback.textContent = ''
    onSuccess(next)
  } catch (error) {
    feedback.textContent = error.message
    feedback.scrollIntoView({block:'nearest'})
  } finally {
    busy = false
    $('#submit').disabled = false
    receiptList.inert = false
  }
}

form.onsubmit = event => {
  event.preventDefault()
  if (!state || busy || actor.role === 'staff') return
  const data = Object.fromEntries(new FormData(form))
  const code = editing
  if (code) data.code = code
  else data.requestId = token
  send(code ? 'amend' : 'place',data,next => {
    const result = code ? next.orders.find(order=>order.code === code) : next.orders[0]
    editMode()
    openBook(false)
    notice.textContent = (code ? t('已修改花禮','Order updated') : t('已留單，取件編號','Order placed · pickup code'))+' '+result.code
    reveal(result.code)
  })
}

function reveal(code) {
  requestAnimationFrame(() => {
    if (!book.open) return
    const article = [...receiptList.children].find(item=>item.dataset.code === code)
    if (article) {
      article.focus({preventScroll:true})
      article.scrollIntoView({block:'nearest'})
    }
  })
}
function addButton(holder, label, click, style = 'line') {
  const button = tag('button',label,style)
  button.type = 'button'
  button.onclick = click
  holder.append(button)
}
function changeStage(action,code) {
  send(action,{code},next => {
    const updated = next.orders.find(o=>o.code === code)
    notice.textContent = code+' · '+t(...stages[updated.stage])
    if (editing === code && action === 'cancel') editMode()
    reveal(code)
  })
}
function receipt(order) {
  const { code,stage,alias,flower,size,day,total,message } = order
  const article = tag('article')
  article.dataset.code = code
  article.tabIndex = -1
  const heading = tag('h3',code)
  heading.append(tag('span', t(...stages[stage])))
  const ticket = tag('div',null,'ticket')
  const image = tag('img')
  Object.assign(image,{alt:'',src:'./'+flower+'.webp',loading:'lazy'})
  ticket.append(image,tag('p',[
    name(flowers[flower])+' · '+name(sizes[size])+' '+sizes[size].width+' cm · '+money(total).replace(' ','\u00a0'),
    day+'  16:00 – 23:00',
    t('取件別名','Pickup alias')+'  '+alias,
  ].join('\n')))
  article.append(heading,ticket)
  if (message) article.append(tag('p',message,'message'))
  const actions = tag('div',null,'actions')
  addButton(actions,t('下載花卡','Download card'),()=>downloadCard(flower,message,code))
  if (stage === 'requested' && !studio) {
    addButton(actions,t('修改','Edit'),()=>openForm(order))
    addButton(actions,t('取消留單','Cancel order'),()=>{
      cancelCode = code
      $('#question p').textContent = code+' · '+name(flowers[flower])+' · '+day
      question.showModal()
    })
  }
  if (studio) {
    const transition = nextStep.find(([,step])=>step.from === stage)
    if (transition) {
      const [action,step] = transition
      addButton(actions,t(...step.label),()=>changeStage(action,code),'cta')
    }
  }
  article.append(actions)
  return article
}
function drawBook() {
  const focused = document.activeElement?.closest('article')?.dataset.code
  const orders = studio ? [...state.orders].sort((a,b)=>
    Number(active(b))-Number(active(a)) || a.day.localeCompare(b.day)) : state.orders.filter(own)
  receiptList.replaceChildren(...orders.map(receipt))
  if (!orders.length) receiptList.append(tag('p',t('還沒有花禮紀錄。','No orders yet.')))
  if (!studio) addButton(receiptList,t('回到訂製花禮','Design a bouquet'),()=>openForm())
  if (focused) reveal(focused)
}
function openBook(isStudio) {
  if (!state || (isStudio && actor.role === 'guest') || (!isStudio && actor.role === 'staff')) return
  studio = isStudio
  $('#book-title').textContent = studio ? t('花房工作台','Florist workspace') : t('我的花禮','My orders')
  notice.textContent = ''
  drawBook()
  if (!book.open) book.showModal()
  book.scrollTop = 0
}
mine.onclick = () => openBook(false)
for (const button of all('[data-studio]')) button.onclick = () => openBook(true)
$('.close').onclick = () => book.close()
$('#keep').onclick = () => question.close()
$('#confirm').onclick = () => {
  question.close()
  changeStage('cancel',cancelCode)
}
$('#refresh').onclick = async () => {
  try {
    await api.refresh()
    notice.textContent = t('已更新進度。','Orders refreshed.')
  } catch (error) { notice.textContent = error.message }
  book.scrollTop = 0
}
