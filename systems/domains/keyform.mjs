import {catalog,fields,total,validName,defaults,nextStep} from '../public/keyform/catalog.mjs';

const demo={role:'demo',id:'demo'};
const deny='無權處理這張訂單。 | You cannot perform this action.';
const invalid='請檢查配置和訂單欄位。 | Check your configuration and order details.';
const stale='訂單已更新，請核對狀態及規格。 | This order changed. Check the status and configuration.';
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short',hourCycle:'h23'});
const now=()=>clock.format(new Date());
function check(ok,message=invalid){if(!ok)throw new Error(message);}
function exact(value,keys){
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
}
function spec(payload){
  check(validName(payload.nickname),'假名請用 1 至 20 字，限文字開頭，可加數字、空格、短線或底線。 | Start with a letter. Use 1–20 letters, digits, spaces, hyphens or underscores.');
  check(exact(payload.options,fields));
  for(const field of fields){
    const id=payload.options[field];
    check(typeof id==='string'&&Object.hasOwn(catalog[field].options,id));
  }
  return {options:{...payload.options},nickname:payload.nickname.trim(),total:total(payload.options)};
}
const validActor=a=>typeof a?.id==='string'&&a.id.length>0;
const manager=a=>a.role==='owner'||a.role==='demo';
export function authorize(state,action,payload,actor=demo){
  if(!validActor(actor))return false;
  if(['accept','assemble','deliver'].includes(action))return manager(actor)||actor.role==='staff';
  if(!manager(actor)&&actor.role!=='guest')return false;
  if(action==='place')return true;
  return (action==='revise'||action==='cancel')&&state.orders.some(o=>o.id===payload?.id&&o.buyer===actor.id);
}

export function project(state,actor=demo){
  check(validActor(actor),deny);
  if(manager(actor))return state;
  const staff=actor.role==='staff';
  check(staff||actor.role==='guest',deny);
  const orders=state.orders.filter(o=>staff||o.buyer===actor.id).map(o=>{
    const {id,revision,status,nickname,created,updated}=o;
    const result={id,revision,status,nickname,created,updated,options:{...o.options}};
    if(!staff)result.total=o.total;
    return result;
  });
  return {orders};
}

export function apply(state,action,payload,actor=demo){
  check(authorize(state,action,payload,actor),deny);
  if(action==='place'){
    check(exact(payload,['options','nickname','requestId']));
    const {requestId}=payload;
    check(typeof requestId==='string'&&/^[a-zA-Z0-9_-]{12,64}$/.test(requestId));
    check(!state.orders.some(o=>o.buyer===actor.id&&o.requestId===requestId),
      '已收到這張規格單，請查看我的訂單。 | This build was already submitted. See My orders.');
    const build=spec(payload);
    const timestamp=now();
    state.orders.unshift({id:'KF-'+state.next++,buyer:actor.id,requestId,...build,status:'placed',
      revision:1,created:timestamp,updated:timestamp});
    return state;
  }
  check(exact(payload,action==='revise'?['id','revision','options','nickname']:['id','revision']));
  const order=state.orders.find(o=>o.id===payload.id);
  check(order&&order.revision===payload.revision,stale);
  if(action==='revise'||action==='cancel'){
    check(order.status==='placed','工作室接單前才能修改或取消。 | You can edit or cancel before acceptance only.');
    if(action==='cancel')order.status='cancelled';
    else {
      const build=spec(payload);
      check(order.nickname!==build.nickname||fields.some(k=>build.options[k]!==order.options[k]),
        '假名與規格都沒有變更。 | No changes to the nickname or configuration.');
      Object.assign(order,build);
    }
  } else {
    check(nextStep[order.status]===action,stale);
    order.status={accept:'accepted',assemble:'built',deliver:'delivered'}[action];
  }
  order.revision++;
  order.updated=now();
  return state;
}

export function seed(){
  const state={next:6501,orders:[]};
  for(const [nickname,options,steps] of [
    ['Nori',{caps:'carbon',stem:'silent'},3],
    ['Miso',{shell:'silver',kit:'desk'},1],
    ['Kumo',{stem:'tactile',kit:'travel'},0]
  ]){
    apply(state,'place',{nickname,options:{...defaults,...options},requestId:'example-build-'+state.next},
      {id:'sample-'+state.next,role:'guest'});
    const order=state.orders[0];
    for(let i=0;i<steps;i++)apply(state,nextStep[order.status],{id:order.id,revision:order.revision});
  }
  return state;
}
