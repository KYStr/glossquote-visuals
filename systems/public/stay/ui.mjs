import { lang } from '../client.mjs';
export const en = lang==='en';
export const t = (zh,english)=>en?english:zh;
export const names={
  double:t('庭景大床房','Garden double'), twin:t('日光雙床房','Sunny twin'),
  suite:t('沐光套房','King suite'), family:t('和洋家庭房','Family room'),
};
export const states={
  all:t('全部','All'), ready:t('可用','Ready'),occupied:t('已入住','Occupied'),booked:t('待入住','Reserved'),
  dirty:t('待清潔','To clean'), cleaning:t('清潔中','Cleaning'), inspect:t('待驗收','Inspect'),locked:t('維修中','Repair'),
  lapsed:t('未入住逾期','No-show'),in:t('已入住','Checked in'),out:t('已退房','Checked out'),cancelled:t('已取消','Cancelled'),
};
export const roles={demo:t('個人試用','Demo'),owner:t('負責人','Owner'),staff:t('同事','Staff')};
export const reasons={
  water:t('水電管線','Plumbing'),power:t('電力照明','Lighting'),ac:t('空調檢修','Air conditioning'),fixture:t('家具設備','Furniture'),
  linen:t('床單或毛巾','Linens'),bath:t('浴室清潔','Bathroom'),supplies:t('備品補充','Amenities'),floor:t('地板清潔','Floor'),
};
export const actions={
  checkOut:t('辦理退房','Check out'),checkIn:t('辦理入住','Check in'),startClean:t('開始清潔','Start cleaning'),
  finishClean:t('送交驗收','Request inspection'),approve:t('驗收通過','Pass inspection'),returnClean:t('退回重清','Return to cleaning'),
  lock:t('維修鎖房','Lock for repair'),unlock:t('解除鎖房','Unlock room'),amend:t('調整訂房','Edit booking'),cancel:t('取消訂房','Cancel booking'),book:t('新增訂房','New booking')
};
export const results={
  checkOut:t('已退房，待清潔','Checked out · To clean'),checkIn:t('已辦理入住','Checked in'),
  startClean:t('已開始清潔','Cleaning started'),finishClean:t('已送交驗收','Ready for inspection'),
  approve:t('驗收通過，重新開房','Inspection passed · Room reopened'),
  returnClean:t('已退回重清','Returned to cleaning'),lock:t('已鎖房維修','Locked for repair'),
  unlock:t('已解鎖，待驗收','Unlocked · Awaiting inspection'),amend:t('已調整訂房','Booking changed'),
  cancel:t('已取消訂房','Booking cancelled'),book:t('已新增訂房','Booking created')
};
export const money = n=>'NT$'+n.toLocaleString('en-US');
export const guests = n=>t(n+' 人',n+(n===1?' guest':' guests'));
export const date = (d,full=false)=>new Intl.DateTimeFormat(en?'en-US':'zh-TW',{
  timeZone:'Asia/Taipei',month:en?'short':'numeric',day:'numeric',...(full?{year:'numeric',weekday:'short'}:{})
}).format(new Date(d));
export const stamp = at=>new Date(at+8*3600000).toISOString().slice(11,16);
export const span = b=>date(b.start)+' – '+date(b.end);
class Markup { constructor(content){this.content=content;} }
const entities={'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'};
const escape=x=>x instanceof Markup ? x.content : Array.isArray(x) ? x.map(escape).join('') : String(x??'').replace(/[&<>"']/g,c=>entities[c]);
export const h=(strings,...values)=>new Markup(strings.reduce((out,v,i)=>out+escape(values[i-1])+v,''));
export const mount=(node,fragment)=>{node.innerHTML=escape(fragment);};

const paths={
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  journal:'M6 3h14v18H6a2 2 0 01-2-2V5a2 2 0 012-2ZM8 3v18m4-12h5m-5 4h3',
  globe:'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z',
  profile:'M16 8a4 4 0 1 1-8 0 4 4 0 018 0ZM4.5 21a7.5 6 0 0 1 15 0',
  people:'M12 8a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0M2 20a6.5 5 0 0113 0m0-15a3.3 3.3 0 010 6.5m2 3q5 .8 5 5',
  back:'M21 12H3m7 7-7-7 7-7',arrow:'M3 12h18m-7-7 7 7-7 7',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',plus:'M12 4v16M4 12h16',
  layers:'m2 8 10-5 10 5-10 5zm0 4 10 5 10-5M2 16l10 5 10-5',
  search:'M17 10a7 7 0 11-14 0 7 7 0 0114 0ZM15 15l6 6',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  clock:'M22 12a10 10 0 11-20 0 10 10 0 0120 0ZM12 6v6l4 2',
  close:'M5 5l14 14M19 5 5 19',check:'m4 12 5 5 11-11',
  clean:'M9 3Q9 10 2 11q7 1 7 8 1-7 7-8-6-1-7-8Zm9 11q0 4-4 4 4 0 4 4 0-4 4-4-4 0-4-4Zm0-12v6m-3-3h6',
  inspect:'M9 5H5v16h14V5h-4M9 3h6v4H9zM8.5 14l2.5 2.5 5-5',
  lock:'M4 10h16v11H4zm3 0V7a5 5 0 0110 0v3m-5 5v2',
  out:'M13 7V4H4v16h9v-3M9 12h13m-4-4 4 4-4 4',
  in:'M11 7V4h9v16h-9v-3m-9-5h13m-4-4 4 4-4 4',
  key:'M13 14a6 6 0 1 0-3-3l-8 8v3h4v-3h3v-2zm4-7h.2',
  bed:'M2 19V5m0 10h20v4m-11-4V8h7q4 0 4 4v3M9 10a2 2 0 11-4 0 2 2 0 014 0Z',
  bell:'M2 18h20M4 16a8 8 0 0116 0M12 8V5m-2 0h4M1 21h22',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.2M3 12h.2M3 18h.2',
};
export const icon=(name,size=19)=>h`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
export const art=type=>h`<span class="plan ${type}" aria-hidden="true"></span>`;
export const badge=state=>h`<span class="badge ${state}"><i></i>${states[state]}</span>`;
export const opt=(v,label,value)=>h`<option value="${v}" ${value===v?'selected':''}>${label}</option>`;
