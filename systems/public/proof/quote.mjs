// All amounts are whole New Taiwan dollars. Round the discount once per quote.
export const services = [
  ['identity', 42000, '主視覺設計', 'Key visual design', '視覺概念、標準字與色彩系統', 'Art direction, wordmark and color system'],
  ['poster', 12000, '活動海報設計', 'Festival poster', 'A1 印刷完稿與數位海報', 'A1 artwork and digital poster'],
  ['social', 3500, '社群圖文套版', 'Social templates', '貼文與限時動態可編輯模板', 'Editable feed and story layouts'],
  ['merch', 6000, '周邊商品設計', 'Merchandise design', '商品圖樣與生產用向量檔', 'Graphics and production-ready vectors'],
  ['motion', 18000, '動態視覺延伸', 'Motion graphics', '15 秒循環動畫，含橫式、直式', '15-second loop in landscape and portrait'],
  ['guidelines', 16000, '識別規範手冊', 'Visual guidelines', '標誌使用規範與版面範例 PDF', 'Logo usage and sample layouts in PDF'],
  ['pass', 4800, '票券與識別證', 'Tickets and passes', '入場票券與工作證印刷完稿', 'Print-ready tickets and crew badges'],
  ['signage', 8500, '現場指標系統', 'Event signage', '場地指引、分區與輸出完稿', 'Wayfinding and zone signage artwork'],
  ['web', 28000, '活動網站設計', 'Festival website', '單頁網站桌機與手機版設計稿', 'Desktop and mobile landing page layouts'],
  ['illustration', 8000, '主題插畫', 'Illustration', '原創插畫與分層原始檔', 'Original artwork and layered source file'],
].map(([id, price, zh, en, scope, scopeEn]) => ({id, price, zh, en, scope, scopeEn}))

export const limits = { quantity: 999, price: 9999999, discount: 100, note: 500 }

export function calculate({ items, discount }) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  const deduction = Math.round(subtotal * discount / 100)
  return { subtotal, deduction, total: subtotal - deduction }
}

const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
})
export function taipeiDay(offset = 0) {
  return dateFormat.format(new Date(Date.now() + offset * 86400000))
}

export const initialClient = {
  name:'迴聲文化', contact:'林小禾', email:'studio@echo.example', internalNote:'',
}

// Before team support the client name was fixed. Keep old issued quotes unchanged.
export function contractFor(number, quote) {
  if (quote.status !== 'approved') return null
  const {total} = calculate(quote)
  const deposit = Math.ceil(total / 2)
  const due = new Date(quote.responded + 'T00:00:00Z')
  due.setUTCDate(due.getUTCDate() + 30)
  return {
    number:number.replace(/^Q-/, 'C-') + '-' + quote.version, version:quote.version,
    clientName:quote.clientName || initialClient.name, approvedOn:quote.responded, total,
    installments:[
      {id:1,amount:deposit,dueOn:quote.responded},
      {id:2,amount:total - deposit,dueOn:due.toISOString().slice(0,10)},
    ],
  }
}

export function installmentBalance(installment, ledger) {
  const bill = ledger.find(row => row.id === installment.id)
  const paid = bill?.payments.reduce((sum, payment) => sum + payment.amount, 0) || 0
  return { bill, paid, outstanding:installment.amount - paid }
}
