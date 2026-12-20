import {lang,connect} from '../client.mjs'
import {estimate,slots,topics,coasts,photos,statuses,plain,validCase,bounds,capacity} from './plan.mjs'
import {chart,formula,download} from './sheet.mjs'
import {animate} from './offshore.mjs'

const $=query=>document.querySelector(query)
const en=lang==='en',t=(zh,english)=>en?english:zh
const text=(map,key)=>t(...map[key])
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const ref=({id,revision})=>({id,revision})
const panel=$('#panel'),body=$('#body'),error=$('#error')
const speed=$('#wind'),turbines=$('#count'),scope=$('#topic'),coast=$('#coast')
const read=()=>({wind:speed.valueAsNumber,count:turbines.valueAsNumber})
const labels={
  save:t('儲存修改','Save changes'),edit:t('修改','Edit'),cancel:t('取消預約','Cancel request'),
  publish:t('發布','Publish'),withdraw:t('下架','Unpublish'),draft:t('儲存草稿','Save draft'),
  submit:t('送出預約','Submit request'),schedule:t('安排洽談','Schedule'),complete:t('完成洽談','Complete'),
  preview:t('預覽','Preview'),download:t('下載一頁估算','Download estimate'),
  demo:t('僅供示範，請使用虛構資料。時段為示意，不實際聯繫或收費。','Demo only. Use fictional details. Slots are illustrative. No external contact or payment.'),
  invalid:t('請填寫純文字，請勿輸入角括號、換行或特殊控制字元。','Use plain text without angle brackets, line breaks or control characters.')
}
let actor,state,busy=false,guest=false,staff=false

