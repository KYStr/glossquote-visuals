import {randomUUID} from 'node:crypto'
import {route,trips,kit,seats,editable,totalFor,validAlias} from '../public/ridge/trips.mjs'

const demo={role:'demo',id:'demo'}
const denied='沒有此操作的權限。 | Access denied.'
const stale='預約已更新，請重新核對。 | Booking changed. Check it again.'
const fields=['alias','trip','date','party','gear','total']
const valid=a=>typeof a?.id==='string'&&a.id.trim().length>0&&['demo','owner','guest','staff'].includes(a.role)
const own=(b,a)=>b.buyer===a.id&&!b.sample
function check(ok,message='請核對預約欄位。 | Check the booking fields.'){
  if(!ok)throw Error(message)
}
function exact(p,keys){
  check(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)))
}
export function authorize(s,action,p,a=demo){
  if(!valid(a))return false
  if(['accept','checkin'].includes(action))return a.role!=='guest'
  if(a.role==='staff')return false
  if(action==='reserve')return true
  return ['change','cancel'].includes(action)&&s.bookings.some(b=>b.id===p?.id&&own(b,a))
}
export function project(s,a=demo){
  check(valid(a),denied)
  if(a.role==='owner'||a.role==='demo')return s
  const staff=a.role==='staff'
  const bookings=s.bookings.filter(b=>staff||own(b,a)).map(b=>{
    const {id,revision,alias,trip,date,party,gear,status,sample}=b
    const row={id,revision,alias,trip,date,party,gear,status,sample}
    if(!staff)row.total=b.total
    return row
  })
  if(staff)return {bookings}
  // Guests see anonymous occupancy for each departure, never the other parties.
  const occupied={}
  for(const trip of trips)for(const date of trip.dates)occupied[date]=trip.capacity-seats(s,trip,date)
  return {bookings,occupied}
}
function details(s,p,omit){
  const {alias,trip,date,party,gear}=p
  const tour=route(trip)
  check(tour&&tour.dates.includes(date),'請選擇此行程的出發日。 | Choose a departure for this trip.')
  check(kit(gear),'請重新選擇裝備。 | Select your equipment again.')
  check(validAlias(alias),'請用文字開頭的假名，限 1 至 20 字。 | Use a 1–20 character alias starting with a letter.')
  check(Number.isSafeInteger(party)&&party>=1&&party<=4,'每筆限 1 至 4 人。 | Book for 1–4 people.')
  const total=totalFor(p)
  check(p.total===total,'金額有誤，請核對最新費用。 | Check the current price.')
  check(party<=seats(s,tour,date,omit),'餘位不足，請更換日期或人數。 | Too few places. Change the date or group size.')
  return {alias,trip,date,party,gear,total}
}
export function apply(s,action,p,a=demo){
  check(authorize(s,action,p,a),denied)
  if(action==='reserve'){
    exact(p,['requestId',...fields])
    check(typeof p.requestId==='string'&&/^[a-zA-Z0-9_-]{16,64}$/.test(p.requestId))
    check(!s.bookings.some(b=>b.buyer===a.id&&b.requestId===p.requestId),
      '已收到這筆預約，請查看我的預約。 | Already submitted. See My trips.')
    check(s.bookings.length<1000,'示範名冊已滿。 | Demo roster full.')
    const values=details(s,p)
    s.bookings.unshift({...values,id:'RG-'+s.serial++,revision:randomUUID(),buyer:a.id,
      requestId:p.requestId,sample:false,status:'pending'})
    return s
  }
  exact(p,['id','revision',...(action==='change'?fields:[])])
  const b=s.bookings.find(b=>b.id===p.id)
  check(b&&b.revision===p.revision,stale)
  if(action==='accept'){
    check(b.status==='pending',stale)
    b.status='accepted'
  }else if(action==='checkin'){
    check(b.status==='accepted',stale)
    b.status='arrived'
  }else{
    check(editable(b),'限報到前修改或取消有效預約。 | Only active trips can be changed before check-in.')
    if(action==='cancel')b.status='cancelled'
    else{
      const values=details(s,p,b.id)
      check(fields.some(k=>b[k]!==values[k]),'尚未修改內容。 | No changes made.')
      Object.assign(b,values,{status:'pending'})
    }
  }
  b.revision=randomUUID()
  return s
}
export function seed(){
  const s={serial:4120,bookings:[]}
  for(const [index,day,party,gear,alias,stage] of [
    [2,2,3,'poles','楓',2],[0,0,3,'pack','Sora',1],[1,2,2,'own','Yuki',0],
    [1,2,4,'set','淺川',1],[1,0,2,'poles','Rui',0]
  ]){
    const trip=trips[index]
    const p={trip:trip.id,date:trip.dates[day],party,gear,alias,requestId:'sample-ridge-'+s.serial}
    apply(s,'reserve',{...p,total:totalFor(p)},{id:'sample-'+s.serial,role:'guest'})
    const b=s.bookings[0]
    b.sample=true
    for(const action of ['accept','checkin'].slice(0,stage))apply(s,action,{id:b.id,revision:b.revision})
  }
  return s
}
