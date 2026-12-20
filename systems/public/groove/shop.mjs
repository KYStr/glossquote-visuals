import { lang, connect } from '../client.mjs'
import { turntable } from './turntable.mjs'
import { records,aliases,quote,editions } from './catalog.mjs'

const en = lang === 'en' || location.pathname.startsWith('/en/')
const t = (zh,english) => en ? english : zh
const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
document.documentElement.classList.add('on')
if (en) {
  for (const el of $$('[data-en]')) el.textContent = el.dataset.en
  document.title = 'GROOVE Records | Independent vinyl shop'
  const desc = 'Listen to three original releases from jazz funk to ambient dub and broken beat. Pick a pressing and reserve it for collection.'
  $('meta[name=description]').content = desc
  $('meta[property="og:description"]').content = desc
  $('meta[property="og:title"]').content = document.title
  $('meta[property="og:locale"]').content = 'en_US'
  $('meta[property="og:image:alt"]').content = 'GROOVE turntable and Red Shift sleeve'
  $('link[rel=canonical]').href = $('link[hreflang=en]').href
  $('meta[property="og:url"]').content = $('link[rel=canonical]').href
  $('[data-portfolio]').href = '/?lang=en'
  $('.locale').href = './'
  $('.locale').textContent = '繁中'
  $('.locale').lang = 'zh-Hant'
  $('.art').ariaLabel = 'GROOVE turntable, tonearm and printed sleeve'
  $('#prev').ariaLabel = 'Previous record'
  $('#next').ariaLabel = 'Next record'
  $('#shelf').ariaLabel = 'Record selection'
}
import { sessions } from './sessions.mjs'

const money = n => 'NT$' + n.toLocaleString('en-US')
const byId = id => records.find(r => r.id === id)
const code = i => 'GR–00' + (i+1)
const release = (r,edition) => edition === 'black' ? t('標準黑膠','Black vinyl') : r.limited[+en]
const actionName = {
  held:t('待備貨','On hold'), ready:t('待取片','Ready for pickup'),
  collected:t('已交付','Collected'), cancelled:t('已取消','Cancelled')
}
let selection = 0, track = 0, edition = 'black', playing = false, editing = null
let data, user, sending = false, requestId = crypto.randomUUID(), cancelId = null
const deck = turntable(en, () => audio.start())
const audio = sessions(stop, () => {
  stop()
  $('#sound').textContent = t('無法播放，請確認瀏覽器音訊設定。','Check your browser audio settings.')
})
const alias = $('#alias'), qty = $('#qty'), desk = $('dialog')
for (const name of aliases) alias.add(new Option(name,name))

function element(tag,text,cls) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (cls) node.className = cls
  return node
}
function button(text,handler) {
  const node = element('button',text)
  node.type = 'button'
  node.onclick = handler
  return node
}
function paintSound() {
  $('.play').setAttribute('aria-pressed',playing)
  $('.play span').textContent = playing ? t('停播','Stop') : t('試聽','Listen')
  $$('.tracks button').forEach((b,i) => {
    const active = i === track && playing
    b.classList.toggle('listening',active)
    b.setAttribute('aria-pressed',active)
    b.ariaLabel = (active ? t('停播','Stop') : t('試聽','Listen to'))+' '+records[selection].tracks[i]
  })
  $('#sound').textContent = playing ? records[selection].tracks[track]+'　/　'+records[selection].bpm+' BPM' : ''
}
function stop() {
  audio.stop()
  playing = false
  deck.sound(false)
  paintSound()
}
function listen(i) {
  if (playing && i === track) return stop()
  track = i
  if (!audio.arm(selection,i)) return
  playing = true
  deck.sound(true)
  paintSound()
}
$('.play').onclick = () => listen(track)
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',() => { if (document.hidden && playing) stop() })

