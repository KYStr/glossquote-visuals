import { randomUUID } from 'node:crypto'
import { calculate, limits, services, taipeiDay, initialClient, contractFor, installmentBalance } from '../public/proof/quote.mjs'

const catalog = new Map(services.map(service => [service.id, service]))
const invalid = '請檢查報價欄位。 | Check the quote fields.'

function requireThat(condition, message = invalid) {
  if (!condition) throw new Error(message)
}

function shape(value, keys) {
  requireThat(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)))
}

function checkDate(date, today) {
  requireThat(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date,
    '請填寫有效的日期。 | Enter a valid calendar date.')
  requireThat(date >= today, '報價已過期，請由設計師更新有效期限。 | This quote has expired. Ask the designer to extend the validity date.')
}

function terms({ items, validUntil, discount }, today) {
  checkDate(validUntil, today)
  requireThat(Number.isInteger(discount) && discount >= 0 && discount <= limits.discount,
    '折扣請填 0 到 100 的整數百分比。 | Use a whole discount percentage from 0 to 100.')
  requireThat(Array.isArray(items) && items.length >= 1 && items.length <= catalog.size,
    '請保留至少一項服務。 | Include at least one service.')
  const selected = new Set()
  const checked = []
  for (const item of items) {
    shape(item, ['service', 'quantity', 'price'])
    const { service, quantity, price } = item
    requireThat(catalog.has(service), '請選擇清單中的服務。 | Choose a listed service.')
    requireThat(!selected.has(service), '服務已加入，請直接調整數量。 | This service is already listed. Adjust its quantity.')
    selected.add(service)
    requireThat(Number.isInteger(quantity) && quantity >= 1 && quantity <= limits.quantity,
      '數量請填 1 到 999 的整數。 | Enter a whole quantity from 1 to 999.')
    requireThat(Number.isInteger(price) && price >= 1 && price <= limits.price,
      '單價請填 1 到 9,999,999 的整數。 | Enter a whole unit price from 1 to 9,999,999.')
    checked.push({ service, quantity, price })
  }
  const result = { items: checked, validUntil, discount }
  return { ...result, ...calculate(result) }
}

function line(service, quantity) {
  return { service, quantity, price: catalog.get(service).price }
}

export function seed() {
  const today = taipeiDay()
  const original = [line('identity', 1), line('poster', 2), line('merch', 2)]
  const initial = terms({items: original, discount: 0, validUntil: taipeiDay(11)}, today)
  const draft = terms({items: [...original, line('social', 4)], discount: 5, validUntil: taipeiDay(14)}, today)
  return {
    id: randomUUID(),
    client: { ...initialClient }, ledger: [],
    number: 'Q-' + today.slice(2, 4) + '018',
    versions: [
      { version: 1, status: 'changes', created: taipeiDay(-3), sent: taipeiDay(-3),
        responded: taipeiDay(-2), ...initial,
        note: '請加上 4 組社群圖文套版，整案費用還有優惠空間嗎？',
        noteEn: 'Could you add four social templates and offer a discount on the full project?' },
      { version: 2, status: 'draft', created: today, ...draft },
    ],
  }
}

function quoteAction(state, action, payload) {
  const current = state.versions.at(-1)
  const today = taipeiDay()
  const keys = ['version']
  requireThat(current.status !== 'approved', '報價已簽核並鎖定。 | This quote is approved and locked.')
  requireThat(payload?.version === current.version, '版本已更新，請核對最新版。 | Review the latest version before continuing.')
  let updated
  switch (action) {
    case 'save':
    case 'send': {
      shape(payload, [...keys, 'items', 'discount', 'validUntil'])
      requireThat(current.status === 'draft', '只能編輯或送出草稿。 | Only a draft can be edited or sent.')
      updated = { ...current, ...terms(payload, today) }
      if (action === 'send') Object.assign(updated, { status: 'sent', sent: today, clientName: state.client.name })
      break
    }
    case 'revise': {
      shape(payload, keys)
      requireThat(['changes', 'sent'].includes(current.status),
        '已有可編輯的草稿。 | There is already an editable draft.')
      const next = { version: current.version + 1, status: 'draft', created: today,
        ...terms({ ...current, validUntil: taipeiDay(14) }, today) }
      return { ...state, versions: [...state.versions, next] }
    }
    case 'request':
    case 'approve': {
      shape(payload, action === 'request' ? [...keys, 'note'] : keys)
      requireThat(current.status === 'sent', '這個版本目前無法回覆。 | This version is not open for review.')
      updated = { ...current, ...terms(current, today), responded: today }
      if (action === 'request') {
        const { note } = payload
        requireThat(typeof note === 'string' && note.trim() && note.length <= limits.note
          && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(note),
          '請填入 1 至 500 字的修改需求。 | Enter 1 to 500 characters describing your changes.')
        Object.assign(updated, { status: 'changes', note: note.trim() })
      } else {
        updated.status = 'approved'
      }
      break
    }
    default:
      throw new Error('不支援的操作。 | Unknown action.')
  }
  return { ...state, versions: [...state.versions.slice(0, -1), updated] }
}

const demo = {role:'demo',id:'demo'}
const designers = new Set(['save','send','revise','updateClient'])
const review = new Set(['approve','request'])
const finance = new Set(['issue','recordPayment','remind'])
const forbidden = '這個身分沒有操作權限。 | This account cannot perform this action.'

