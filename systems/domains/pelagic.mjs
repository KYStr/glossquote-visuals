import {randomBytes} from 'node:crypto';
import {dates,times,limit,quantity,total,occupancy,remaining,taipei,expired} from '../public/pelagic/sessions.mjs';

const demo={role:'demo',id:'demo'};
const manager=actor=>actor.role==='demo'||actor.role==='owner';
const valid=actor=>typeof actor?.id==='string'&&actor.id.trim().length>0;
const ticket=['date','time','adult','concession'];
const reference=['id','revision'];
const fields=new Map([
  ['book',[...ticket,'requestId']],['revise',[...reference,...ticket]],
  ['cancel',reference],['checkIn',reference]
]);
function check(condition,message){
  if(!condition)throw new Error(message);
}
const denied='無法執行這項操作。 | This action is unavailable.';
const stale='票券已變更，請核對最新憑證。 | Ticket changed. Check the latest pass.';
const invalid='請核對訂票欄位。 | Check the booking fields.';

export function seed(){
  const [first,second,third]=dates();
  const orders=[];
  function add(date,time,adult,concession,status='reserved'){
    const n=orders.length+1;
    orders.push({id:'PL-'+String(710400+n),revision:1,buyer:'sample-'+n,date,time,adult,concession,
      total:total({adult,concession}),status,changed:taipei()});
  }
  add(first,times[0],2,1,'checked');
  add(first,times[0],2,0);
  for(const [a,c] of [[4,2],[3,1],[2,3],[6,2]])add(first,times[1],a,c);
  for(const [a,c] of [[2,4],[3,3],[5,1],[4,2]])add(first,times[2],a,c);
  add(second,times[0],2,2);
  add(second,times[2],3,0);
  add(third,times[1],2,0);
  return {orders};
}

export function authorize(state,action,payload,actor=demo){
  if(!valid(actor)||!fields.has(action))return false;
  if(manager(actor))return true;
  if(actor.role==='staff')return action==='checkIn';
  if(actor.role!=='guest')return false;
  if(action==='book')return true;
  return (action==='revise'||action==='cancel')&&state.orders.some(o=>o.id===payload?.id&&o.buyer===actor.id);
}
export function project(state,actor=demo){
  check(valid(actor),denied);
  if(manager(actor))return state;
  const staff=actor.role==='staff';
  check(staff||actor.role==='guest',denied);
  const orders=state.orders.filter(o=>staff||o.buyer===actor.id)
    .map(({id,revision,date,time,adult,concession,status,changed,total:amount})=>({
      id,revision,date,time,adult,concession,status,changed,...(staff?{}:{total:amount})
    }));
  return staff?{orders}:{orders,used:occupancy(state.orders)};
}

export function apply(state,action,payload,actor=demo){
  check(authorize(state,action,payload,actor),denied);
  const keys=fields.get(action);
  check(payload!==null&&typeof payload==='object'&&!Array.isArray(payload)
    &&Object.keys(payload).length===keys.length&&keys.every(k=>Object.hasOwn(payload,k)),invalid);
  const {id,revision,requestId,date,time,adult,concession}=payload;
  const lookup=state.orders.find(o=>o.id===id);
  const changed=taipei();
  if(action==='book'){
    check(typeof requestId==='string'&&/^[a-zA-Z0-9-]{12,64}$/.test(requestId),invalid);
    check(!state.orders.some(o=>o.buyer===actor.id&&o.requestId===requestId),
      '這筆預訂已受理，請查看我的票券。 | Already reserved. Check My tickets.');
  }else{
    check(lookup&&lookup.revision===revision,stale);
    check(lookup.status==='reserved','此票券已報到或已取消。 | Already checked in or cancelled.');
    check(!expired(lookup,changed),'場次已開始，票券已過期。 | The session has started. This pass has expired.');
  }
  if(action==='cancel'||action==='checkIn'){
    lookup.status=action==='cancel'?'cancelled':'checked';
    lookup.changed=changed;
    // Keep the printed reference after admission so a second scan shows its status.
    return state;
  }
  check(dates().includes(date)&&times.includes(time),'請選擇未來七晚的有效場次。 | Choose a session in the next seven nights.');
  const proposal={date,time,adult,concession};
  check([adult,concession].every(n=>Number.isInteger(n)&&n>=0&&n<=limit)&&quantity(proposal)>=1&&quantity(proposal)<=limit,
    '每筆需選 1 至 8 張票。 | Choose between 1 and 8 tickets.');
  check(remaining(occupancy(state.orders),proposal,lookup)>=quantity(proposal),
    '場次餘額不足，請更改票數或時段。 | Not enough places. Change the count or session.');
  const record={...proposal,total:total(proposal),changed,status:'reserved'};
  if(action==='revise'){
    check(ticket.some(k=>proposal[k]!==lookup[k]),'票券內容相同，請先修改。 | Change at least one detail.');
    Object.assign(lookup,record,{revision:revision+1});
  }else{
    let newId;
    do {newId='PL-'+randomBytes(4).toString('hex').toUpperCase();}while(state.orders.some(o=>o.id===newId));
    state.orders.unshift({...record,id:newId,revision:1,buyer:actor.id,requestId});
  }
  return state;
}
