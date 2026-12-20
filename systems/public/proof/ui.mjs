import { lang } from '../client.mjs'
import { services, limits } from './quote.mjs'

export const en = lang === 'en'
export const t = (zh, english) => en ? english : zh
export const title = t('映樣 Proof — 設計報價與簽核', 'Proof — Design quotation and approval')
export const service = id => services.find(item => item.id === id)
export const nameOf = id => service(id)[en ? 'en' : 'zh']
export const scopeOf = id => service(id)[en ? 'scopeEn' : 'scope']
export const money = value => Number.isFinite(value) ? value.toLocaleString('en-US') : '—'
export const nt = value => 'NT$ ' + money(value)
export const ver = value => 'V.' + String(value).padStart(2, '0')
export const date = value => value.replaceAll('-', '/')
export const noteOf = quote => (en && quote.noteEn) || quote.note
export const client = t('迴聲文化', 'Echo Culture')
export function customer(state,quote) {
  const name = quote.status === 'draft' ? state.client?.name : quote.clientName
  return !name || name === '迴聲文化' ? client : name
}
export const studio = t('序形設計', 'Forma Studio')
export const project = t('ECHO 音樂祭', 'ECHO Festival')
export const statusText = {
  draft: t('草稿', 'Draft'), sent: t('待客戶簽核', 'In review'), changes: t('要求修改', 'Changes requested'),
  expired: t('已過期', 'Expired'), approved: t('已簽核', 'Approved'), replaced: t('已取代', 'Superseded'),
}

export function el(tag, attrs, ...children) {
  const node = document.createElement(tag)
  if (typeof attrs === 'string') node.className = attrs
  else for (const [name, value] of Object.entries(attrs || {})) {
    if (value != null && value !== false) node.setAttribute(name, value === true ? '' : value)
  }
  for (const child of children.flat(Infinity)) {
    if (child != null && child !== false) node.append(child)
  }
  return node
}

const paths = {
  back:'M20 12H4m7-7-7 7 7 7',
  next:'m9 5 7 7-7 7',
  down:'m6 9 6 6 6-6',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  pen:'m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1zM14 5l5 5M4 15l5 5',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0zM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2z',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16', close:'m5 5 14 14M19 5 5 19',
  send:'m2 10 20-8-8 20-3-9-9-3zm9 3L22 2',
  save:'M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8',
  history:'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2',
  check:'m4 12 5 5L20 6',
  print:'M6 8V3h12v5m-12 9H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v6h18v-6',
  chat:'M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4V5a2 2 0 0 1 1-2zm4 6h9m-9 4h6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  compare:'M5 3h10v4M5 3v14h4m0-10h10v14H9z',
  bin:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
}
export function icon(id, size = 18) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('width', size)
  svg.setAttribute('height', size)
  const path = document.createElementNS(svg.namespaceURI, 'path')
  path.setAttribute('d', paths[id])
  svg.append(path)
  return svg
}

export function button(action, className, ...content) {
  return el('button', { type:'button', class: className, 'data-action': action }, ...content)
}

export function symbol(action, className, id, label, disabled = false) {
  const node = button(action, className, icon(id))
  node.setAttribute('aria-label', label)
  node.title = label
  node.disabled = disabled
  return node
}

export function header(role,account) {
  const option = (id, glyph, label) => {
    const node = button(id, '', icon(glyph, 16), label)
    node.setAttribute('aria-pressed', role === id)
    return node
  }
  return el('div', 'header-wrap',
    el('div', 'brand', el('img', {src:'./mark.svg', alt:'', width:38, height:36}),
      el('b', '', 'Proof'), el('strong', '', '映樣')),
    el('nav', {'aria-label': t('切換身分','Switch role')},
      account !== 'guest' && option('designer', 'pen', t('設計師', 'Designer')),
      account !== 'staff' && option('client', 'user', t('客戶檢閱', 'Client review')),
      account !== 'guest' && option('office', 'compare', t('專案後台', 'Workspace'))),
    el('div', 'links', el('span', 'demo', t('試用模式','Demo')),
      el('a', {href:en ? '/?lang=en' : '/'}, icon('back', 16), t('作品集','Portfolio'))))
}

export function numeric(field, value, label) {
  return el('input', {
    type:'text', inputmode:'numeric', autocomplete:'off', 'aria-label':label, 'data-field':field,
    value:field === 'price' && typeof value === 'number' ? money(value) : value,
    maxlength: String(limits[field]).length + (field === 'price' ? 2 : 0),
    required:true, pattern:'[0-9,]+',
  })
}

