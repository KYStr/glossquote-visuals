export const records = [
  { id:'red', title:'Red Shift', artist:'Nao Ishii', genre:'Jazz Funk', bpm:100,
    note:['給喜歡切分節奏的耳朵。電鋼琴把拍子往後拉，低音與小鼓在縫隙裡對答。','For fans of syncopation. Electric keys lean behind the beat while bass and snare trade replies.'],
    tracks:['Red Shift','Side Street','Night Ferry'], price:980, limited:['朱紅膠','Vermilion'] },
  { id:'blue', title:'Blue Hours', artist:'Sora Ito', genre:'Ambient Dub', bpm:80,
    note:['留給深夜戴耳機的人。沉到水底的和弦，一拍一拍浮成帶回音的碎光。','For late-night headphones. Submerged chords surface in shimmering echoes, one pulse at a time.'],
    tracks:['Blue Hours','Low Tide','Between Islands'], price:880, limited:['海藍膠','Ocean blue'] },
  { id:'odd', title:'Odd Even', artist:'Loop Dept.', genre:'Broken Beat', bpm:120,
    note:['適合把客廳變成舞池。跳拍的鼓機和短促合成器，輪流把重音移開半步。','For a living-room dance floor. Skipping drums and clipped synths keep shifting the accent half a step.'],
    tracks:['Odd Even','Switchback','Soft Return'], price:920, limited:['琥珀膠','Amber'] }
]
export const aliases = ['Momo','Nico','Mika','Juno','Yoko','Bibi','Tomo','Shiro']
export const editions = ['black','color']
export function quote(id, edition) {
  const record = records.find(r => r.id === id)
  if (!record || !editions.includes(edition)) throw Error('請選唱片及版本。 | Select a record and pressing.')
  return record.price + (edition === 'color' ? 200 : 0)
}
