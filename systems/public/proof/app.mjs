import { connect, lang } from '../client.mjs'
import { calculate, limits, taipeiDay, contractFor, initialClient } from './quote.mjs'
import { t, title, header, paper, el, icon, button, symbol, service, nt, money, ver, customer } from './ui.mjs'
import { panel, comparison, picker, confirmation } from './panel.mjs'

import { office, officeForm, documentView, officeMessages, canBill } from './studio.mjs'

const $ = selector => document.querySelector(selector)
const bar = $('#bar')
const main = $('#workspace')
const dialog = $('#dialog')
const notice = $('#notice')
const url = new URL(location.href)
const demo = {role:'demo',id:'demo'}
let actor = demo
let role = url.searchParams.get('view') || 'designer'
let documentPart = null
function allowedView(view) {
  if (actor.role === 'guest') return 'client'
  if (view === 'office') return 'office'
  return view === 'client' && actor.role !== 'staff' ? 'client' : 'designer'
}
let state, draft, quote, versions, pending, dialogAction, timeout
let today = taipeiDay()
const latest = () => state.versions.at(-1)
const editKey = () => 'proof:edits:' + actor.id
document.title = title

function inform(message, error = false) {
  clearTimeout(timeout)
  notice.replaceChildren(icon(error ? 'close' : 'check'),message)
  notice.classList.toggle('error',error)
  timeout = setTimeout(() => notice.replaceChildren(), error ? 6300 : 3500)
}

// Keep local input separate from the last accepted server snapshot, even on focus refresh.
function cache(name, value) {
  try {
    if (value) sessionStorage.setItem(name, JSON.stringify(value))
    else sessionStorage.removeItem(name)
  } catch { /* The active tab still retains its in-memory draft. */ }
}

function read(name) {
  try { return JSON.parse(sessionStorage.getItem(name)) }
  catch { return null }
}

function receive(next, account = demo) {
  const changed = state?.id !== next.id || actor.id !== account.id || actor.role !== account.role
  actor = account
  role = allowedView(role)
  if (changed) {
    documentPart = null
    draft = actor.role !== 'guest' && read(editKey())
    if (draft?.id !== next.id) draft = null
  }
  const current = next.versions.at(-1)
  const previous = state
  state = { ...next,contract:current && contractFor(next.number,current) }
  if (canBill(actor.role)) {
    state.client ??= { ...initialClient }
    state.ledger ??= []
  }
  if (!pending) {
    const interrupted = dialog.open
    const business = interrupted && !changed && dialog.querySelector('.business-form')
    const sameQuote = !changed && JSON.stringify(previous.versions) === JSON.stringify(next.versions)
    if (business) {
      const affected = dialogAction === 'updateClient' ? 'client' : 'ledger'
      if (!sameQuote || JSON.stringify(previous[affected]) !== JSON.stringify(state[affected])) {
        const issue = dialog.querySelector('.form-error')
        issue.textContent = t('其他人已更新資料。請保留輸入內容，關閉後核對再操作。','Details changed. Copy your input, then reopen and verify the latest data.')
        business.querySelector('[type=submit]').disabled = true
      }
      draw(true)
      return
    }
    if (sameQuote && role !== 'office' && documentPart === null &&
        previous.client?.name === state.client?.name) return
    draw()
    if (interrupted) inform(t('資料已更新，請核對目前版本。','The quote changed. Review the current version.'),true)
  }
}
const api = connect('proof', receive)

function dirty() {
  if (!draft) draft = {id:state.id,base:JSON.stringify(latest()),value:quote}
  Object.assign(quote,calculate(quote))
  if (JSON.stringify(quote) === draft.base) draft = null
  cache(editKey(),draft)
  const save = $('.save span')
  if (save) save.textContent = draft ? t('儲存草稿 •','Save draft •') : t('儲存草稿','Save draft')
}

function conflict() {
  return draft && draft.base !== JSON.stringify(latest())
}

const summaryVisibility = new IntersectionObserver(([entry]) => {
  const quick = $('.quick')
  if (entry.target === $('.summary') && quick) quick.hidden = entry.isIntersecting || entry.boundingClientRect.top < 0
})

