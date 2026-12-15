import { randomUUID } from 'node:crypto';
import { active, conflict, day, locks, lapsed, nights, occupant, plus, returns, types, validPeriod } from '../public/stay/rooms.mjs';

const demo = { id:'demo', role:'demo' };
const internal = a => ['demo','owner','staff'].includes(a?.role) && typeof a.id === 'string' && a.id.trim().length > 0;
const roomFields = ['room','revision'];
const stayFields = ['id','revision'];
const details = ['room','start','end','people'];
const actions = new Map([
  ['book',[...details,'revision']], ['amend',[...stayFields,...details]],
  ['cancel',stayFields], ['checkIn',stayFields], ['checkOut',stayFields],
  ['startClean',roomFields], ['finishClean',roomFields], ['approve',roomFields],
  ['returnClean',[...roomFields,'reason']], ['lock',[...roomFields,'reason']], ['unlock',roomFields],
]);
function ensure(ok, reason) { if (!ok) throw new Error(reason); }
export function authorize(state,action,payload,actor=demo) {
  const keys=actions.get(action);
  return Boolean(internal(actor) && keys && payload && typeof payload==='object' && !Array.isArray(payload)
    && Object.keys(payload).length===keys.length && keys.every(k=>Object.hasOwn(payload,k)));
}
export function project(state,actor=demo) {
  if (!internal(actor)) return {};
  if (actor.role!=='staff') return state;
  const { rooms, bookings, log } = state;
  return { rooms, bookings, log:log.map(({actorId, ...entry})=>entry) };
}
function record(s,actor,action,room,booking,reason,from,at=Date.now()) {
  const event={at,room:room.id,action,actorId:actor.id,role:actor.role};
  if (booking) Object.assign(event,{id:booking.id,code:booking.code,start:booking.start,end:booking.end,people:booking.people});
  if (reason) event.reason=reason;
  if (from) event.from=from;
  s.log.unshift(event);
  if (s.log.length>500) s.log.length=500;
}
function makeBooking(s,r,start,end,people,status='booked') {
  const n=++s.serial;
  const b={id:'ST'+n, code:'G'+(n+207), revision:randomUUID(),room:r.id,start,end,people,status,
    total:types[r.type].rate*nights(start,end)};
  s.bookings.push(b);
  return b;
}
export function seed() {
  const d=day();
  const rooms=['double','twin','double','suite','twin','family','suite','double','suite','double','twin','family']
    .map((type,i)=>({id:String(201+Math.floor(i/4)*100+i%4),type,revision:randomUUID(),condition:'ready'}));
  const s={rooms,bookings:[],serial:1200,log:[]};
  const at=Date.now();
  const setup = (i,a,b,n,status) => makeBooking(s,rooms[i],plus(d,a),plus(d,b),n,status);
  setup(0,-2,0,2,'in');
  setup(0,0,2,2);
  setup(1,2,4,1);
  setup(3,0,1,2);
  setup(4,1,4,2);
  setup(6,-1,2,2,'in');
  setup(8,1,2,2);
  setup(9,-2,1,1,'in');
  setup(11,3,5,4);
  rooms[10].condition='locked';
  rooms[10].reason='ac';
  record(s,demo,'lock',rooms[10],null,'ac',null,at-90*60000);
  for (const [index,condition,mins] of [[5,'inspect',75],[8,'cleaning',42],[2,'dirty',8]]) {
    const r=rooms[index];
    r.condition=condition;
    const out=setup(index,-2,0,2,'out');
    record(s,demo,'checkOut',r,out,null,null,at-mins*60000);
    if (condition!=='dirty') record(s,demo,'startClean',r,null,null,null,at-(mins-15)*60000);
    if (condition==='inspect') record(s,demo,'finishClean',r,null,null,null,at-17*60000);
  }
  s.log.sort((a,b)=>b.at-a.at);
  return s;
}

