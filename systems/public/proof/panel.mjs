import { services, taipeiDay, limits } from './quote.mjs'
import { t, nameOf, nt, date, noteOf, client, statusText, money, ver, el, icon, button, symbol, numeric } from './ui.mjs'

function status(q, latest) {
  if (q.status === 'sent' && q.version !== latest.version) return 'replaced'
  if (q.status === 'sent' && q.validUntil < taipeiDay()) return 'expired'
  return q.status
}

const approve = t('確認報價','Approve quote')
const request = t('要求修改','Request changes')
const revise = t('建立修訂版','Create revision')
const action = (id, label, glyph, variant = 'primary') => button(id, variant, label, icon(glyph))

function commands(value, role, account) {
  const designer = role === 'designer'
  if (value === 'draft') return [
    action('send', t('送交客戶檢閱','Send for review'),'send'),
  ]
  if (value === 'approved') return [
    action('print', t('列印定稿','Print final quote'), 'print'),
    action('download', t('下載定稿 · HTML','Download HTML'), 'download','secondary'),
    action('contract',t('查看合約','View contract'),'compare','secondary'),
    role === 'designer' && account !== 'staff' && action('office',t('分期請款與收款','Manage payments'),'arrow','secondary'),
  ]
  if (value === 'sent' && account === 'staff') return [action('revise',revise,'pen')]
  if (value === 'sent') return designer ? [
    action('client', t('切換至客戶檢閱','Open client review'), 'arrow'),
    action('revise', revise, 'pen','secondary'),
  ] : [
    action('approve', approve,'check'),
    action('request', request,'chat','secondary'),
  ]
  if (account === 'guest') return [action('compare-current',t('查看版本明細','Review details'),'compare')]
  if (designer) return [action('revise', revise, 'pen')]
  return [action('designer',t('回到設計師','Back to designer'),'arrow')]
}

function feedback(quote) {
  return el('section','feedback',
    el('h3','',icon('chat',17), t('客戶回饋','Client feedback'),el('span','',ver(quote.version))),
    el('p','',noteOf(quote)))
}

export function panel(versions, quote, role, latest, account) {
  const value = status(quote, latest)
  const draft = value === 'draft'
  const discount = draft ? el('label','percent',numeric('discount', quote.discount, t('折扣百分比','Discount percentage')),'%') : ' ' + quote.discount + '%'
  const previous = versions.at(-2)
  const note = quote.note ? quote : (previous?.note && draft ? previous : null)
  let hint = ''
  if (value === 'approved') hint = t('客戶已確認，定稿已鎖定。','Approved and locked by the client.')
  if (value === 'replaced') hint = t('此版本已停止簽核，請等候新版。','Review is closed. Please wait for a new version.')
  if (value === 'expired') hint = t('有效期限已過，需由設計師改版重送。','Expired. The designer must send a revision.')
  if (role === 'client' && latest.status === 'draft') hint = t('設計師修訂中，目前顯示上次送出的版本。','Revision in progress. This is the last version sent.')
  else if (value === 'changes') hint = role === 'client' ? t('已送出修改需求，等待設計師更新。','Changes requested. Awaiting a new quote.') : t('請依客戶的回饋建立修訂版。','Create a revision based on the client feedback.')
  return el('aside','rail',
    el('section','summary',
      el('div','summary-top',el('span','status', value === 'approved' && icon('lock',15),statusText[value]),
        draft && button('save','save',icon('save',16),el('span','',t('儲存草稿','Save draft')))),
      el('h2','',t('報價總額','Quote total')),
      el('div',{'class':'grand','aria-live':'polite'},el('span','','NT$'), el('strong','',money(quote.total))),
      el('div','math',el('span','',t('小計','Subtotal')),el('span','subtotal',money(quote.subtotal))),
      el('div','math',el('span','',t('折扣','Discount'),discount), el('span','deduction','−' + money(quote.deduction))),
      hint && el('p','hint',hint),
      el('div','commands',commands(value,role,account))),
    note && feedback(note),
    el('section','history',
      el('h2','',icon('history',19),t('版本紀錄','Version history')),
      el('ol','', [...versions].reverse().map((q, index) => {
        const entry = button('compare','entry',
          el('div','',el('b','',ver(q.version)),el('span','',statusText[status(q,latest)])),
          el('small','',date(q.sent || q.created)),
          el('strong','',nt(q.total)),icon('next',16))
        entry.dataset.version = q.version
        entry.setAttribute('aria-label', (index === 0 ? t('查看目前版本 ','View current version ') :
          t('核對舊版 ','Compare version ')) + ver(q.version))
        return el('li','',entry)
      }))))
}

const comparisonValue = (q, service) => {
  const item = q.items.find(i => i.service === service)
  return item ? item.quantity + ' × ' + money(item.price) : '—'
}

export function comparison(old, quote) {
  const compare = old.version !== quote.version
  const row = (label, a, b, cls = '') => el('div', 'diff ' + cls + (compare && a !== b ? ' changed' : ''),
    el('span','',label),compare && el('span','',a),el('span','',b))
  const ids = new Set([...old.items,...quote.items].map(i => i.service))
  return [
    t('版本核對','Version details'),
    el('div', compare ? 'comparison' : 'comparison single',
      row(t('服務項目','Service'),ver(old.version),ver(quote.version),'headline'),
      ...Array.from(ids, id => row(nameOf(id),comparisonValue(old,id),comparisonValue(quote,id))),
      row(t('小計','Subtotal'),money(old.subtotal),money(quote.subtotal)),
      row(t('折扣','Discount'),old.discount + '%',quote.discount + '%'),
      row(t('有效期限','Valid until'),date(old.validUntil),date(quote.validUntil)),
      row(t('總計','Total'),nt(old.total),nt(quote.total),'diff-total'),
      old.note && feedback(old)),
  ]
}

export function picker(quote) {
  return [
    t('新增服務項目','Add a service'),
    el('div','picker', services.filter(s => !quote.items.some(i => i.service === s.id)).map(s => {
      const add = button('choose','',el('b','',nameOf(s.id)),nt(s.price),icon('plus'))
      add.dataset.service = s.id
      return add
    })),
  ]
}

export function confirmation(id, quote, noteText, company = client) {
  const {version,total} = quote
  const [heading, description, submit] = ({
    request:[request,t('請說明希望設計師調整的內容。','Describe the changes you need.'), t('送出修改需求','Send request')],
    approve:[approve,t('確認後將鎖定這份報價單，雙方都無法再修改。','Approval locks this quote for both parties.'), t('確認並鎖定','Approve and lock')],
    revise:[revise,t('目前版本會封存，客戶需等新版送出後才能簽核。','This version will close for approval until you send the revision.'),t('建立新版草稿','Create new draft')],
  })[id]
  return [heading,el('form','confirm',
    el('p','',company + '  /  ' + ver(version) + '  /  ' + nt(total)),
    el('p','',description),
    id === 'request' && el('textarea',{rows:5,required:true,maxlength:limits.note,'aria-label':t('修改需求','Requested changes'),
      placeholder:t('請輸入修改需求…','Enter your comments…')},noteText),
    el('p',{class:'form-error',role:'alert'}),
    el('div','dialog-actions',button('close','cancel',t('取消','Cancel')), el('button',{class:'confirm-action',type:'submit'},submit)))]
}