function choose(index,initial=false) {
  const change = selection !== index
  const restart = playing && change
  if (restart) stop()
  if (change) {
    edition = 'black'
    track = 0
    selection = index
    deck.select(index)
  }
  const record = records[index]
  const words = record.title.toUpperCase().split(' ')
  $('#album').dataset.id = record.id
  $$('#album span').forEach((span,i) => { span.textContent = words[i] })
  $('#serial').textContent = code(index)
  $('.artist b').textContent = record.artist
  $('.artist span').textContent = record.genre
  $('#index').textContent = '0'+(selection+1)
  $$('[data-album]').forEach((b,i) => b.setAttribute('aria-pressed',index === i))
  $('.jacket img').src = './'+record.id+'.svg'
  $('.jacket img').alt = record.title
  $('.mini img').src = './'+record.id+'-label.svg'
  $('#meta').textContent = code(index)+'　/　12″　33⅓ RPM　STEREO'
  $('#recordTitle').textContent = record.title
  $('#notes').textContent = record.note[+en]
  const tracks = record.tracks.map((name,i) => {
    const node = button('',() => listen(i))
    const title = element('span',name)
    title.prepend(element('small',['A1','A2','B1'][i]))
    node.append(title,$('.play svg').cloneNode(true))
    return node
  })
  $('.tracks').replaceChildren(...tracks)
  $('.editions').replaceChildren(...editions.map(value => {
    const label = element('label')
    const input = element('input')
    input.type = 'radio'
    input.name = 'edition'
    input.value = value
    input.onchange = () => { edition = value; updateQuote() }
    label.append(input,element('span',release(record,value)),element('strong',money(quote(record.id,value))))
    return label
  }))
  if (!initial) $('#problem').textContent = ''
  updateQuote()
  if (restart) listen(0)
  else paintSound()
}
$$('[data-album]').forEach((b,i) => {b.onclick = () => choose(i)})
$('#prev').onclick = () => choose((selection+2)%3)
$('#next').onclick = () => choose((selection+1)%3)
function available(record,choice) {
  if (!data) return 0
  const old = data.orders.find(o => o.id === editing?.id && o.stage === 'held')
  return data.stock[record.id][choice]+(old?.record === record.id && old.edition === choice ? old.qty : 0)
}
function updateQuote() {
  const record = records[selection], amount = Number(qty.value)
  for (const input of $$('.editions input')) {
    const count = available(record,input.value)
    input.checked = edition === input.value
    input.nextElementSibling.textContent = release(record,input.value) + (!data ? '' : count
      ? t(' · 餘 '+count,' · '+count+' left') : t(' · 已售完',' · Sold out'))
    input.disabled = !!data && !count
  }
  const limited = edition === 'color'
  $('.mini').dataset.color = limited ? record.id : ''
  $('.checkout b').textContent = money(quote(record.id,edition)*amount)
  const short = data && available(record,edition) < amount
  $('.checkout span').textContent = short ? t('數量不足','Low stock') : editing ? t('確認修改','Save changes') : t('確認留片','Place hold')
  $('.checkout').disabled = !data || sending || short || user.role === 'staff'
  $('#discard').hidden = !editing
  $('#formTitle').textContent = editing ? t('修改留片 ','Edit hold ')+editing.id : t('預留門市取片','Reserve for pickup')
}
qty.onchange = updateQuote
choose(0,true)

