import {products} from './furniture.mjs'

export const find=id=>products.find(p=>p.id===id)
export const variant=(id,tone)=>find(id)?.finishes.find(f=>f.id===tone)
export const dimensions=p=>[p.width,p.depth,p.height].join(' × ')+' cm'
export const money=value=>'NT$'+value.toLocaleString('en-US')
export const total=items=>items.reduce((sum,i)=>sum+find(i.sku).price*i.qty,0)
export const units=items=>items.reduce((sum,i)=>sum+i.qty,0)
export const capacity=2
export const localTime=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,16)
export function times(now=localTime()){
  const values=[]
  const day=new Date(now.slice(0,10)+'T00:00:00Z')
  while(values.length<12){
    day.setUTCDate(day.getUTCDate()+1)
    if(day.getUTCDay()===1)continue
    for(const hour of ['11:00','15:00'])values.push(day.toISOString().slice(0,10)+'T'+hour)
  }
  return values
}
export function usage(orders){
  const used={}
  for(const o of orders)if(o.slot&&o.status!=='cancelled')used[o.slot]=(used[o.slot]||0)+1
  return used
}
export const states={
  saved:['已存清單','Saved list'],pending:['待確認','Visit requested'],confirmed:['已確認看樣','Visit confirmed'],
  cancelled:['已取消','Cancelled'],done:['已看樣','Visit completed']
}
export function receipt(record,en){
  const t=(a,b)=>en?b:a,name=o=>en?o.en:o.zh
  const {items,slot,id,status}=record
  const lines=['FORMA  /  見間',t('選物清單','Furniture list')+'  '+(id||t('草稿','Draft'))]
  if(status)lines.push(t(...states[status]))
  if(slot)lines.push(t('台北展間看樣','Taipei showroom visit')+'  '+slot.replace('T',' ')+'  UTC+8 · 45 min')
  lines.push('',t('寬 × 深 × 高','Width × depth × height'))
  for(const {sku,finish,qty} of items){
    const p=find(sku)
    lines.push(name(p)+' / '+name(variant(sku,finish))+' / '+dimensions(p),
      money(p.price)+' × '+qty+' = '+money(p.price*qty))
  }
  lines.push('',t('參考合計','Estimated total')+'  '+money(total(items)),
    t('概念商店示範，無實際訂購、扣款、運送或預約。','Concept store demo. No actual order, payment, shipment or appointment.'))
  return lines.join('\r\n')
}

// Stage the entire room selection on a copy. A failed room or XR import must
// leave even the quantities of already selected finishes unchanged.
export function mergeSelection(items,lines){
  if(!Array.isArray(lines)||!lines.length||lines.length+units(items)>12)return null
  const next=items.map(i=>({...i}))
  for(const entry of lines){
    if(!entry||!variant(entry.sku,entry.finish))return null
    const {sku,finish}=entry
    const line=next.find(i=>i.sku===sku&&i.finish===finish)
    if(line){
      if(line.qty>=6)return null
      line.qty++
    }else next.push({sku,finish,qty:1})
  }
  return next
}
