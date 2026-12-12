import { randomUUID } from 'node:crypto'
import { calculate, limits, services, taipeiDay } from '../public/proof/quote.mjs'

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

export function apply(state, action, payload) {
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
      if (action === 'send') Object.assign(updated, { status: 'sent', sent: today })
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
