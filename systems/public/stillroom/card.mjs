import {active, findShow, films, dates, venues, statuses, types, time} from './programme.mjs'

export const byTime=(a,b)=>{
  const x=findShow(a.show), y=findShow(b.show)
  return x.day-y.day || x.start-y.start
}
export const money=n=>'NT$'+n.toLocaleString('en-US')
export function itinerary(orders,lang){
  const t=(zh,en)=>lang==='en'?en:zh
  const tickets=orders.filter(active).sort(byTime)
  const title='STILLROOM / '+t('我的觀影行程','My screenings')
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
body{max-width:36rem;margin:32px auto;padding:0 18px;background:#101010;color:white;font:16px/1.5 Arial,sans-serif}
h1{font-size:26px;letter-spacing:-.03em;border-top:10px solid #ff4786;padding-top:20px}
article{border-top:1px dashed #aaa;padding:22px 0;break-inside:avoid}
header,footer{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap}
h2{font-size:32px;margin:10px 0 2px}b{color:#ff74a3}p{margin:0 0 8px}strong{letter-spacing:.08em}
footer{border-top:4px solid #ff4786;padding-top:16px;font-weight:bold;margin-bottom:14px}
@media print{body,b{background:white;color:black}}
</style></head><body>
<h1>${title}</h1><p>2027 · ${t('海線影廳，台北時間','Coast Cinema, Taipei time')} UTC+8</p>
${tickets.map(o=>{
    const s=findShow(o.show)
    return `<article><header><b>${t(...dates[s.day])}　${time(s)}</b><span>${t(...venues[s.venue])}</span></header>
<h2>${t(...films[s.film].title)}</h2>
<p>${t(...types[o.type])} × ${o.qty}　${money(o.total)}　${t(...statuses[o.status])}</p>
<header>${o.id} <strong>${t('驗票碼','Ticket code')} ${o.code}</strong></header></article>`
  }).join('')}
<footer><span>${t('合計','Total')}　${tickets.reduce((n,o)=>n+o.qty,0)} ${t('張','ticket(s)')}</span>${money(tickets.reduce((n,o)=>n+o.total,0))}</footer>
<p>${t('自由入座，學生票請備學生證。改票後請重新下載。虛構影展，僅供展示，無實際入場效力。','Open seating. Bring student ID for student tickets. Download again after changes. Fictional festival, demo only. Not valid for admission.')}</p>
</body></html>`
}