function mobileSummary() {
  const summary = $('.summary')
  const labels = {
    send:t('折扣與送出','Review & send'), client:t('檢閱選項','Review options'),
    'compare-current':t('檢視明細','Details'), approve:t('回覆報價','Respond'), revise:t('修訂報價','Revise'),
    print:t('定稿選項','Final quote'), designer:t('查看進度','View status'),
  }
  const quick = el('div','quick',
    el('div','',el('small','',ver(quote.version) + ' · ' + $('.status').textContent),
      el('strong','total',nt(quote.total))),
    button('summary','',labels[$('.primary').dataset.action],icon('down',16)))
  main.append(quick)
  summaryVisibility.disconnect()
  summaryVisibility.observe(summary)
}

function draw(keepForm = false) {
  if (!keepForm) dialog.close()
  today = taipeiDay()
  role = allowedView(role)
  bar.replaceChildren(header(role,actor.role))
  main.classList.toggle('in-office',role === 'office' || documentPart !== null)
  if (!latest()) {
    main.replaceChildren(el('article','paper book',el('h1','',t('等待報價','Awaiting a quote'))))
    return
  }
  if (documentPart !== null && state.contract && (!documentPart || canBill(actor.role))) {
    quote = latest()
    main.replaceChildren(...documentView(state,quote,documentPart,role))
    return
  }
  documentPart = null
  if (role === 'office') {
    quote = latest()
    main.replaceChildren(...office(state,quote,actor.role))
    return
  }
  const edit = role === 'designer' && latest().status === 'draft'
  const local = edit && draft && !conflict()
  versions = state.versions.filter(v => role === 'designer' || v.status !== 'draft')
  quote = local ? draft.value : structuredClone(versions.at(-1))
  versions[versions.length - 1] = quote
  main.replaceChildren(paper(state,quote,edit),panel(versions,quote,role,latest(),actor.role))
  mobileSummary()
  if (edit) {
    $('[type=date]').min = today
    if (draft && !conflict()) dirty()
    updateNumbers()
  }
  if (role === 'designer' && conflict()) {
    const alert = el('div',{class:'conflict',role:'alert'},
      el('span','',t('另一頁已更新報價。目前顯示最新資料，你的未儲存內容仍保留在此頁。','The quote changed in another tab. Your edits are preserved separately.')),
      button('local','cancel',t('核對我的內容','Review my edits')),
      edit && button('recover','cancel',t('套用我的內容','Restore my edits')),
      button('discard','confirm-action',t('採用最新版','Keep latest')))
    main.prepend(alert)
    if (edit) {
      $('.paper').inert = true
      $('.summary').inert = true
    }
  }
}

function valid(value,field) {
  return Number.isInteger(value) && value >= (field === 'discount' ? 0 : 1) && value <= limits[field]
}
function showNumber(selector,value) {
  document.querySelectorAll(selector).forEach(node => {node.textContent = value})
}
function updateNumbers() {
  let ok = valid(quote.discount,'discount')
  quote.items.forEach(({price,quantity},i) => {
    const row = $('.items').children[i]
    const complete = valid(price,'price') && valid(quantity,'quantity')
    row.querySelector('.amount b').textContent = complete ? money(price * quantity) : '—'
    row.querySelector('[data-action=minus]').disabled = !quantity || quantity <= 1
    row.querySelector('[data-action=plus]').disabled = quantity >= limits.quantity
    ok &&= complete
  })
  for (const input of main.querySelectorAll('input[data-field]')) {
    const field = input.dataset.field
    const value = field === 'discount' ? quote.discount : quote.items[input.closest('li')?.dataset.index]?.[field]
    const good = field === 'validUntil' ? /^\d{4}-\d{2}-\d{2}$/.test(quote.validUntil) && quote.validUntil >= today : valid(value,field)
    input.setAttribute('aria-invalid', String(!good))
  }
  showNumber('.subtotal',ok ? money(quote.subtotal) : '—')
  showNumber('.deduction',ok ? '−' + money(quote.deduction) : '—')
  showNumber('.grand strong',ok ? money(quote.total) : '—')
  showNumber('.total, .history li:first-child .entry strong',ok ? nt(quote.total) : '—')
  showNumber('.discount-label',t('折扣 ','Discount ') + (valid(quote.discount,'discount') ? quote.discount + '%' : '—'))
  $('.grand').classList.toggle('compact', money(quote.total).length > 8)
}

