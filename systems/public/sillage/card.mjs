import {findBlend,stages,statusText} from './formulas.mjs'
export const money=n=>'NT$'+n.toLocaleString('en-US')
export const escapeXML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
export function describe({options:o,nickname,total},en){
  const t=(zh,eng)=>en?eng:zh
  const blend=findBlend(o.formula)
  return [
    [t('淡香精','Eau de parfum'),t(blend.name[0]+' '+blend.title,blend.title)],
    [t('容量 × 數量','Volume × bottles'),o.size+' mL × '+o.qty],
    [t('瓶背刻字','Engraving'),o.mark||t('無','None')],
    [t('包裝','Packaging'),o.gift?t('緞帶禮盒','Ribbon gift box'):t('標準紙盒','Standard carton')],
    ...(nickname?[[t('假名','Alias'),nickname]]:[]),
    ...(total!=null?[[t('合計','Total'),money(total)]]:[])
  ]
}
// A printable, script-free SVG that stays entirely on the customer's device.
export function scentCard(order,en){
  const {options:o,status,id}=order
  const blend=findBlend(o.formula),t=(zh,eng)=>en?eng:zh
  const lines=[...stages.map((stage,i)=>[t(...stage),t(...blend.notes[i])]),...describe(order,en)]
  const tone={ambre:'#8d3809',rose:'#81232f',bois:'#263e30'}[o.formula]
  const foot=t('留香概念工作室　僅供試訂，不扣款、不寄送。','Concept atelier · Trial only. No payment or shipping.')
  const header=id?id+'  /  '+t(...statusText[status]):t('個人配方卡','Scent card')
  return `<svg xmlns="http://www.w3.org/2000/svg" xml:lang="${en?'en':'zh-Hant'}" viewBox="0 0 900 1260" width="900" height="1260">
  <title>SILLAGE · ${blend.title} · ${escapeXML(header)}</title>
  <rect width="900" height="1260" fill="#fff3df"/><rect x="23" y="23" width="854" height="1214" stroke="${tone}" stroke-width="2" fill="none"/>
  <path fill="${tone}" d="M38 38H862V350Q722 303 454 349T38 350Z"/>
  <g text-anchor="middle" font-family="Georgia,serif" fill="#fff3df">
   <path d="M400 131a50 50 0 0 1 100 0M368 134c55-10 109 10 164 0M368 146c55-10 109 10 164 0" stroke="#ffdc94" stroke-width="3" fill="none"/>
   <text x="450" y="206" font-size="29" letter-spacing="12">SILLAGE</text>
   <text x="450" y="300" font-size="92" font-style="italic">${blend.title}</text>
  </g>
  <g fill="#37160f" font-family="Arial,sans-serif" font-size="30">
   <text text-anchor="middle" x="450" y="435" fill="${tone}" letter-spacing="3">${escapeXML(header)}</text>
   ${lines.map(([k,v],i)=>`<g transform="translate(0,${511+i*72})">
    <text x="78" fill="${tone}">${escapeXML(k)}</text>
    <text x="822" text-anchor="end" font-size="${Array.from(String(v)).length>15?22:30}">${escapeXML(v)}</text>
    <path d="M78 21H822" stroke="#d7c4a9"/></g>`).join('')}
   <text x="450" y="1196" text-anchor="middle" font-size="22">${foot}</text>
  </g></svg>`
}
export function download(order,en){
  const url=URL.createObjectURL(new Blob([scentCard(order,en)],{type:'image/svg+xml;charset=utf-8'}))
  const a=document.createElement('a')
  a.download='Sillage-'+(order.id||order.options.formula)+'-'+(en?'en':'zh-Hant')+'.svg'
  a.href=url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
