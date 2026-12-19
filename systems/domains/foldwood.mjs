import {randomBytes} from 'node:crypto';
import {shows, localTime, ended, amount, seats, available, occupancy} from '../public/foldwood/seats.mjs';

const demo = {role:'demo',id:'demo'};
const manager = a => ['demo','owner'].includes(a.role);
const valid = a => typeof a?.id==='string' && a.id.trim();
const ref = ['id','revision'];
const counts = ['family','adult','kits'];
const details = ['date',...counts];
const fields = new Map([
  ['book',['requestId',...details]], ['revise',[...ref,...details]], ['cancel',ref], ['checkIn',ref]
]);
const denied = '無法操作這張票。 | This pass is unavailable.';
const invalid = '請核對訂位內容。 | Check the booking details.';
function check(ok,message) { if(!ok) throw Error(message); }

export function seed() {
  const dates=shows(), orders=[];
  for(const [slot,family,adult] of [[0,1,0],[0,2,0],[1,3,0],[1,3,0],[1,2,1],[2,3,0],[2,3,0],[2,3,0],[4,1,2]]) {
    const n=orders.length+1, details={date:dates[slot],family,adult,kits:n===1?1:0};
    orders.push({...details,id:'FW-'+(810000+n),revision:1,buyer:'sample-'+n,total:amount(details),status:'reserved'});
  }
  return {orders};
}
export function authorize(state, action, payload, actor=demo) {
  if(!valid(actor)||!fields.has(action)) return false;
  if(manager(actor))return true;
  if(actor.role==='staff')return action==='checkIn';
  return actor.role==='guest' && (action==='book' ||
    (['revise','cancel'].includes(action)&&state.orders.some(o=>o.id===payload?.id&&o.buyer===actor.id)));
}
export function project(state, actor=demo) {
  check(valid(actor),denied);
  if(manager(actor))return state;
  const staff=actor.role==='staff';
  check(staff||actor.role==='guest',denied);
  const orders=state.orders.filter(o=>staff||o.buyer===actor.id)
    .map(({id,revision,status,date,family,adult,kits,total})=>({
      id,revision,status,date,family,adult,kits,...staff?{}:{total}
    }));
  return staff?{orders}:{orders,used:occupancy(state.orders)};
}
export function apply(state, action, payload, actor=demo) {
  check(authorize(state,action,payload,actor),denied);
  const keys=fields.get(action);
  check(payload&&typeof payload==='object'&&!Array.isArray(payload)&&Object.keys(payload).length===keys.length&&
    keys.every(k=>Object.hasOwn(payload,k)),invalid);
  const {requestId,id,revision,date,family,adult,kits}=payload;
  const now=localTime();
  let order;
  if(action==='book') {
    check(typeof requestId==='string'&&/^[A-Za-z0-9-]{12,64}$/.test(requestId),invalid);
    check(!state.orders.some(o=>o.requestId===requestId&&o.buyer===actor.id),
      '已收到預訂，請查閱我的票。 | Already booked. See My passes.');
  } else {
    order=state.orders.find(o=>o.id===id);
    check(order&&revision===order.revision,'票券已更新，請核對票號。 | This pass has changed. Check its number.');
    check(order.status==='reserved','票券已取消或已報到。 | This pass has been cancelled or used.');
    check(!ended(order,now),'已過開演時間。 | This performance has started.');
  }
  if(action==='checkIn'||action==='cancel') {
    order.status=action==='checkIn'?'checked':'cancelled';
    return state;
  }
  check(shows(now).includes(date),'請選擇尚未開演的場次。 | Choose an upcoming show.');
  check(counts.every(k=>Number.isInteger(payload[k])&&payload[k]>=0&&payload[k]<=6)&&seats(payload)>0&&seats(payload)<=6,
    '每筆可訂 1 至 6 席。 | Reserve 1 to 6 seats per order.');
  check(kits<=seats(payload),'每人至多加購一份材料包。 | One extra kit per visitor.');
  check(available(occupancy(state.orders),date,order)>=seats(payload),
    '剩餘座位不足，請換場或減少人數。 | Not enough seats. Try another date or fewer visitors.');
  const record={date,family,adult,kits,total:amount(payload),status:'reserved'};
  if(order) {
    check(details.some(k=>payload[k]!==order[k]),'請先變更內容。 | Make a change first.');
    Object.assign(order,record,{revision:revision+1});
  } else {
    let newId;
    do{newId='FW-'+randomBytes(4).toString('hex').toUpperCase();}while(state.orders.some(o=>o.id===newId));
    state.orders.unshift({...record,id:newId,revision:1,buyer:actor.id,requestId});
  }
  return state;
}
