export const price={adult:480,concession:320};
export const times=['18:00','19:15','20:30'];
export const capacity=24;
export const limit=8;
export const quantity=o=>o.adult+o.concession;
export const total=o=>o.adult*price.adult+o.concession*price.concession;
export const key=o=>o.date+'T'+o.time;
export const code=o=>o.id+'-'+o.revision;
export const taipei=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,16);
export function dates(){
  const start=Date.parse(taipei().slice(0,10)+'T00:00:00Z');
  return Array.from({length:7},(_,i)=>new Date(start+86400000*(1+i)).toISOString().slice(0,10));
}
export function occupancy(orders){
  const used={};
  for(const o of orders) if(o.status!=='cancelled')used[key(o)]=(used[key(o)]||0)+quantity(o);
  return used;
}
export function remaining(used,slot,original){
  // Editing a reservation may reuse its own seats, even if that session sold out.
  const held=original?.status==='reserved'&&key(original)===key(slot)?quantity(original):0;
  return capacity-(used[key(slot)]||0)+held;
}

export const expired=(o,now=taipei())=>o.status==='reserved'&&key(o)<=now;
