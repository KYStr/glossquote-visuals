import { randomBytes } from 'node:crypto'
import { localDay, quote, transitions } from '../public/morrow/collection.mjs'

const demo = { id: 'demo', role: 'demo' }
const complete = order => ['cancelled', 'collected'].includes(order.stage)
const invalid = () => { throw new Error('請核對訂單欄位。 | Check the order details.') }
const privateOrder = ({ customer, requestId, ...order }) => order

export function seed() {
  return { orders: [
    { code: 'MW-F281C3', customer: 'sample-1', alias: '小禾', flower: 'moon', size: 'classic',
      day: localDay(1), message: '願你到哪裡，都有一扇向陽的窗。', total: quote('moon', 'classic'), stage: 'ready' },
    { code: 'MW-13ADF7', customer: 'sample-2', alias: 'Mika', flower: 'blush', size: 'grand',
      day: localDay(2), message: 'To all our late-night walks.', total: quote('blush', 'grand'), stage: 'requested' },
  ] }
}

function validActor(actor) {
  return typeof actor?.id === 'string' && actor.id.trim().length > 0
}
export function project(state, actor = demo) {
  if (!validActor(actor)) return { orders: [] }
  if (actor.role === 'owner' || actor.role === 'demo') return state
  const orders = state.orders.filter(order =>
    actor.role === 'staff' || (actor.role === 'guest' && order.customer === actor.id))
  return { orders: orders.map(privateOrder) }
}

export function authorize(state, action, payload, actor = demo) {
  if (!validActor(actor) || typeof action !== 'string' || !payload || typeof payload !== 'object' || Array.isArray(payload)) return false
  const operator = actor.role === 'owner' || actor.role === 'demo'
  if (Object.hasOwn(transitions, action)) return operator || actor.role === 'staff'
  if (action !== 'place' && action !== 'amend' && action !== 'cancel') return false
  if (operator) return true
  if (actor.role !== 'guest') return false
  if (action === 'place') return true
  return state.orders.some(order => order.code === payload.code && order.customer === actor.id)
}

function only(payload, keys) {
  if (Object.keys(payload).length !== keys.length || !keys.every(key => Object.hasOwn(payload, key))) invalid()
}
function details({ flower, size, day, alias, message }) {
  if ([flower, size, day, alias, message].some(value => typeof value !== 'string' || !value.isWellFormed())) invalid()
  const total = quote(flower, size)
  const now = Date.now()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < localDay(1, now) || day > localDay(30, now)
    || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10) !== day) {
    throw new Error('請選明天起 30 天內的取件日。 | Select a pickup date within the next 30 days, starting tomorrow.')
  }
  const forbidden = /[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u
  if (!alias.trim() || alias.length > 20 || forbidden.test(alias)) {
    throw new Error('請填 1 至 20 字的取件別名。 | Enter a pickup alias of 1 to 20 characters.')
  }
  if (message.length > 80 || message.split('\n').length > 5 || forbidden.test(message.replaceAll('\n', ''))) {
    throw new Error('花卡最多 80 字、5 行。 | Use up to 80 characters and five lines on the card.')
  }
  return { flower, size, total, day, alias: alias.trim(), message: message.trim() }
}
function uniqueCode(orders) {
  let code
  do { code = 'MW-' + randomBytes(3).toString('hex').toUpperCase() }
  while (orders.some(order => order.code === code))
  return code
}
export function apply(state, action, payload, actor = demo) {
  if (!authorize(state, action, payload, actor)) throw new Error('無法執行此操作。 | Action not allowed.')
  const { orders } = state
  const order = action === 'place' ? undefined : orders.find(row => row.code === payload.code)
  if (action !== 'place' && !order) throw new Error('查無此取件編號。 | Pickup code not found.')
  if (Object.hasOwn(transitions, action)) {
    only(payload, ['code'])
    const { from, to } = transitions[action]
    if (order.stage !== from) throw new Error('請確認目前製作進度。 | Check the current order stage.')
    order.stage = to
    return state
  }
  if (order && order.stage !== 'requested') throw new Error('只有未接單的花禮可以更改或取消。 | Only pending requests can be changed or cancelled.')
  if (action === 'cancel') {
    only(payload, ['code'])
    order.stage = 'cancelled'
    return state
  }
  const placing = action === 'place'
  only(payload, [placing ? 'requestId' : 'code', 'flower', 'size', 'alias', 'message', 'day'])
  const data = details(payload)
  const { requestId } = payload
  if (placing && (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))) invalid()
  const customer = placing ? actor.id : order.customer
  if (orders.some(row => row !== order && row.customer === customer &&
    ((placing && row.requestId === requestId) || (!complete(row) &&
      ['flower', 'size', 'day', 'alias', 'message'].every(key => row[key] === data[key]))))) {
    throw new Error('這份花禮已留單，請查看取件紀錄。 | Already ordered. Check your pickups.')
  }
  if (placing) {
    orders.unshift({ code: uniqueCode(orders), customer, requestId, ...data, stage: 'requested' })
  } else {
    Object.assign(order, data)
  }
  return state
}
