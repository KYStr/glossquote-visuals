// Shared by the florist's form and the server. Never take a price from the request.
export const flowers = {
  velvet: { name: ['夜絨', 'Nocturne'], price: 2680, ink: '#742432' },
  moon:   { name: ['月白', 'Moonveil'], price: 2380, ink: '#475039' },
  blush:  { name: ['薄暮', 'Afterglow'], price: 2180, ink: '#923d28' },
}
export const sizes = {
  petite: { name: ['小束', 'Petite'], width: 25, extra: 0 },
  classic: { name: ['經典', 'Classic'], width: 35, extra: 800 },
  grand: { name: ['盛放', 'Grand'], width: 45, extra: 1600 },
}
export const stages = {
  requested: ['待接單', 'Requested'],
  accepted: ['已接單', 'Accepted'],
  making: ['製作中', 'Arranging'],
  ready: ['待取件', 'Ready for pickup'],
  collected: ['已領取', 'Collected'],
  cancelled: ['已取消', 'Cancelled'],
}
export const transitions = {
  accept: { from: 'requested', to: 'accepted', label: ['接受訂單', 'Accept order'] },
  arrange: { from: 'accepted', to: 'making', label: ['開始製作', 'Start arranging'] },
  ready: { from: 'making', to: 'ready', label: ['標記待取', 'Mark ready'] },
  collect: { from: 'ready', to: 'collected', label: ['確認已領', 'Mark collected'] },
}

const taipei = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
})
export function localDay(offset, now = Date.now()) {
  return taipei.format(now + 86400000 * offset)
}

export function quote(flower, size) {
  if (!Object.hasOwn(flowers, flower) || !Object.hasOwn(sizes, size)) throw new Error('請選擇花束與尺寸。 | Choose a bouquet and size.')
  return flowers[flower].price + sizes[size].extra
}