function checkDraft() {
  today = taipeiDay()
  updateNumbers()
  const invalid = $('[aria-invalid=true]')
  if (!invalid) return true
  const messages = {
  ...officeMessages,
    price:t('單價請填 1 至 9,999,999 的整數。','Enter a whole unit price from 1 to 9,999,999.'),
    quantity:t('數量請填 1 至 999 的整數。','Enter a whole quantity from 1 to 999.'),
    discount:t('折扣請填 0 至 100 的整數。','Enter a whole discount from 0 to 100.'),
    validUntil:t('有效期限請選今天或之後的日期。','Choose today or a later expiry date.'),
  }
  invalid.focus()
  inform(messages[invalid.dataset.field],true)
  return false
}

function openDialog(id, [label, body]) {
  notice.replaceChildren()
  dialogAction = id
  dialog.replaceChildren(el('div','dialog-head',el('h2',{id:'dialog-title'},label),
    symbol('close','close','close',t('關閉','Close'))),body)
  dialog.showModal()
  dialog.querySelector('textarea')?.focus()
}

const messages = {
  ...officeMessages,
  save:t('已儲存草稿。','Draft saved.'),
  send:t('已送交客戶檢閱。','Sent for client review.'),
  revise:t('已建立新版草稿，請編輯後重送。','Revision ready. Edit and resend the draft.'),
  request:t('已送出修改需求。','Changes requested.'),
  approve:t('已簽核並鎖定報價。','Quote approved and locked.'),
}
const noteKey = () => 'proof:note:' + actor.id + ':' + state.id + ':' + quote.version

async function submit(id, payload) {
  if (pending) return
  pending = id
  const oldState = state
  const previousNote = noteKey()
  main.inert = bar.inert = true
  dialog.querySelectorAll('button, textarea').forEach(node => {node.disabled = true})
  try {
    await api.send(id, { version:quote.version, ...payload })
    if (id === 'save' || id === 'send') {
      draft = null
      cache(editKey(),null)
    }
    if (id === 'request' || id === 'approve') cache(previousNote,null)
    draw()
    if (role !== 'office' && id !== 'save') window.scrollTo(0,0)
    inform(messages[id])
  } catch (error) {
    if (state !== oldState) draw()
    if (dialog.open) $('.form-error').textContent = error.message
    else inform(error.message,true)
  } finally {
    main.inert = bar.inert = false
    dialog.querySelectorAll('button, textarea').forEach(node => {node.disabled = false})
    pending = null
  }
}

function changeRow(index, action, id) {
  const item = quote.items[index]
  if (action === 'choose') {
    const fresh = {service:id,quantity:1,price:service(id).price}
    if (index == null) {
      index = quote.items.length
      quote.items.push(fresh)
    } else quote.items[index] = fresh
  } else if (action === 'remove') {
    quote.items.splice(index,1)
    index = Math.min(index,quote.items.length - 1)
  } else {
    item.quantity = Math.min(limits.quantity,Math.max(1,(Number(item.quantity) || 0) + (action === 'plus' ? 1 : -1)))
    dirty()
    $('.items').children[index].querySelector('[data-field=quantity]').value = item.quantity
    updateNumbers()
    return
  }
  dirty()
  draw()
  $('.items').children[index].querySelector('select').focus()
}

main.addEventListener('focusin', ({target}) => {
  if (target.dataset.field === 'price') {
    target.value = target.value.replaceAll(',','')
    target.select()
  }
})
main.addEventListener('focusout', ({target}) => {
  if (target.dataset.field === 'price' && /^\d+$/.test(target.value)) target.value = money(Number(target.value))
})
main.addEventListener('input', ({target}) => {
  if (!target.matches('input[data-field]')) return
  const field = target.dataset.field
  const item = target.closest('li')
  const owner = item ? quote.items[item.dataset.index] : quote
  const raw = target.value
  if (field === 'validUntil') owner[field] = raw
  else owner[field] = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw) ? Number(raw.replaceAll(',','')) : raw
  dirty()
  updateNumbers()
})
main.addEventListener('change', ({target}) => {
  if (target.matches('select')) changeRow(Number(target.closest('li').dataset.index),'choose',target.value)
})