const stale='房況或訂單已更新，請重新開啟核對。 | Room or booking changed. Reopen and review.';
const blocked='房間狀態已變更，請重新確認。 | This operation is unavailable for the current room status.';
const invalid='請檢查操作與欄位。 | Check the action and fields.';
function validateStay(s,r,p,today,skip) {
  ensure(validPeriod(p.start,p.end,today),'入住須從今天起，限 30 晚，退房日須在一年內。 | Choose 1–30 nights from today, ending within 365 days.');
  ensure(Number.isInteger(p.people) && p.people>0 && p.people<=types[r.type].capacity,'人數超過房型限制。 | Choose a party size within the room capacity.');
  ensure(r.condition!=='locked','維修房暫停訂房。 | This room is under maintenance.');
  ensure(!conflict(s,r.id,p.start,p.end,skip),'這段時間已有訂房，請另選日期或房間。 | This room is already booked for those dates.');
}
export function apply(state,action,p,actor=demo) {
  ensure(authorize(state,action,p,actor),'沒有操作權限或欄位有誤。 | Access denied or invalid fields.');
  const s=state, today=day();
  const b=Object.hasOwn(p,'id') ? s.bookings.find(x=>x.id===p.id) : null;
  if (Object.hasOwn(p,'id')) ensure(b && b.revision===p.revision,stale);
  const r=s.rooms.find(x=>x.id===(Object.hasOwn(p,'room')?p.room:b?.room));
  ensure(r,invalid);
  if (!b) ensure(p.revision===r.revision,stale);
  let booking=b, from;
  switch(action) {
    case 'book':
      validateStay(s,r,p,today);
      ensure(s.bookings.length<1800,'試用訂單已滿。 | Demo booking limit reached.');
      booking=makeBooking(s,r,p.start,p.end,p.people);
      break;
    case 'amend':
      ensure(b.status==='booked' && !lapsed(b,today),stale);
      validateStay(s,r,p,today,b.id);
      ensure(details.some(k=>b[k]!==p[k]),'訂房內容尚未變更。 | No booking changes were made.');
      from={room:b.room,start:b.start,end:b.end,people:b.people};
      s.rooms.find(x=>x.id===b.room).revision=randomUUID();
      Object.assign(b,{room:r.id,start:p.start,end:p.end,people:p.people,total:types[r.type].rate*nights(p.start,p.end)});
      break;
    case 'cancel':
      ensure(b.status==='booked' && !lapsed(b,today),stale);
      b.status='cancelled';
      break;
    case 'checkIn':
      ensure(b.status==='booked' && b.start<=today && b.end>today,'僅能在住宿期間辦理入住。 | Check in during the booked stay.');
      ensure(r.condition==='ready' && !occupant(s,r.id),'須先退房並通過驗收。 | Check out the previous guest and pass inspection first.');
      b.status='in';
      b.checkedIn=today;
      break;
    case 'checkOut':
      ensure(b.status==='in' && r.condition==='ready',blocked);
      b.status='out';
      b.checkedOut=today;
      r.condition='dirty';
      break;
    case 'lock':
      ensure(r.condition==='ready' && locks.includes(p.reason),blocked);
      ensure(!s.bookings.some(x=>x.room===r.id && active(x)),'請先處理在住或未結訂單，再鎖房。 | Resolve all active bookings before locking.');
      r.condition='locked'; r.reason=p.reason;
      break;
    case 'unlock':
      ensure(r.condition==='locked',blocked);
      r.condition='inspect'; delete r.reason;
      break;
    case 'startClean':
      ensure(r.condition==='dirty',blocked);
      r.condition='cleaning';
      break;
    case 'finishClean':
      ensure(r.condition==='cleaning',blocked);
      r.condition='inspect'; delete r.reason;
      break;
    case 'returnClean':
      ensure(r.condition==='inspect' && returns.includes(p.reason),blocked);
      r.condition='dirty'; r.reason=p.reason;
      break;
    case 'approve':
      ensure(r.condition==='inspect',blocked);
      r.condition='ready';
      break;
    default: throw new Error(invalid);
  }
  r.revision=randomUUID();
  if (b) b.revision=randomUUID();
  record(s,actor,action,r,booking,p.reason,from);
  return s;
}