function edit(order) {
  editing = order ? { id:order.id, revision:order.revision } : null
  if (order) {
    choose(records.findIndex(r => r.id === order.record))
    alias.value = order.alias
    edition = order.edition
  }
  qty.value = order?.qty || 1
  $('#problem').textContent = ''
  updateQuote()
  if (order) {
    $('#press').scrollIntoView()
    $('.editions input:checked').focus({preventScroll:true})
  }
}
$('#discard').onclick = () => edit(null)
function download(order) {
  const record = byId(order.record)
  const lines = ['GROOVE　刻室', t('留片明細','Pickup receipt')+'  /  '+order.id,
    order.alias+'　·　'+actionName[order.stage], '', record.artist+'  /  '+record.title,
    code(records.indexOf(record))+'  ·  12″  ·  33⅓ RPM  ·  '+release(record,order.edition),
    money(quote(order.record,order.edition))+' × '+order.qty+' = '+money(order.total),'',
    ...record.tracks.map((name,i) => ['A1','A2','B1'][i]+'  '+name),'',
    t('概念商店試用，無實際交易或取貨。','Demo shop only. No actual payment or pickup.')]
  const url = URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}))
  const a = element('a')
  a.href = url
  a.download = order.id+'-'+(en ? 'en':'zh-Hant')+'.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url),3000)
}
const ref = ({id,revision}) => ({id,revision})
function ticket(order,staff=false) {
  const r = byId(order.record)
  const item = element('article',undefined,'ticket'), cover = element('img')
  cover.src = './'+r.id+'.svg'
  cover.alt = ''
  const text = element('div')
  text.append(element('small',order.id+' · '+order.alias),element('h3',actionName[order.stage]),
    element('p',r.title+' / '+release(r,order.edition)+' × '+order.qty+(staff ? '' : ' · '+money(order.total))))
  const actions = element('div',undefined,'ops')
  if (staff) {
    if (order.stage === 'held') actions.append(button(t('備貨完成','Mark ready'),() => send('prepare',ref(order),true)))
    if (order.stage === 'ready') actions.append(button(t('確認交付','Hand over'),() => send('collect',ref(order),true)))
  } else {
    if (order.stage === 'held') {
      if (cancelId === order.id) {
        actions.append(button(t('確認取消留片','Confirm cancellation'),() => send('cancel',ref(order))),
          button(t('保留訂單','Keep hold'),() => { cancelId = null; renderOrders() }))
      } else {
        actions.append(button(t('修改','Edit'),() => edit(order)),
          button(t('取消留片','Cancel hold'),() => { cancelId = order.id; renderOrders(); $('.confirm-cancel').focus() }))
      }
    }
    actions.append(button(t('下載明細','Download'),() => download(order)))
  }
  if (!staff && order.stage === 'held' && cancelId === order.id) actions.firstElementChild.className = 'confirm-cancel'
  if (actions.childElementCount) text.append(actions)
  item.append(cover,text)
  return item
}
function renderOrders() {
  const staff = user.role === 'staff', guest = user.role === 'guest'
  const mine = data.orders.filter(o => guest || o.buyer === user.id)
  $('#count').textContent = mine.filter(o => ['held','ready'].includes(o.stage)).length
  $('.account').hidden = $('#holds').hidden = $('#reserve').hidden = $('.choose').hidden = staff
  $('#desk').hidden = guest
  const receipts = $('.receipts')
  if (mine.length) receipts.replaceChildren(...mine.map(o => ticket(o)))
  else {
    const link = element('a', t('挑選唱片 ↗','Browse vinyl ↗'),'link')
    link.href = '#shelf'
    receipts.replaceChildren(element('p',t('還沒有留片單。請選一張唱片，挑好版本後再預留。','No holds yet. Pick a record and choose a pressing.')), link)
  }
  if (!guest) $('#queue').replaceChildren(...data.orders.map(o => ticket(o,true)))
  if (editing && !mine.some(o => o.id === editing.id && o.revision === editing.revision && o.stage === 'held')) {
    if (!sending) $('#problem').textContent = t('這筆留片已有變更。請從我的留片重新開啟。','This hold changed. Reopen it in My holds.')
  }
  updateQuote()
}
const api = connect('groove',(newState,actor={role:'demo',id:'demo'}) => {
  const first = !data
  data = newState
  user = actor
  renderOrders()
  if (first && user.role === 'staff') desk.showModal()
})
$('#desk').onclick = () => { if (user && user.role !== 'guest') desk.showModal() }
$('.close').onclick = () => desk.close()
async function send(action,payload,staff=false) {
  if (sending) return
  sending = true
  updateQuote()
  const message = $(staff ? '#staffAlert' : action === 'cancel' ? '#message' : '#problem')
  message.textContent = ''
  try {
    await api.send(action,payload)
    if (staff) {
      message.textContent = payload.id+'　'+actionName[action === 'prepare' ? 'ready':'collected']
      return
    }
    if (action === 'place') requestId = crypto.randomUUID()
    if (editing?.id === payload.id || action === 'revise') edit(null)
    cancelId = null
    $('#message').textContent = {
      place:t('已預留。請等店員備妥後，憑單號與代號取片。','On hold. Once ready, show the hold number and alias for pickup.'),
      revise:t('留片明細已更新。','Hold updated.'),cancel:t('已取消，庫存已退回。','Cancelled. Stock returned.')
    }[action]
    $('#holds h2').focus()
    $('#holds').scrollIntoView()
  } catch(error) {
    message.textContent = error.message
  } finally {
    sending = false
    updateQuote()
  }
}
$('#reserve').onsubmit = event => {
  event.preventDefault()
  if (!data || sending || user.role === 'staff') return
  send(editing ? 'revise':'place', {
    ...(editing || {requestId}), record:records[selection].id, edition, alias:alias.value, qty:Number(qty.value)
  })
}
