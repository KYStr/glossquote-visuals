import {randomUUID} from 'node:crypto'
import {slots,topics,estimate,availability,fields,appointments,plain,validCase} from '../public/turbine/plan.mjs'

const demo={id:'demo',role:'demo'}
const team=a=>['owner','demo','staff'].includes(a.role)
const client=a=>['guest','owner','demo'].includes(a.role)
const valid=a=>typeof a?.id==='string'&&!!a.id.trim()&&(team(a)||client(a))
const stale='這筆資料已經更新，請重新開啟。 | This record changed. Reopen it to continue.'
const invalid='請檢查必填內容及格式。 | Check the required fields and their format.'
function check(expression,message=invalid){if(!expression)throw Error(message)}
const select=(p,keys)=>Object.fromEntries(keys.map(k=>[k,p[k]]))
const publicVersion=c=>({id:c.id,...c.live})
function exact(p,keys){
  check(Object.keys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)))
}
function fresh(records,actor,key,limit){
  check(typeof key==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(key))
  check(!records.some(r=>r.requestId===key&&r.creator===actor.id),
    '這筆資料已送出，請檢視紀錄。 | Already submitted. Check your records.')
  check(records.length<limit,'試用資料已滿，請聯絡負責人。 | Demo full. Contact the owner.')
  return {id:randomUUID(),revision:randomUUID(),requestId:key,creator:actor.id}
}
function example(coast,topic,photo,wind,count,titleZh,titleEn,bodyZh,bodyEn){
  const draft={coast,topic,photo,wind,count,titleZh,titleEn,bodyZh,bodyEn}
  return {id:randomUUID(),revision:randomUUID(),draft,live:{...draft},pending:false}
}
export function seed(){
  const cases=[
    example('north','site','cover',8,12,'岬北淺灘','North Cape Shoal',
      '開發團隊在兩處淺灘間選址。先疊合航道、漁場與水深，再把十二座機組往岬角外移，保留漁船回港的通道。下一步是比對兩季的測風紀錄。',
      'A developer was comparing two shoals. We mapped shipping, fishing grounds and depth, then shifted twelve turbines beyond the cape to keep the harbour approach open. The next check compares two seasons of wind readings.'),
    example('west','layout','sound',11,24,'白潮外海','Whitewater Reach',
      '季風沿著海峽吹過，前排機組會減慢後排的來風。團隊將二十四座風機錯開成三排，保留維修船迴轉空間，再交由尾流模型比較間距。',
      'Along the strait, the front row slows the wind reaching the next. We staggered twenty-four turbines across three rows, leaving room for service vessels to turn. A wake study will compare spacing options.'),
    example('south','grid','strait',9,10,'南堤港灣','South Quay',
      '工業區需要一條可分期擴充的輸電路徑。團隊從岸上變電站往海面反推，比對兩處海纜上岸點，選出能讓十座機組分兩期接入的走廊。',
      'An industrial park needed a route it could expand in stages. Starting at the onshore substation, we compared two cable landfalls and identified a corridor for connecting ten turbines in two phases.')
  ]
  const requests=[{id:randomUUID(),revision:randomUUID(),creator:'sample',sample:true,company:'岬灣 · Cape Bay',
    wind:9,count:10,...estimate(9,10),slot:'wed',topic:'grid',note:'',status:'new',reply:''}]
  return {cases,requests,remaining:availability(requests)}
}
export function project(state,actor=demo){
  if(!valid(actor))return {cases:[],requests:[],remaining:{}}
  if(['demo','owner'].includes(actor.role))return state
  const staff=actor.role==='staff'
  const cases=staff?state.cases.map(({requestId,creator,...rest})=>rest):state.cases.filter(c=>c.live).map(publicVersion)
  const requests=state.requests.filter(r=>staff||r.creator===actor.id).map(({creator,requestId,...rest})=>rest)
  return {cases,requests,remaining:availability(state.requests)}
}
export function authorize(state,action,p,actor=demo){
  if(!valid(actor)||!p||typeof p!=='object'||Array.isArray(p))return false
  if(['createCase','saveCase','publishCase','withdrawCase','schedule','complete'].includes(action))return team(actor)
  if(!client(actor))return false
  return action==='request'||(['revise','cancel'].includes(action)&&state.requests.some(r=>r.id===p.id&&r.creator===actor.id))
}
function editCase(state,action,p,actor){
  const create=action==='createCase'
  const write=create||action==='saveCase'
  exact(p,[...(create?['requestId']:['id','revision']),...(write?fields:[])])
  const entry=create?fresh(state.cases,actor,p.requestId,60):state.cases.find(c=>c.id===p.id)
  check(entry&&(create||entry.revision===p.revision),stale)
  if(write){
    check(validCase(p),'請填寫中英標題及內文，僅接受純文字。 | Use plain text for both titles and descriptions.')
    estimate(p.wind,p.count)
    entry.draft=select(p,fields)
    entry.pending=true
    if(create){entry.live=null;state.cases.unshift(entry)}
  }else if(action==='publishCase'){
    check(!entry.live||entry.pending,stale)
    entry.live={...entry.draft}
    entry.pending=false
  }else{
    check(entry.live,stale)
    entry.live=null
  }
  entry.revision=randomUUID()
}
export function apply(state,action,p,actor=demo){
  check(authorize(state,action,p,actor),'這個帳號無法執行此操作。 | Action not available for this account.')
  if(action.endsWith('Case')){editCase(state,action,p,actor);return state}
  const create=action==='request',write=create||action==='revise'
  const respond=action==='schedule'||action==='complete'
  exact(p,[...(create?['requestId']:['id','revision']),...(write?appointments:respond?['reply']:[])])
  const r=create?fresh(state.requests,actor,p.requestId,300):state.requests.find(record=>record.id===p.id)
  check(r&&(create||r.revision===p.revision),stale)
  if(write){
    check(create||r.status==='new',stale)
    check(plain(p.company,48)&&plain(p.note,240,0)&&typeof p.topic==='string'&&Object.hasOwn(topics,p.topic)&&
      typeof p.slot==='string'&&Object.hasOwn(slots,p.slot))
    check(availability(state.requests.filter(other=>other!==r))[p.slot]>0,
      '時段已滿，請選擇其他時間。 | This slot is full. Choose another time.')
    const result=estimate(p.wind,p.count)
    Object.assign(r,select(p,appointments),result,{status:'new',reply:''})
    if(create)state.requests.unshift(r)
  }else if(respond){
    check(r.status===(action==='schedule'?'new':'scheduled'),stale)
    check(plain(p.reply,240),'請填寫純文字的跟進紀錄。 | Add a plain text follow-up.')
    if(action==='complete')r.outcome=p.reply
    else r.reply=p.reply
    r.status=action==='schedule'?'scheduled':'done'
  }else{
    check(['new','scheduled'].includes(r.status),stale)
    r.status='cancelled'
  }
  r.revision=randomUUID()
  state.remaining=availability(state.requests)
  return state
}
