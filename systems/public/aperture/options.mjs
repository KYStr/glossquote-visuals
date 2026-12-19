export const options = {
  mount: {label:['相機卡口','Lens mount'],choices:{
    e:['E 卡口','E mount',0], z:['Z 卡口','Z mount',800], l:['L 卡口','L mount',800]
  }},
  finish: {label:['鏡筒飾面','Barrel finish'],choices:{
    black:['曜石黑','Obsidian',0], silver:['緞面銀','Satin silver',1200]
  }},
  kit: {label:['隨附配件','Accessories'],choices:{
    lens:['前後鏡頭蓋','Front & rear caps',0],hood:['加金屬遮光罩','Add a metal hood',1600],
    field:['加遮光罩與收納包','Add a hood & case',2400]
  }},
  shop: {label:['取貨門市','Collect from'],choices:{
    taipei:['台北中山','Zhongshan, Taipei',0],taichung:['台中西區','West Dist., Taichung',0]
  }}
}
export const fields=Object.keys(options)
export const standard={mount:'e',finish:'black',kit:'lens',shop:'taipei'}
export const price=spec=>fields.reduce((sum,field)=>sum+options[field].choices[spec[field]][2],24800)
export const validName=s=>typeof s==='string' && s.length<=40 && /^\p{L}[\p{L}\p{N} _-]{0,19}$/u.test(s.trim())
export const statuses={placed:['待接單','Submitted'],preparing:['備貨中','Preparing'],ready:['可取貨','Ready for pickup'],
  collected:['已取貨','Collected'],cancelled:['已取消','Cancelled']}
export const next={placed:'prepare',preparing:'ready',ready:'collect'}