if(en){
  document.querySelectorAll('[data-en]').forEach(e=>e.textContent=e.dataset.en)
  document.querySelectorAll('[data-label]').forEach(e=>e.setAttribute('aria-label',e.dataset.label))
  const url=$('link[hreflang=en]').href
  document.title='TURBINE | Offshore wind planning'
  const desc='Compare offshore sites, estimate annual energy and book a planning consultation with TURBINE.'
  $('meta[name=description]').content=desc
  $('link[rel=canonical]').href=url
  for(const [key,value] of Object.entries({title:document.title,description:desc,locale:'en_US',url,image:url+'cover.webp','image:alt':'White offshore turbines and a yellow crew boat on teal water'})){
    $('meta[property="og:'+key+'"]').content=value
  }
  const other=$('[data-language]')
  other.href='./';other.lang='zh-Hant';other.hreflang='zh-Hant';other.textContent='繁中'
  $('[data-portfolio]').href='/?lang=en'
}
document.documentElement.classList.add('boot')
function el(tag,content,cls){
  const e=document.createElement(tag)
  if(cls)e.className=cls
  if(content!=null)e.append(content)
  return e
}
function group(cls,...nodes){
  const box=el('div',null,cls)
  box.append(...nodes)
  return box
}
function button(label,handler,cls='line'){
  const control=el('button',label,cls)
  control.type='button'
  control.onclick=handler
  return control
}
function submit(label){
  const b=el('button',label,'primary')
  b.type='submit'
  return b
}
function populate(select,options,value,any=false){
  if(any)select.add(new Option(t('全部','All'),''))
  for(const id of Object.keys(options))select.add(new Option(text(options,id),id))
  select.value=value
}
function field(parent,type,label,name,value,options={}){
  const e=el(type==='select'?'select':'input')
  e.name=name
  e.required=name!=='note'
  if(type==='select')populate(e,options,value)
  else{
    e.type=type;e.value=value??''
    if(type==='number')[e.min,e.max,e.step]=bounds[name]
    else e.maxLength=options.max
  }
  const title=el('label',label)
  title.append(e);parent.append(title)
  return e
}
const menu=$('#menu'),wide=matchMedia('(min-width:921px)')
function navOrder(){
  const header=$('header'),nav=$('#nav')
  if(wide.matches)header.insertBefore(nav,$('.tools'))
  else header.append(nav)
  collapse()
}
wide.addEventListener('change',navOrder)
navOrder()
function collapse(){menu.setAttribute('aria-expanded','false')}
menu.onclick=()=>menu.setAttribute('aria-expanded',String(menu.getAttribute('aria-expanded')!=='true'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))collapse()})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&menu.getAttribute('aria-expanded')==='true'){collapse();menu.focus()}
})
function show(title,...children){
  const heading=el('h2',title)
  heading.id='panel-title'
  body.replaceChildren(heading,...children)
  error.textContent=''
  if(!panel.open)panel.showModal()
  $('.close').focus({preventScroll:true})
  panel.scrollTop=0
}
$('.close').onclick=()=>{if(!busy)panel.close()}
panel.oncancel=e=>{if(busy)e.preventDefault()}
function alertMessage(message){
  error.textContent=message
  error.scrollIntoView({block:'nearest'})
}
function focusSection(target){
  const section=$(target)
  section.tabIndex=-1
  section.focus({preventScroll:true})
  section.scrollIntoView({block:'start'})
}
async function command(action,payload,notice,success){
  if(busy)return
  busy=true;error.textContent=''
  panel.setAttribute('aria-busy','true');body.inert=true
  try{
    await api.send(action,payload)
    panel.close()
    $(notice).textContent=success
    focusSection(notice==='#notice'?'#requests':notice==='#desk-notice'?'#desk':'#editor-notice')
    if(notice==='#editor-notice')$(notice).scrollIntoView({block:'center'})
  }catch(err){alertMessage(err.message)}
  finally{busy=false;body.inert=false;panel.removeAttribute('aria-busy')}
}
function redraw(){
  const p=read()
  const {gwh}=estimate(p.wind,p.count)
  for(const slider of [speed,turbines]){
    $('#'+slider.id+'-value').value=slider.value
    const percent=100*(slider.value-slider.min)/(slider.max-slider.min)
    slider.style.setProperty('--progress',percent+'%')
  }
  $('#yield').value=gwh.toFixed(1)
  const {curve,stem,cx,cy}=chart(p)
  $('#curve').setAttribute('d',curve);$('#stem').setAttribute('d',stem)
  $('#point').setAttribute('cx',cx);$('#point').setAttribute('cy',cy)
}
const summary=({wind,count})=>{
  const {mw,gwh}=estimate(wind,count)
  return wind+' m/s  ·  '+count+' × 12 MW  ·  '+mw+' MW  ·  '+gwh.toFixed(1)+t(' GWh／年',' GWh/year')
}
const saveSheet=p=>button(labels.download,()=>download(p,en))
speed.oninput=turbines.oninput=redraw
redraw()
animate(t,read)
$('[data-export]').onclick=()=>download(read(),en)
$('[data-formula]').onclick=()=>{
  const p=read()
  show(t('估算方式','How we estimate'),el('p',summary(p),'summary'),
    el('p',t('折線表示目前座數在 4 至 14 m/s 的年發電量，亮點標示所選風速。','The line shows annual output at 4 to 14 m/s for this turbine count. The dot marks your wind speed.')),
    el('p',t('假設容量因數 ','Assumed capacity factor ')+estimate(p.wind,p.count).percent+'%'),
    ...formula(t).map(line=>el('p',line)),group('actions',saveSheet(p)))
}