dialog.addEventListener('input', ({target}) => {
  if (dialogAction === 'request' && target.matches('textarea')) cache(noteKey(),target.value)
})
dialog.addEventListener('submit', event => {
  event.preventDefault()
  if (event.target.matches('.business-form')) {
    if (event.target.querySelector('[type=submit]').disabled) return
    const data = Object.fromEntries(new FormData(event.target))
    if (event.target.dataset.part) data.installment = Number(event.target.dataset.part)
    if (data.amount != null) data.amount = Number(data.amount)
    return submit(dialogAction,data)
  }
  const text = dialog.querySelector('textarea')?.value
  if (text != null && !text.trim()) {
    $('.form-error').textContent = t('請填寫修改需求。','Describe your requested changes.')
    return
  }
  submit(dialogAction, text == null ? {} : {note:text})
})

function switchRole(id) {
  role = allowedView(id)
  documentPart = null
  if (role === 'designer') url.searchParams.delete('view')
  else url.searchParams.set('view',role)
  history.replaceState(null,'',url)
  draw()
  window.scrollTo(0,0)
  bar.querySelector('[aria-pressed=true]').focus({preventScroll:true})
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]')
  if (!control || pending) return
  const {action, version, service:id} = control.dataset
  switch (action) {
    case 'client': case 'designer': case 'office': return switchRole(action)
    case 'compare-current': return openDialog(action,comparison(quote,quote))
    case 'contract': case 'invoice':
      if (!state.contract) return
      if (action === 'invoice' && (!canBill(actor.role) ||
        !state.ledger.some(b => b.id === Number(control.dataset.part)))) return
      documentPart = action === 'contract' ? 0 : Number(control.dataset.part)
      draw()
      window.scrollTo(0,0)
      return
    case 'updateClient': case 'issue': case 'recordPayment': case 'remind':
      if (role !== 'office' || (action !== 'updateClient' && !canBill(actor.role))) return
      return openDialog(action,officeForm(action,state,actor.role,Number(control.dataset.part)))
    case 'close': return dialog.close()
    case 'summary': {
      const destination = $('.conflict') || $('.summary')
      destination.scrollIntoView({block:'center'})
      destination.querySelector('button').focus({preventScroll:true})
      return
    }
    case 'add': return openDialog(action,picker(quote))
    case 'choose': return changeRow(null,action,id)
    case 'minus': case 'plus': case 'remove':
      return changeRow(Number(control.closest('li').dataset.index),action)
    case 'save': case 'send':
      if (checkDraft()) {
        const {items,discount,validUntil} = quote
        submit(action,{items,discount,validUntil})
      }
      return
    case 'revise': case 'request': case 'approve':
      return openDialog(action,confirmation(action,quote,read(noteKey()) || '',customer(state,quote)))
    case 'compare':
      return openDialog(action,comparison(versions.find(v => v.version === Number(version)),quote))
    case 'local': return openDialog(action,comparison(draft.value,draft.value))
    case 'recover': {
      const {items,discount,validUntil} = draft.value
      draft = null
      Object.assign(quote,{items,discount,validUntil})
      dirty()
      return draw()
    }
    case 'discard':
      draft = null
      cache(editKey(),null)
      return draw()
    case 'print': return window.print()
    case 'download': return downloadFinal()
  }
})

async function downloadFinal() {
  if (latest().status !== 'approved') return
  const final = quote
  const number = state.number
  try {
    const sheet = paper(state,final,false)
    const response = await fetch('./echo.svg')
    if (!response.ok) throw new Error()
    sheet.querySelector('img').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await response.text())
    const styles = Array.from(document.styleSheets[0].cssRules,rule => rule.cssText).join('\n')
    const html = el('html',{lang},
      el('head','',el('meta',{charset:'utf-8'}),el('meta',{name:'viewport',content:'width=device-width,initial-scale=1'}),
        el('title','',title + ' / ' + number),el('style','',styles)),
      el('body','final',sheet))
    const link = el('a',{download:number + '-' + ver(final.version) + '.html'})
    link.href = URL.createObjectURL(new Blob(['<!doctype html>',html.outerHTML],{type:'text/html;charset=utf-8'}))
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href),15000)
  } catch { inform(t('下載失敗，請重試或改用列印。','Download failed. Retry or use Print.'), true) }
}

window.addEventListener('focus', () => {
  if (!pending && state && !dialog.open && today !== taipeiDay()) draw()
})
