// All times are local to the fictional festival (Taipei, UTC+8).
export const films = [
  {
    title: ['末班電車', 'Last Train'], image: 'cover', focus: .65,
    theme: ['移動', 'Transit'], length: 24, format: '16 mm', director: ['林知夏', 'Chih-Hsia Lin'],
    synopsis: ['末班車駛離市區。她沿著玻璃上的水痕，認出一座已經拆掉的月台。', 'On the last train out of town, a passenger traces raindrops on the glass and recognises a platform torn down years ago.'],
    alt: ['紅衣乘客望向沾滿雨水的列車窗，對向車廂的燈光掠過。', 'A passenger in red watches a passing train through rain-streaked glass.']
  },
  {
    title: ['港口夜雨', 'Rain Port'], image: 'pier', focus: .73,
    theme: ['海洋', 'Sea'], length: 32, format: 'DCP', director: ['沈晏', 'Yan Shen'],
    synopsis: ['休漁的第一個晚上，甲板上的工作燈仍然亮著。雨水把一艘船拆成千萬片。', 'The deck lights are still on the first night of the fishing ban. Rain breaks the boat into a thousand reflections.'],
    alt: ['暴雨斜掃漁船，橘色燈影在海面波動。', 'Driving rain over a trawler and its amber reflection.']
  },
  {
    title: ['天光之前', 'First Sun'], image: 'first', focus: .81,
    theme: ['棲居', 'Habitat'], length: 21, format: 'Super 8', director: ['何北', 'Pei Ho'],
    synopsis: ['最後一座鴿舍即將搬走。清晨，養鴿人打開籠門，等牠們再繞屋頂一圈。', 'The last pigeon loft is about to move. At dawn the keeper opens the gate and waits for one more lap over the rooftops.'],
    alt: ['一群鴿子飛過海灣日出，養鴿人在屋頂眺望。', 'A flock flies past the rising sun as the keeper watches from a rooftop.']
  }
]
export const venues = [['海線一廳','Coast 1'],['海線二廳','Coast 2']]
export const dates = [['4.16 五','16 Apr Fri'],['4.17 六','17 Apr Sat'],['4.18 日','18 Apr Sun']]
export const tariffs = {standard: 220, student: 160}
export const types = {standard:['全票','Standard'],student:['學生票','Student']}
export const statuses = {
  booked: ['已預約','Booked'], verified: ['已驗票','Verified'],
  admitted: ['已入場','Admitted'], cancelled: ['已取消','Cancelled']
}
export const shows = [
  ['A1',0,0,0, 18,30,20], ['A2',1,0,1, 18,45,6], ['A3',2,0,0, 19,30,20],
  ['B1',1,1,0, 14, 0,20], ['B2',2,1,1, 14,15,12], ['B3',0,1,0, 15, 0,20],
  ['C1',2,2,0, 16, 0,20], ['C2',0,2,1, 16,15,12], ['C3',1,2,0, 17, 0,20]
].map(([id,film,day,venue,h,m,capacity])=>{
  const start=h*60+m
  return {id,film,day,venue,start,end:start+films[film].length,capacity}
})
export const findShow = id => shows.find(s=>s.id===id)
export const clock = min => [Math.floor(min/60),min%60].map(n=>String(n).padStart(2,'0')).join(':')
export const time = s => clock(s.start)+'–'+clock(s.end)
export const active = o => o.status!=='cancelled'
export function seats(orders,s,except) {
  return orders.reduce((n,o)=>o.show===s.id && active(o) && except!==o.id ? n-o.qty : n, s.capacity)
}
export function clash(orders,s,except) {
  return orders.find(o=>{
    if(!active(o)||o.id===except)return false
    const old=findShow(o.show)
    return old.day===s.day && old.start<s.end && s.start<old.end
  })
}

// An explicit request is only a preference. A sold-out or overlapping show
// cannot win, even when it's the sole result under the current filters.
export function chooseShow(film, requested, scope, qty, free) {
  const all=shows.filter(s=>s.film===film)
  const filtered=all.filter(s=>scope.includes(s.id))
  const preferred=all.find(s=>s.id===requested)
  const candidates=preferred?[preferred,...filtered,...all]:[...filtered,...all]
  return (candidates.find(s=>free(s)>=qty) ?? candidates.find(s=>free(s)>0))?.id
}