function numbers(form,initial){
  const pair=group('pair');form.append(pair)
  const wind=field(pair,'number',t('風速','Wind')+' (m/s)','wind',initial.wind)
  const count=field(pair,'number',t('風機座數','Turbines'),'count',initial.count)
  const out=el('p',null,'summary');out.setAttribute('role','status');form.append(out)
  const values=()=>({wind:wind.valueAsNumber,count:count.valueAsNumber})
  function update(){
    if(wind.validity.valid&&count.validity.valid){
      const {gwh,mw}=estimate(wind.valueAsNumber,count.valueAsNumber)
      out.textContent=mw+' MW  ·  '+gwh.toFixed(1)+t(' GWh／年',' GWh/year')
    }else out.textContent=t('風速 4–14 m/s，每次 0.5。座數 1–40。','Use 4–14 m/s in steps of 0.5 and 1–40 turbines.')
  }
  wind.oninput=count.oninput=update
  update()
  return values
}
function consult(plan=read(),topic='site',previous=null){
  if(!state){show(t('連線中','Connecting'),el('p',t('請稍後再試。','Try again shortly.')));return}
  if(staff){focusSection('#desk');return}
  const form=el('form'),edit=!!previous
  const identity=edit?ref(previous):{requestId:token()}
  const company=field(form,'text',t('企業代稱（請使用假名）','Fictional company alias'),'company',previous?.company,{max:48})
  const purpose=field(form,'select',t('洽談方向','Planning scope'),'topic',topic,topics)
  const timing=field(form,'select',t('示意時段（台北時間）','Demo slot (UTC+8)'),'slot',previous?.slot||'tue',slots)
  for(const option of timing.options){
    const left=state.remaining[option.value]+Number(previous?.slot===option.value)
    option.disabled=left<=0
    option.textContent+='  ·  '+(left?t('剩 '+left+' / '+capacity,left+' of '+capacity+' left'):t('已滿','Full'))
  }
  if(timing.selectedOptions[0]?.disabled)timing.value=Array.from(timing.options).find(o=>!o.disabled)?.value||''
  const values=numbers(form,plan)
  const note=field(form,'text',t('希望討論的問題（選填）','Question for the team (optional)'),'note',previous?.note,{max:240})
  form.append(el('p',labels.demo,'fine'))
  const send=submit(edit?labels.save:labels.submit)
  if(!timing.value){
    form.append(el('p',t('時段皆已滿，請稍後再試。','All slots are full. Try again later.')))
    send.disabled=true
  }
  form.append(group('actions',send,button(labels.download,()=>{
    if(form.elements.wind.reportValidity()&&form.elements.count.reportValidity())download(values(),en)
  })))
  form.onsubmit=e=>{
    e.preventDefault()
    const p={...identity,...values(),company:company.value.trim(),slot:timing.value,topic:purpose.value,note:note.value.trim()}
    if(!plain(p.company,48)||!plain(p.note,240,0))return alertMessage(labels.invalid)
    command(edit?'revise':'request',p,'#notice',edit?t('已更新預約。','Request updated.'):t('已收到示範預約。可在此查看處理進度。','Demo request received. Follow its progress here.'))
  }
  show(edit?t('修改預約','Edit request'):t('預約規劃洽談','Book a consultation'),
    el('p',t('免費初談 30 分鐘，以下為本次試算的風場規模。','Free 30-minute session with your current estimate.')),form)
}
$('#consult').onclick=e=>{e.preventDefault();consult()}
$('#new').onclick=()=>consult()
document.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>consult(read(),b.dataset.topic))

function cancel(r){
  show(t('取消這次預約？','Cancel this request?'),el('p',r.company+' · '+text(slots,r.slot)+' UTC+8'),el('p',summary(r),'summary'),
    el('p',t('取消後將釋出名額，紀錄會保留。','This frees the slot and keeps the record.')),
    group('actions',button(t('保留預約','Keep request'),()=>panel.close()),
    button(t('確認取消','Confirm cancellation'),()=>command('cancel',ref(r),'#notice',t('已取消預約。','Request cancelled.')),'solid')))
}
function follow(r){
  const next=r.status==='new'?'schedule':'complete'
  const form=el('form')
  const note=field(form,'text',t('給客戶的跟進紀錄','Follow-up visible to the client'),'reply','',{max:240})
  form.append(group('actions',submit(labels[next])))
  form.onsubmit=e=>{
    e.preventDefault()
    if(!plain(note.value.trim(),240))return alertMessage(labels.invalid)
    command(next,{...ref(r),reply:note.value.trim()},'#desk-notice',t('已更新跟進紀錄。','Client follow-up saved.'))
  }
  show(labels[next],el('p',r.company+' · '+text(topics,r.topic)+' · '+text(slots,r.slot)+' UTC+8'),
    el('p',summary(r),'summary'),form)
}
function record(r,internal){
  const actions=group('actions',saveSheet(r))
  const details=group('',el('div',text(statuses,r.status)+'  /  '+r.id.slice(0,8).toUpperCase(),'meta'),
    el('h3',r.company+' · '+text(topics,r.topic)),el('p',text(slots,r.slot)+' UTC+8  ·  '+summary(r)))
  if(r.note)details.append(el('p',t('需求　','Question · ')+r.note))
  if(r.reply)details.append(el('p',t('安排　','Schedule · ')+r.reply))
  if(r.outcome)details.append(el('p',t('結果　','Outcome · ')+r.outcome))
  const pending=r.status==='new',open=pending||r.status==='scheduled'
  if(internal&&open)actions.append(button(pending?labels.schedule:labels.complete,()=>follow(r),'primary'))
  if(!internal&&pending)actions.append(button(labels.edit,()=>consult(r,r.topic,r)))
  if(!internal&&open)actions.append(button(labels.cancel,()=>cancel(r)))
  const row=el('article',null,'row')
  row.append(details,actions)
  return row
}
function records(){
  const mine=state.requests.filter(r=>guest||r.creator===actor.id)
  $('#records').replaceChildren(...mine.map(r=>record(r,false)))
  if(!mine.length)$('#records').append(el('p',t('還沒有預約。可帶入上方估算或從案例開始。','No requests yet. Start from the estimator or a project.')))
  if(!guest){
    $('#queue').replaceChildren(...state.requests.map(r=>record(r,true)))
    if(!state.requests.length)$('#queue').append(el('p',t('暫無需求。','No client requests.')))
  }
}