function normalize(state) {
  const current = state.versions.at(-1)
  return {
    ...state, client:state.client || { ...initialClient }, ledger:state.ledger || [],
    contract:contractFor(state.number,current),
  }
}

// The workspace supplies the authenticated team member and enforces the single
// active guest seat. Revoking that seat must not pin a quote to an inactive ID.
function knownActor(actor) {
  return actor && typeof actor.id === 'string' && actor.id.trim().length > 0 &&
    ['owner','staff','guest','demo'].includes(actor.role)
}

export function authorize(state, action, payload, actor = demo) {
  if (!knownActor(actor)) return false
  if (actor.role === 'guest') {
    const current = state.versions.at(-1)
    return review.has(action) && current?.status === 'sent' && current.sent != null &&
      current.version === payload?.version && current.validUntil >= taipeiDay()
  }
  if (actor.role === 'staff') {
    if (action === 'updateClient' && Object.hasOwn(payload ?? {}, 'internalNote')) return false
    return designers.has(action)
  }
  return designers.has(action) || review.has(action) || finance.has(action)
}

function publicVersion(quote, latest) {
  const result = {}
  for (const key of ['version','status','created','sent','responded','validUntil','clientName',
    'note','noteEn','discount','subtotal','deduction','total']) {
    if (Object.hasOwn(quote,key)) result[key] = quote[key]
  }
  result.items = quote.items.map(({service,price,quantity}) => ({service,price,quantity}))
  if (quote.status === 'sent' && quote.version !== latest.version) result.status = 'replaced'
  return result
}

export function project(state, actor = demo) {
  requireThat(knownActor(actor),forbidden)
  const full = normalize(state)
  if (actor.role === 'owner' || actor.role === 'demo') return full
  const { id, number, versions, contract, client } = full
  const guest = actor.role === 'guest'
  const allowed = guest ? versions.filter(q => q.sent && q.status !== 'draft') : versions
  const result = {id,number,contract,versions:allowed.map(q => publicVersion(q,versions.at(-1)))}
  if (!guest) result.client = {name:client.name,contact:client.contact,email:client.email}
  return result
}

function clean(value,max,optional = false) {
  requireThat(typeof value === 'string' && value.length <= max && (optional || value.trim()) &&
    !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value) &&
    (max > 200 || !/[\r\n\t]/.test(value)),
    '請檢查必填文字與長度。 | Check required text and field lengths.')
  return value.trim()
}

function updateClient(state, payload, actor) {
  const fields = ['version','name','contact','email']
  const privateEdit = actor.role !== 'staff'
  if (privateEdit) fields.push('internalNote')
  shape(payload,fields)
  const name = clean(payload.name,60)
  const contact = clean(payload.contact,40)
  const email = clean(payload.email,120)
  requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    '請檢查電子郵件格式。 | Enter a valid email address.')
  const internalNote = privateEdit ? clean(payload.internalNote,500,true) : state.client.internalNote
  return { ...state,client:{name,contact,email,internalNote} }
}

function postLedger(state, action, payload, actor) {
  const {contract} = state
  requireThat(contract,'須先簽核報價才能請款。 | Approve the quote before billing.')
  const fields = ['version','installment']
  if (action === 'recordPayment') fields.push('amount','reference')
  shape(payload,fields)
  const part = contract.installments.find(row => row.id === payload.installment)
  requireThat(part && part.amount > 0,'查無可請款的期別。 | No billable installment found.')
  const ledger = structuredClone(state.ledger)
  const {bill,outstanding} = installmentBalance(part,ledger)
  const today = taipeiDay()
  const entry = {on:today,by:actor.id}
  if (action === 'issue') {
    requireThat(!bill,'本期已請款。 | This installment was already billed.')
    ledger.push({id:part.id,issued:entry,amount:part.amount,dueOn:part.dueOn,payments:[],reminders:[]})
  } else {
    requireThat(bill,'請先開立本期請款單。 | Issue this installment first.')
    requireThat(outstanding > 0,'本期已結清。 | This installment is settled.')
    if (action === 'recordPayment') {
      const {amount} = payload
      requireThat(Number.isSafeInteger(amount) && amount >= 1 && amount <= outstanding,
        '金額須為正整數，且不可超過未收款。 | Enter whole dollars up to the outstanding balance.')
      const reference = clean(payload.reference,48)
      requireThat(!ledger.some(row => row.payments.some(p => p.reference.toLowerCase() === reference.toLowerCase())),
        '收款編號已使用，請核對帳目。 | Payment reference already used. Check the ledger.')
      bill.payments.push({...entry,amount,reference})
    } else {
      requireThat(!bill.reminders.some(r => r.on === today),
        '今天已記錄過提醒。 | A reminder was already recorded today.')
      bill.reminders.push({...entry,amount:outstanding})
    }
  }
  return {...state,ledger}
}

export function apply(state, action, payload, actor = demo) {
  requireThat(authorize(state,action,payload,actor),forbidden)
  const full = normalize(state)
  requireThat(payload?.version === full.versions.at(-1).version,
    '版本已更新，請核對最新版。 | Review the latest version before continuing.')
  if (action === 'updateClient') return updateClient(full,payload,actor)
  if (finance.has(action)) return postLedger(full,action,payload,actor)
  return normalize(quoteAction(full,action,payload))
}
