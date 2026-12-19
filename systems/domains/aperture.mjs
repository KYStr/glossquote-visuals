import {randomUUID, randomInt} from 'node:crypto'
import {options,fields,standard,price,validName,next} from '../public/aperture/options.mjs'

const demo={id:'demo',role:'demo'}
const denied='沒有操作權限。 | Access denied.'
const stale='訂單已更新，請重新核對。 | This order changed. Review it again.'
const check=(ok,why='請確認訂單欄位。 | Check the order fields.')=>{if(!ok)throw Error(why)}
function exact(o,keys){
  check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)))
}
function orderFields(p){
  exact(p.options,fields)
  for(const f of fields)check(typeof p.options[f]==='string'&&Object.hasOwn(options[f].choices,p.options[f]))
  check(validName(p.nickname),'請用文字開頭的假名，限 1 到 20 字。 | Use a 1–20 character alias starting with a letter.')
  return {nickname:p.nickname.trim(),options:{...p.options},total:price(p.options)}
}
const valid=a=>typeof a?.id==='string'&&!!a.id.trim()&&['demo','owner','staff','guest'].includes(a.role)
const own=(o,a)=>o.buyer===a.id&&!o.sample
export function authorize(s,action,p,a=demo){
  if(!valid(a))return false
  if(['prepare','ready','collect'].includes(action))return a.role!=='guest'
  if(a.role==='staff')return false
  return action==='place'||(['revise','cancel'].includes(action)&&s.orders.some(o=>o.id===p?.id&&own(o,a)))
}
export function project(s,a=demo){
  check(valid(a),denied)
  if(a.role==='owner'||a.role==='demo')return s
  const staff=a.role==='staff'
  return {orders:s.orders.filter(o=>staff||own(o,a)).map(o=>{
    const {id,revision,status,nickname,options,created,updated,sample}=o
    const visible={id,revision,status,nickname,options:{...options},created,updated,sample}
    if(!staff||sample)visible.code=o.code
    if(!staff)visible.total=o.total
    return visible
  })}
}
export function apply(s,action,p,a=demo){
  check(authorize(s,action,p,a),denied)
  const now=Date.now()
  if(action==='place'){
    exact(p,['requestId','nickname','options'])
    const {requestId}=p
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId))
    check(!s.orders.some(o=>o.buyer===a.id&&o.requestId===requestId),'已收到試訂，請查看訂單。 | Already submitted. Check your orders.')
    check(s.orders.length<1000,'試訂已滿。 | Trial order limit reached.')
    const details=orderFields(p)
    s.orders.unshift({...details,buyer:a.id,requestId,id:'AP-'+s.serial++,revision:randomUUID(),sample:false,
      code:String(randomInt(100000,1000000)),status:'placed',created:now,updated:now})
    return s
  }
  exact(p,['id','revision',...({revise:['nickname','options'],collect:['code']}[action]||[])])
  const o=s.orders.find(o=>o.id===p.id)
  check(o&&o.revision===p.revision,stale)
  if(action==='revise'||action==='cancel'){
    check(o.status==='placed','門市開始備貨前才可修改或取消。 | Changes are only possible before preparation starts.')
    if(action==='cancel')o.status='cancelled'
    else{
      const details=orderFields(p)
      check(details.nickname!==o.nickname||fields.some(f=>details.options[f]!==o.options[f]),'尚未更改任何項目。 | No changes made.')
      Object.assign(o,details)
    }
  }else{
    check(next[o.status]===action,stale)
    if(action==='collect')check(p.code===o.code,'請再次核對取貨碼。 | Check the pickup code again.')
    o.status={prepare:'preparing',ready:'ready',collect:'collected'}[action]
  }
  o.revision=randomUUID()
  o.updated=now
  return s
}
export function seed(){
  const s={serial:3501,orders:[]}
  for(const [nickname,custom,stage] of [['Rin',{mount:'l',shop:'taichung'},2],['Ao',{finish:'silver',kit:'hood'},1],['Miki',{mount:'z'},0]]){
    apply(s,'place',{requestId:'sample-order-'+s.serial,nickname,options:{...standard,...custom}},{role:'guest',id:'sample-'+s.serial})
    const o=s.orders[0]
    o.sample=true
    for(let i=0;i<stage;i++)apply(s,next[o.status],{id:o.id,revision:o.revision})
  }
  return s
}
