import { randomBytes } from 'node:crypto'
import { records, aliases, quote } from '../public/groove/catalog.mjs'

const demo = { role:'demo', id:'demo' }
const privileged = actor => actor.role === 'demo' || actor.role === 'owner'
const valid = actor => typeof actor?.id === 'string' && actor.id.trim().length > 0
const invalid = '請核對唱片、版本、代號和數量（1 至 3 張）。 | Check the record, pressing, alias and quantity (1–3).'
const stale = '留片單已更新，請核對最新進度。 | The hold changed. Check its latest status.'
function check(condition, message = invalid) {
  if (!condition) throw Error(message)
}

export function seed() {
  return {
    stock:Object.fromEntries(records.map(({id}) => [id,{ black:9, color:2 }])),
    orders:[
      { id:'GR-413A09', buyer:'sample-1', alias:'Momo', record:'blue', edition:'black', qty:1,
        total:quote('blue','black'), stage:'held', revision:1 },
      { id:'GR-17F82D', buyer:'sample-2', alias:'Tomo', record:'odd', edition:'color', qty:1,
        total:quote('odd','color'), stage:'ready', revision:2 }
    ]
  }
}
export function authorize(state, action, payload, actor=demo) {
  if (!valid(actor) || !payload || typeof payload !== 'object' || Array.isArray(payload)) return false
  if (action === 'prepare' || action === 'collect') return privileged(actor) || actor.role === 'staff'
  if (!privileged(actor) && actor.role !== 'guest') return false
  if (action === 'place') return true
  return (action === 'revise' || action === 'cancel') &&
    state.orders.some(o => o.id === payload.id && (privileged(actor) || o.buyer === actor.id))
}

export function project(state, actor=demo) {
  if (!valid(actor)) return { orders:[] }
  if (privileged(actor)) return state
  if (!['staff','guest'].includes(actor.role)) return { orders:[] }
  const staff = actor.role === 'staff'
  const orders = state.orders.filter(o => staff || o.buyer === actor.id)
    .map(({id,record,edition,qty,alias,stage,revision,total}) => ({
      id,record,edition,qty,alias,stage,revision,...(staff ? {} : { total })
    }))
  return { stock:structuredClone(state.stock), orders }
}

export function apply(state, action, payload, actor=demo) {
  check(authorize(state,action,payload,actor), '此操作無法使用。 | Action unavailable.')
  const placing = action === 'place'
  const changing = action === 'revise'
  const fields = placing ? ['requestId'] : ['id','revision']
  if (placing || changing) fields.push('alias','record','edition','qty')
  check(Object.keys(payload).length === fields.length && fields.every(k => Object.hasOwn(payload,k)))
  const current = state.orders.find(o => o.id === payload.id)
  if (!placing) {
    check(current && current.revision === payload.revision, stale)
    check(current.stage === (action === 'collect' ? 'ready' : 'held'), stale)
  }
  if (placing || changing) {
    const { record,edition,alias,qty,requestId } = payload
    check(aliases.includes(alias) && Number.isInteger(qty) && qty >= 1 && qty <= 3)
    const total = quote(record, edition) * qty
    if (placing) {
      check(typeof requestId === 'string' && /^[a-zA-Z0-9_-]{16,64}$/.test(requestId))
      check(!state.orders.some(o => o.buyer === actor.id && o.requestId === requestId),
        '這筆留單已送出，請查看我的留片。 | This request was received. Check your holds.')
      check(state.orders.length < 500,'試用已滿，請重設示範資料。 | Demo is full. Please reset it.')
    }
    const reclaimed = changing && current.record === record && current.edition === edition ? current.qty : 0
    check(qty <= state.stock[record][edition] + reclaimed,
      '這個版本數量不足，請減少張數或換版本。 | Not enough copies. Reduce the quantity or change pressing.')
    const details = { record,edition,alias,qty,total }
    if (changing) {
      state.stock[current.record][current.edition] += current.qty
      Object.assign(current, details, {revision:current.revision+1})
    } else {
      let id
      do { id = 'GR-' + randomBytes(3).toString('hex').toUpperCase() } while (state.orders.some(o => o.id === id))
      state.orders.unshift({ id, buyer:actor.id, requestId, ...details, stage:'held', revision:1 })
    }
    state.stock[record][edition] -= qty
  } else {
    if (action === 'cancel') state.stock[current.record][current.edition] += current.qty
    current.stage = { cancel:'cancelled', prepare:'ready', collect:'collected' }[action]
    current.revision++
  }
  return state
}
