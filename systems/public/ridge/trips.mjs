import {section} from './section.mjs'

export const trips=[
  {
    id:'cedar',name:['杉谷漫步','Cedar Vale'],camp:['杉谷','Cedar'],grade:['入門','Easy'],duration:['半日','Half day'],
    audience:['初訪山徑、能連走三小時的旅人。','For new hikers comfortable walking for three hours.'],
    story:['從溪口木橋進杉林，沿著覆滿青苔的石階到杉谷營地。午間搭林道接駁車下山。','Cross the footbridge into the cedars and climb mossy steps to Cedar Camp. Take the forest shuttle down at noon.'],
    includes:['嚮導、午餐與回程接駁','Guide, lunch and return shuttle'],
    start:'08:30',end:'13:00',days:1,price:1680,capacity:8,stop:32,
    dates:['2027-04-03','2027-04-17','2027-05-01','2027-05-15']
  },
  {
    id:'cloud',name:['雲脊縱走','Cloud Spine'],camp:['雲脊','Cloud'],grade:['中階','Moderate'],duration:['兩天一夜','2 days'],
    audience:['有單日爬升 800 公尺經驗，想嘗試過夜的健行者。','For hikers who have climbed 800 m in a day and want to try an overnight trek.'],
    story:['第一晚住杉谷山屋。天亮後走出林線，沿著雲海邊緣轉進雲脊營地，午後搭接駁車回溪口。','Sleep in Cedar Hut. At first light, climb above the trees and follow the cloud line into Cloud Camp. Ride back to the trailhead that afternoon.'],
    includes:['嚮導、山屋一晚、四餐與回程接駁','Guide, one hut night, four meals and return shuttle'],
    start:'09:00',end:'16:30',days:2,price:4680,capacity:6,stop:80,
    dates:['2027-04-10','2027-04-24','2027-05-08','2027-05-22']
  },
  {
    id:'amber',name:['丹峰登頂','Amber Peak'],camp:['丹峰','Amber'],grade:['進階','Hard'],duration:['三天兩夜','3 days'],
    audience:['熟悉高山環境、能連日背負行囊爬升的登山者。','For experienced alpine trekkers used to carrying a pack on consecutive climbs.'],
    story:['在杉谷與雲脊各住一晚。第三天摸早出發，循轉折的岩稜登上丹峰營地，從峰頂站搭纜車下山。','Stay a night each at Cedar and Cloud. Before dawn on day three, follow rocky switchbacks up to Amber Camp and return by summit gondola.'],
    includes:['嚮導、山屋兩晚、七餐與回程纜車','Guide, two hut nights, seven meals and return gondola'],
    start:'08:00',end:'15:30',days:3,price:7980,capacity:5,stop:132,
    dates:['2027-04-09','2027-04-23','2027-05-07','2027-05-21']
  }
].map(trip=>{
  const points=section.slice(0,trip.stop+1)
  const [length,elevation]=points.at(-1)
  const ascent=points.reduce((sum,[,y],i)=>sum+(i?Math.max(0,y-points[i-1][1]):0),0)
  return {...trip,points,distance:(length/100).toFixed(1),elevation,ascent}
})
export const gear=[
  {id:'own',label:['自備裝備','Own gear'],price:0},
  {id:'poles',label:['登山杖一對','Two poles'],price:180},
  {id:'pack',label:['35 L 背包','35 L pack'],price:320},
  {id:'set',label:['登山杖與背包','Poles + pack'],price:450}
]
export const statuses={
  pending:['待嚮導收單','Awaiting guide'],accepted:['已收單','Accepted'],
  arrived:['已報到','Checked in'],cancelled:['已取消','Cancelled']
}
export const route=id=>trips.find(x=>x.id===id)
export const kit=id=>gear.find(x=>x.id===id)
export const editable=o=>o.status==='pending'||o.status==='accepted'
export const totalFor=p=>(route(p.trip).price+kit(p.gear).price)*p.party
export const validAlias=s=>typeof s==='string'&&/^[\p{L}][\p{L}\p{M}\p{N} _-]{0,19}$/u.test(s)&&s===s.trim()
export function seats(state,trip,date,omit){
  const reserved=state.occupied?.[date]??state.bookings.reduce((sum,b)=>sum+(b.date===date&&b.status!=='cancelled'?b.party:0),0)
  const self=state.bookings.find(b=>b.id===omit&&b.date===date&&editable(b))
  return trip.capacity-reserved+(self?.party??0)
}