function lineItem(item, index, quote, edit) {
  const id = item.service
  const name = nameOf(id)
  const label = text => name + ' ' + text
  const select = edit && el('select', { 'aria-label': t('服務項目 ','Service ') + (index + 1), 'data-field':'service' },
    services.map(s => el('option', { value:s.id, selected:s.id === id,
      disabled:s.id !== id && quote.items.some(i => i.service === s.id) }, nameOf(s.id))))
  const qty = edit ? el('div', 'stepper',
    symbol('minus', '', 'minus', label(t('減少數量','Decrease quantity')), item.quantity <= 1),
    numeric('quantity', item.quantity, label(t('數量', 'Quantity'))),
    symbol('plus', '', 'plus', label(t('增加數量','Increase quantity')), item.quantity >= limits.quantity)) : String(item.quantity)
  return el('li', { class:'item grid', 'data-index':index },
    el('div', 'description',
      el('span', 'index', String(index + 1).padStart(2,'0')),
      el('div','service',
        el('div', 'name', name, edit && icon('down', 14), select),
        el('p','scope', scopeOf(id)))),
    el('div','quantity',el('small','',t('數量','Qty')),qty),
    el('div','price',el('small','',t('單價','Rate')),edit ? numeric('price', item.price, label(t('單價','Unit price'))) : money(item.price)),
    el('div','amount',el('small','',t('金額','Amount')),el('b','',money(item.quantity * item.price))),
    edit && symbol('remove', 'remove', 'bin', label(t('刪除項目','Remove service')), quote.items.length === 1))
}

export function paper(state, quote, edit) {
  const meta = (key, value) => el('div','meta',el('span','',key),value)
  const dateLabel = t('有效期限','Valid until')
  const validity = edit ? el('input',{type:'date','aria-label':dateLabel,'data-field':'validUntil',value:quote.validUntil,required:true})
    : date(quote.validUntil)
  const approved = quote.status === 'approved'
  const client = customer(state,quote)
  return el('article', { class:'paper' + (edit ? ' editing' : '') },
    el('span','crop tl'), el('span','crop tr'), el('span','crop bl'), el('span','crop br'),
    el('div','mast',
      el('h1', '', 'Quotation', el('span', 'spark', '')),
      el('div', 'serial', el('strong','', t('設計報價單', 'Design estimate')),
        el('div','',state.number, el('span','version',ver(quote.version))))),
    el('div','project',
      el('img',{class:'art',src:'./echo.svg',width:116,height:90,alt:t('ECHO 音樂祭主視覺','ECHO Festival artwork')}),
      el('div','project-info',
        el('span','eyebrow','PROJECT'),
        el('h2','', project),el('p','', t('品牌視覺識別設計','Visual identity design'))),
      el('div','details',
        meta(t('委託客戶','Client'),el('strong','customer-name',client)),
        meta(t('報價日期','Issued'),date(quote.sent || quote.created)),
        meta(dateLabel,validity))),
    el('div','columns grid',el('span','',t('服務項目','Service')),
      el('span','',t('數量','Qty')),el('span','',t('單價','Unit price')),el('span','',t('金額','Amount'))),
    el('ol','items',quote.items.map((item,index) => lineItem(item,index,quote,edit))),
    edit && quote.items.length < services.length && button('add','add',icon('plus'),t('新增項目','Add service')),
    el('div','paper-bottom',
      el('div','terms',
        el('h3','',t('付款與交付','Payment & delivery')),
        el('p','',t('簽核後預付 50%，預定於 30 天內交付並收取尾款。','50% on approval. Delivery and the balance are due within 30 days.')),
        el('p','',t('含兩次細節調整，印刷與製作費另計。','Two revision rounds included. Production costs excluded.'))),
      el('div','paper-totals',meta(t('小計','Subtotal'),el('span','subtotal',money(quote.subtotal))),
        meta(el('span','discount-label',t('折扣 ','Discount ') + quote.discount + '%'),el('span','deduction','−' + money(quote.deduction))),
        meta(t('總計','Total'),el('strong','total',nt(quote.total))))),
    el('div','signoff',
      el('div','',el('b','','Forma'), el('span','',t('序形設計工作室','Design Studio'))),
      approved ? el('div','seal',icon('check'),client + t(' 已簽核 ',' approved ') + date(quote.responded))
        : el('span','',t('新臺幣計價，金額含稅。','All prices in TWD, tax included.'))),
    el('small','print-demo',t('映樣試用文件，無實際交易。','Proof demo document. No real transaction.')))
}
