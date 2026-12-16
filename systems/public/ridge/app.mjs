import {lang} from '../client.mjs'
import {trips} from './trips.mjs'
import {explore} from './map.mjs'
import {reservations} from './booking.mjs'

const $=s=>document.querySelector(s)
const en=lang==='en',t=(zh,eng)=>en?eng:zh
const n=x=>x.toLocaleString('en-US'),money=x=>'NT$'+n(x)
const label=(selector,value)=>$(selector).setAttribute('aria-label',value)
if(en){
  for(const el of document.querySelectorAll('[data-en]'))el.textContent=el.dataset.en
  document.title='RIDGE | Mountain map and guided trekking trips'
  const description='Explore three fictional mountain camps, compare elevation profiles and try booking a guided trek with equipment rental.'
  $('meta[name=description]').content=description
  $('meta[property="og:title"]').content=document.title
  $('meta[property="og:description"]').content=description
  $('meta[property="og:locale"]').content='en_US'
  $('meta[property="og:image:alt"]').content=$('#still img').alt='Orange trail on a sunlit ridge above a sea of clouds'
  const href=$('link[hreflang=en]').href
  $('link[rel=canonical]').href=href
  $('meta[property="og:url"]').content=href
  $('meta[property="og:image"]').content=href+'cover.webp'
  const link=$('[data-language]')
  link.textContent='繁中';link.lang='zh-Hant';link.href='./'
  $('[data-portfolio]').href='/?lang=en'
}
label('#prev',t('上一條行程','Previous trip'))
label('#next',t('下一條行程','Next trip'))
label('#close',t('關閉','Close'))
label('#scrub',t('沿路線查詢海拔','Inspect elevation along the route'))
label('#less',t('減少人數','One fewer hiker'))
label('#more',t('增加人數','One more hiker'))
const name=x=>t(...x.name)
const profile=$('#scrub')
let index=1
const current=()=>trips[index]
$('#camps').innerHTML=trips.map((x,i)=>`<button type="button" class="pin" data-trip="${x.id}" aria-label="${t(x.camp[0]+'營地',x.camp[1]+' Camp')} · ${name(x)} · ${n(x.elevation)} m">
  <i></i><strong><svg><use href="#tent"/></svg>${t(...x.camp)}<small>${n(x.elevation)} m</small></strong></button>`).join('')
$('#routes').innerHTML=trips.map(x=>`<button type="button" data-trip="${x.id}">
  <img src="./${x.id==='cloud'?'cover':x.id}.webp" loading="lazy" alt=""><em>${t('已選擇','Selected')}</em>
  <b>${name(x)}</b><small>${t(...x.grade)} · ${x.distance} km · ${money(x.price)}</small></button>`).join('')
function sample(){
  const rows=current().points
  const frac=profile.valueAsNumber/1000
  const end=rows.at(-1)[0],km=frac*end
  const j=Math.max(1,rows.findIndex(([x])=>x>=km))
  const [x1,y1]=rows[j-1],[x2,y2]=rows[j]
  const y=y1+(km-x1)/(x2-x1)*(y2-y1)
  const value=(km/100).toFixed(1)+' km   ·   '+n(Math.round(y))+' m'
  $('#reading').value=value
  profile.setAttribute('aria-valuetext',value)
  $('#needle').style.left=frac*100+'%'
  $('#needle').style.height=ordinate(y)/1.8+'%'
}
const ordinate=y=>18+144*(y-1340)/(current().elevation-1340)
profile.oninput=sample
// A tall hit area follows the profile, while the range remains keyboard-accessible.
profile.onpointermove=e=>{
  if(!e.buttons)return
  const box=profile.getBoundingClientRect()
  profile.value=String(1000*(e.clientX-box.left)/box.width)
  sample()
}
function select(id){
  index=trips.findIndex(x=>x.id===id)
  const trip=current()
  document.querySelectorAll('[data-trip]').forEach(btn=>{
    const selected=btn.dataset.trip===id
    btn.setAttribute('aria-pressed',String(selected))
    const mark=btn.querySelector('em')
    if(mark)mark.hidden=!selected
  })
  $('.ruler').dataset.index=index
  $('#current').textContent='0'+(index+1)
  $('h1').textContent=$('#title').textContent=$('#bookTitle').textContent=name(trip)
  $('#leadGrade').textContent=t(...trip.grade)
  $('#leadDays').textContent=t(...trip.duration)
  $('#leadHeight').textContent=n(trip.elevation)+' m'
  $('#leadLength').textContent=$('#kilometres').textContent=trip.distance+' km'
  $('#leadPrice').textContent=money(trip.price)
  $('#level').textContent=t(...trip.grade)+'   /   '+t(...trip.duration)+'   /   '+t('每團最多 '+trip.capacity+' 人','Up to '+trip.capacity+' hikers')
  $('#story').textContent=t(...trip.story)
  $('#facts').innerHTML=[[t('適合','Best for'),t(...trip.audience)],[t('包含','Includes'),t(...trip.includes)],
    [t('集合','Meet'),trip.start+t('　溪口站・山線櫃檯',' · RIDGE desk, Creek Station')]].map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')
  $('#gain').textContent=t('累計爬升 ','Ascent ')+'+'+n(trip.ascent)+' m'
  const path=trip.points.map(([x,y],i)=>(i?'L':'M')+(600*x/trip.points.at(-1)[0]).toFixed(2)+' '+(180-ordinate(y)).toFixed(2)).join(' ')
  $('#elevation').setAttribute('d',path)
  $('#area').setAttribute('d',path+' L600 180H0Z')
  profile.value='1000';sample()
  $('#itinerary').textContent=[t(...trip.duration),trip.distance+' km',t(...trip.includes)].join(' · ')
}
document.documentElement.classList.add('boot')
select('cloud')
explore(t)
const book=reservations({t,en,money,current,select})
function pick(id){
  if(id!==current().id){select(id);book.changed()}
}
for(const b of document.querySelectorAll('[data-trip]'))b.onclick=()=>pick(b.dataset.trip)
$('#prev').onclick=()=>pick(trips[(index+2)%3].id)
$('#next').onclick=()=>pick(trips[(index+1)%3].id)
