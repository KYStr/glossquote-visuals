import {estimate,slots,topics,statuses} from './plan.mjs'

export function formula(t){
  return [
    t('每座額定功率 12 MW。裝置容量等於 12 MW 乘上風機座數。','Each turbine is rated at 12 MW. Installed capacity is 12 MW times the turbine count.'),
    t('假設容量因數 =（風速數值 − 1）× 5%，在 4 至 14 m/s 之間線性變化。另假設系統損失 10%。',
      'Assumed capacity factor = (wind speed in m/s − 1) × 5%, linear from 4 to 14 m/s. We assume 10% system losses.'),
    t('年發電量（GWh）= 裝置容量（MW）× 8,760 小時 × 容量因數 × 90% ÷ 1,000，取至小數一位。',
      'Annual output (GWh) = capacity (MW) × 8,760 hours × capacity factor × 90% ÷ 1,000, rounded to one decimal place.'),
    t('虛構的線性模型，未納入場址實測、功率曲線、尾流或停機。畫面風向僅為示意。不可作為工程或投資判斷。',
      'A fictional linear model without site measurements, turbine power curves, wake or downtime. Wind direction is illustrative. Do not use for engineering or investment decisions.')
  ]
}
export function chart({wind,count}){
  const x=v=>4+(v-4)*14
  const y=v=>56-estimate(v,count).gwh*50/estimate(14,40).gwh
  return {curve:'M4 '+y(4)+' L144 '+y(14),stem:'M'+x(wind)+' 56V'+y(wind),cx:x(wind),cy:y(wind)}
}
export function sheet(plan,en){
  const t=(zh,english)=>en?english:zh
  const {wind,count}=plan
  const {mw,percent,gwh}=estimate(wind,count)
  const {curve,stem,cx,cy}=chart(plan)
  const title=t('離岸風場規模估算','Offshore wind estimate')
  const rows=[
    [t('風速','Wind speed'),wind+' m/s'],
    [t('風機座數','Turbines'),count+' × 12 MW'],
    [t('裝置容量','Installed capacity'),mw+' MW'],
    [t('假設容量因數','Assumed capacity factor'),percent+'%']
  ]
  if(plan.slot){
    rows.push([t('洽談方向','Scope'),t(...topics[plan.topic])],[t('示意時段','Demo slot'),t(...slots[plan.slot])+' UTC+8'],
      [t('洽談狀態','Request status'),t(...statuses[plan.status])])
  }
  return `<!doctype html><html lang="${en?'en':'zh-Hant'}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>TURBINE · ${title}</title>
<style>
@page{size:A4;margin:17mm}body{font:16px/1.5 system-ui,sans-serif;color:#073441;margin:5% auto;max-width:700px;padding:0 5%}
header,section,div{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
header,section{border-bottom:2px solid #073441;padding-bottom:18px}div{border-bottom:1px solid #adcbce;padding:9px 0}
strong{font-size:40px;letter-spacing:-.045em}svg{width:180px}footer{font-size:14px;margin-top:24px}footer p:last-child{font-weight:700}
@media print{body{margin:0;padding:0;font-size:11pt}footer{font-size:10pt}}
</style></head><body><header><b>TURBINE　風序</b>${t('概念規劃','Concept study')}</header>
<h1>${title}</h1><section><span>${t('示意年發電量','Estimated annual output')}<br><strong>${gwh.toFixed(1)} GWh</strong></span>
<svg viewBox="0 0 148 66" fill="none" stroke="#007581" stroke-width="2"><path d="M4 56H144" stroke-width="1"/><path d="${curve} ${stem}"/><circle cx="${cx}" cy="${cy}" r="3" fill="#efff54"/></svg></section>
${rows.map(([label,value])=>'<div>'+label+'<b>'+value+'</b></div>').join('')}
<footer>${formula(t).map(text=>'<p>'+text+'</p>').join('')}</footer></body></html>`
}
export function download(plan,en){
  const url=URL.createObjectURL(new Blob([sheet(plan,en)],{type:'text/html;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=url
  a.download='TURBINE-'+plan.count+'x12MW-'+(en?'en':'zh-Hant')+'.html'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