const name=(c,english=en)=>english?c.titleEn:c.titleZh
const description=(c,english=en)=>english?c.bodyEn:c.bodyZh
const area=(c,english=en)=>[coasts[c.coast],topics[c.topic]].map(a=>a[Number(english)]).join('  /  ')
function photo(c){
  const img=el('img',null,'feature')
  img.alt='';img.src='./'+c.photo+'.webp';img.loading='lazy'
  return img
}
function project(c){
  const actions=group('actions',button(t('帶入試算','Use estimate'),()=>{
    panel.close()
    speed.value=c.wind;turbines.value=c.count;redraw();focusSection('#stage');speed.focus({preventScroll:true})
  }),saveSheet(c))
  if(!staff)actions.prepend(button(t('洽談此規模','Discuss this size'),()=>consult(c,c.topic),'primary'))
  show(name(c),el('div',area(c),'meta'),photo(c),el('p',description(c)),
    el('p',summary(c),'summary'),el('p',t('案例與發電量均為虛構示意。','Fictional project and energy figures.'),'fine'),actions)
}
function renderCases(){
  if(!state)return
  const entries=guest?state.cases:state.cases.map(c=>c.live).filter(Boolean)
  const visible=entries.filter(c=>(!scope.value||c.topic===scope.value)&&(!coast.value||c.coast===coast.value))
  const target=$('#public')
  target.replaceChildren(...visible.map(c=>{
    const item=button('',()=>project(c),'case')
    item.append(photo(c),el('div',area(c),'meta'),el('h3',name(c)),
      group('',el('span',c.count+' × 12 MW'),el('span','↗')))
    return item
  }))
  $('#clear').hidden=!scope.value&&!coast.value
  if(!visible.length)target.append(el('p',entries.length?t('沒有符合條件的風場。','No matching projects.'):t('目前沒有公開案例。','No published projects.')))
}
populate(coast,coasts,'',true);populate(scope,topics,'',true)
coast.onchange=scope.onchange=renderCases
$('#clear').onclick=()=>{coast.value=scope.value='';renderCases();coast.focus()}

