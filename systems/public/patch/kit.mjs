import {factory,parts,defaults,finishes} from './model.mjs'
export {factory,parts,defaults,finishes}
export const names={lemon:['檸檬黃','Lemon'],mist:['霧銀藍','Mist'],mint:['薄荷綠','Mint']}
export const base=4800
export const modules={
  keys:{name:['琴鍵','Keys'],detail:['13 鍵，適合演奏旋律','13 keys for live melodies'],price:2400,slots:2,ma:250},
  drums:{name:['鼓機','Drums'],detail:['六種打擊音色','Six percussion pads'],price:1800,slots:2,ma:370},
  dial:{name:['旋鈕','Dials'],detail:['四顆旋鈕調整音色','Four tone controls'],price:1200,slots:1,ma:130},
  echo:{name:['回聲','Echo'],detail:['附點延遲，需琴鍵','Dotted delay for Keys'],price:1600,slots:1,ma:410}
}
export const phases={
  new:['待組裝','Queued'],building:['組裝中','Assembling'],done:['已完成','Complete'],cancelled:['已取消','Cancelled']
}
export const pitches=['C3','C♯3','D3','D♯3','E3','F3','F♯3','G3','G♯3','A3','A♯3','B3','C4']
export const percussion=[['閉鈸','Hat'],['框擊','Rim'],['小鼓','Snare'],['拍手','Clap'],['大鼓','Kick'],['中鼓','Tom']]
export const dials=[['亮度','Tone'],['衰減','Decay'],['過載','Drive'],['混音','Mix']]
export const fields=['finish',...parts,'budget','total','song']
export function sample(){
  return {bpm:112,steps:16,knobs:[...defaults],notes:[0,-1,7,10,-1,7,-1,3,5,-1,12,-1,10,7,-1,3],
    hits:['0010001000100011','0000000100000010','0000100000001000','0000100000001000','1000001010010000','0000000000000001']}
}
export function estimate(kit){
  let total=base,slots=0,ma=0
  for(const key of parts)if(kit[key]){
    total+=modules[key].price;slots+=modules[key].slots;ma+=modules[key].ma
  }
  const issues=[]
  if(kit.echo&&!kit.keys)issues.push(['回聲需要琴鍵。請加裝琴鍵或移除回聲。','Echo needs Keys. Add Keys or remove Echo.'])
  if(slots>5)issues.push(['超出 5 槽。請移除一個模組。','Only 5 slots. Remove a module.'])
  if(ma>900)issues.push(['超出 900 mA。請移除鼓機或回聲。','Over 900 mA. Remove Drums or Echo.'])
  if(kit.budget<total)issues.push(['超出預算。請調高預算或減少模組。','Over budget. Raise the limit or remove a module.'])
  return {total,slots,ma,issues}
}
export const starter=()=>({...factory,budget:12000,total:10200,song:sample()})
export function voices(kit,i){
  const {notes,hits}=kit.song
  const ids=notes[i]>=0?[notes[i]]:[]
  if(kit.drums)hits.forEach((row,j)=>{if(row[i]==='1')ids.push(13+j)})
  return ids
}
export function sameFields(obj,keys){
  return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key))
}
export function validate(k){
  const validFinish=typeof k.finish==='string'&&Object.hasOwn(finishes,k.finish)
  if(!validFinish||!parts.every(id=>typeof k[id]==='boolean')||!Number.isInteger(k.budget)||k.budget<5000||k.budget>15000||k.budget%100)
    throw Error('請檢查機身、模組與預算。 | Check the finish, modules and budget.')
  const {total,issues}=estimate(k)
  if(issues.length)throw Error(issues[0].join(' | '))
  if(total!==k.total)throw Error('報價有變，請重新確認。 | Check the latest price.')
  const s=k.song
  const array=(v,n,fn)=>Array.isArray(v)&&v.length===n&&Array.from(v).every(fn)
  if(!sameFields(s,['notes','hits','bpm','steps','knobs'])||
    !Number.isInteger(s.bpm)||s.bpm<70||s.bpm>160||![8,16].includes(s.steps)||
    !array(s.notes,16,v=>Number.isInteger(v)&&v>=-1&&v<=12)||
    !array(s.hits,6,v=>typeof v==='string'&&/^[01]{16}$/.test(v))||
    !array(s.knobs,4,v=>Number.isFinite(v)&&v>=0&&v<=1))
    throw Error('請檢查音序格式和速度。 | Check the sequence and tempo.')
  return total
}
