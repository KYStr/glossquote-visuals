// Label pairs are kept in the same order in the brief and the renderer.
export const voices = [
  ['ripple','漣漪','Ripple','清透的玻璃音，留一點水面般的回聲。','Glassy notes with a trace of water.'],
  ['velvet','絲絨','Velvet','溫暖的電鋼琴，和弦慢慢打開。','A warm electric piano opens into a chord.'],
  ['spark','火花','Spark','短促明亮的撥音，最後輕輕上揚。','Crisp plucks with an upward flick.']
]
export const tails = [['float','餘韻','Echo'], ['clean','俐落','Dry']]
export const usages = [['digital','網站與社群','Web & social',18000],['brand','全品牌含廣告','All media',32000]]
export const cuts = [['logo','四秒音標','4s signature',0],['pair','加一秒提示音','Add 1s cue',4500]]
export const fields = {voice:voices, tail:tails, usage:usages, cut:cuts}
export const phases = {new:['待接案','Requested'],active:['製作中','In production'],done:['已交付','Delivered'],cancelled:['已取消','Cancelled']}
export const options = Object.keys(fields)
export function quote(input) {
  let sum=0
  for (const [key,list] of Object.entries(fields)) {
    const row=list.find(([id])=>id===input[key])
    if (!row) throw Error('請重新確認聲音選項。 | Check your sound choices.')
    if(key==='usage'||key==='cut') sum+=row[3]
  }
  return sum
}