function preview(c,english){
  const box=group('preview',photo(c),el('div',area(c,english),'meta'),el('h3',name(c,english)),el('p',description(c,english)),
    el('p',summary(c).replace(/GWh.*/u,english?'GWh/year':'GWh／年'),'summary'))
  box.lang=english?'en':'zh-Hant'
  return box
}
function editCase(entry){
  const form=el('form'),draft=entry?.draft||{...read(),coast:'north',topic:'site',photo:'cover'}
  const identity=entry?ref(entry):{requestId:token()}
  const pair=group('pair');form.append(pair)
  field(pair,'select',t('海域','Coast'),'coast',draft.coast,coasts)
  field(pair,'select',t('規劃方向','Scope'),'topic',draft.topic,topics)
  field(form,'select',t('示意圖','Illustration'),'photo',draft.photo,photos)
  const values=numbers(form,draft)
  for(const [key,title,len] of [['titleZh',t('中文標題','Chinese title'),30],['bodyZh',t('中文內文','Chinese description'),220],
    ['titleEn',t('英文標題','English title'),60],['bodyEn',t('英文內文','English description'),500]]){
    if(key.startsWith('title'))field(form,'text',title,key,draft[key],{max:len})
    else{
      const label=el('label',title)
      const input=el('textarea')
      Object.assign(input,{name:key,required:true,rows:4,maxLength:len,value:draft[key]||''})
      label.append(input);form.append(label)
    }
    form.elements[key].lang=key.endsWith('Zh')?'zh-Hant':'en'
  }
  function data(){
    error.textContent=''
    const raw=Object.fromEntries(Array.from(new FormData(form),([key,value])=>[key,value.trim()]))
    const c={...raw,...values()}
    if(!validCase(c)){alertMessage(labels.invalid);return}
    return c
  }
  const result=group('')
  form.addEventListener('input',()=>result.replaceChildren())
  const inspect=button(t('預覽兩種語言','Preview both languages'),()=>{
    if(!form.reportValidity())return
    const c=data()
    if(!c)return
    result.replaceChildren(preview(c,false),preview(c,true))
    result.scrollIntoView({block:'start'})
  })
  form.append(el('p',t('四個欄位均須填寫，使用單段純文字。儲存後仍需發布，才會取代前台內容。','All four text fields are required. Use one plain paragraph per field. Publish after saving to update the public site.'),'fine'),
    group('actions',inspect,submit(labels.draft)),result)
  form.onsubmit=e=>{
    e.preventDefault()
    const c=data()
    if(c)command(entry?'saveCase':'createCase',{...identity,...c},'#editor-notice',t('已儲存草稿，尚未發布。','Draft saved. Public content unchanged.'))
  }
  show(entry?t('編輯案例','Edit project'):t('新增案例','New project'),form)
}
function publicity(entry,withdraw){
  const action=withdraw?'withdrawCase':'publishCase'
  const title=withdraw?t('下架案例？','Unpublish project?'):t('發布這份草稿？','Publish draft?')
  const c=withdraw?entry.live:entry.draft
  const confirm=button(withdraw?labels.withdraw:labels.publish,()=>command(action,ref(entry),'#editor-notice',
    withdraw?t('案例已下架。','Project unpublished.'):t('案例已發布，可在前台查看。','Project published.')),'primary')
  show(title,el('p',withdraw?t('前台將隱藏這個案例，草稿仍保留。','The public entry will be hidden. The draft stays available.'):
    t('發布後兩種語言會同時更新。','Both languages will go live together.')),preview(c,false),preview(c,true),group('actions',confirm))
}
function edition(entry){
  const draft=entry.draft
  const status=entry.live?(entry.pending?t('公開中，有新草稿','Live with pending edits'):t('已公開','Published')):t('未公開','Private')
  const info=group('',el('div',status,'meta'),el('h3',name(draft)),el('p',name(draft,!en)))
  const actions=group('actions',button(labels.edit,()=>editCase(entry)),
    button(labels.preview,()=>show(t('草稿預覽','Draft preview'),preview(draft,false),preview(draft,true))))
  if(entry.live)actions.append(button(labels.withdraw,()=>publicity(entry,true)))
  if(!entry.live||entry.pending)actions.append(button(labels.publish,()=>publicity(entry,false),'primary'))
  const row=el('article',null,'row');row.append(info,actions)
  return row
}
$('#create').onclick=()=>editCase()
function render(data,user){
  actor=user;state=data
  guest=user.role==='guest';staff=user.role==='staff'
  $('#desk').hidden=$('#team-link').hidden=guest
  $('#requests').hidden=$('#my-link').hidden=staff
  if(staff){
    $('#consult span').textContent=t('查看需求','Review requests')
    $('#consult').href='#desk'
    document.querySelectorAll('[data-topic]').forEach(b=>b.hidden=true)
  }
  renderCases();records()
  if(!guest)$('#editions').replaceChildren(...data.cases.map(edition))
}
const api=connect('turbine',render)
api.ready.catch(err=>{
  if(!state)for(const id of ['#public','#records'])$(id).textContent=err.message
})
