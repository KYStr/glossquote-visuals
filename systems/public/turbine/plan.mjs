// A deliberately fictional planning exercise. Same calculation on both sides.
export const rated=12
export const slots={
  tue:['週二 10:00','Tue 10:00'],wed:['週三 14:00','Wed 14:00'],fri:['週五 16:00','Fri 16:00']
}
export const topics={
  site:['場址初選','Site screening'],layout:['機組配置','Array layout'],grid:['併網規劃','Grid connection']
}
export const coasts={north:['北部','North'],west:['西部','West'],south:['南部','South']}
export const statuses={
  new:['待安排','Requested'],scheduled:['已排定','Scheduled'],done:['已完成','Completed'],cancelled:['已取消','Cancelled']
}
export const photos={strait:['機艙近景','Nacelle'],cover:['開闊海域','Open water'],sound:['多排機組','Turbine rows']}
export const fields=['coast','topic','photo','wind','count','titleZh','titleEn','bodyZh','bodyEn']
export const appointments=['company','topic','slot','wind','count','note']
export const capacity=3
export const bounds={wind:[4,14,.5],count:[1,40,1]}
export function estimate(wind,count){
  if(typeof wind!=='number'||!Number.isInteger(wind*2)||wind<4||wind>14||
    !Number.isInteger(count)||count<1||count>40)throw Error('請確認風速與座數。 | Check wind speed and turbine count.')
  const mw=rated*count
  const percent=(wind-1)*5
  const gwh=Math.round(mw*8760*percent*9/100000)/10
  return {mw,percent,gwh}
}
export function availability(requests){
  return Object.fromEntries(Object.keys(slots).map(s=>[s,capacity-requests.filter(
    r=>r.slot===s&&['new','scheduled'].includes(r.status)).length]))
}
export function plain(value,max,min=1){
  return typeof value==='string'&&value.trim()===value&&value.length>=min&&value.length<=max&&
    !/[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(value)
}
export const validCase=c=>['coast','topic','photo'].every(key=>typeof c[key]==='string')&&
  Object.hasOwn(coasts,c.coast)&&Object.hasOwn(topics,c.topic)&&Object.hasOwn(photos,c.photo)&&
  plain(c.titleZh,30)&&plain(c.titleEn,60)&&plain(c.bodyZh,220)&&plain(c.bodyEn,500)
