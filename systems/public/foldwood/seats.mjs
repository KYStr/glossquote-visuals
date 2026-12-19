export const capacity = 18;
export const price = Object.freeze({family:980,adult:560,kits:240});
export const seats = o => o.family*2+o.adult;
export const amount = o => price.family*o.family+price.adult*o.adult+price.kits*o.kits;
export const code = o => o.id+'-'+o.revision;
export const localTime = () => new Date(Date.now()+8*3600000).toISOString().slice(0,16);
export const ended = (o,now=localTime()) => o.date+'T14:30'<=now;
export function shows(now=localTime()) {
  const result=[];
  const d=new Date(now.slice(0,10)+'T00:00:00Z');
  while(result.length<6) {
    if([6,0].includes(d.getUTCDay())&&!ended({date:d.toISOString().slice(0,10)},now))
      result.push(d.toISOString().slice(0,10));
    d.setUTCDate(d.getUTCDate()+1);
  }
  return result;
}
export function occupancy(orders) {
  const used={};
  for(const o of orders) if(o.status!=='cancelled')used[o.date]=(used[o.date]||0)+seats(o);
  return used;
}
export const available=(used,date,editing)=>capacity-(used[date]||0)+
  (editing?.status==='reserved'&&editing.date===date?seats(editing):0);
