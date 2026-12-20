import {pitches,percussion,dials,sample,voices} from './kit.mjs'
import {synth,wav} from './audio.mjs'
import {stage} from './stage.mjs'

export function studio({$,all,t,el,icon,download,getKit,changed}){
  const grid=$('#grid'),pitch=$('#pitch'),studio=$('#studio')
  const song=()=>getKit().song
  const error=message=>all('.audio-error').forEach(node=>node.textContent=message)
  const status=message=>$('#score-status').textContent=message
  const kit=()=>getKit()
  let page=0,cells=0,current=-1,active=false,custom=false
  const scene=stage({getKit,t,hit,turn})
  const player=synth(getKit,beat,()=>error(t('無法播放。請檢查瀏覽器音訊設定。','Playback unavailable. Check browser audio settings.')))
  function setLabel(on){
    active=on
    for(const b of all('[data-listen]')){
      b.querySelector('use').setAttribute('href',on?'#stop':'#start')
      b.querySelector('[data-play-label]').textContent=on?t('停止播放','Stop'):t('播放音序','Play loop')
      b.classList.toggle('on',on)
    }
  }
  function highlight(){
    all('#lights i').forEach((n,i)=>n.classList.toggle('current',i===current))
    for(const n of all('#grid [data-step]'))n.classList.toggle('current',Number(n.dataset.step)===current)
  }
  function beat(i,ids){
    current=i
    if(active!==(i>=0))setLabel(i>=0)
    scene.beat(i,ids)
    highlight()
  }
  function play(){
    error('')
    if(!Array.from({length:song().steps},(_,i)=>voices(kit(),i).length).some(Boolean)){
      const msg=t('音序是空的，請在編曲室加入音符或鼓點。','Empty loop. Add notes or drums in the studio.')
      error(msg);return
    }
    player.play()
  }
  for(const b of all('[data-listen]'))b.onclick=()=>player.playing?player.stop():play()
  function hit(i){
    if(i===23)return play()
    if(i===24)return player.stop()
    if(i<0||i>=19)return
    if((i<13&&!kit().keys)||(i>=13&&!kit().drums)){
      error(i<13?t('請加裝琴鍵。','Add Keys to play live.'):t('請加裝鼓機。','Add Drums to play pads.'))
      return
    }
    if(i<13)pitch.value=String(i)
    audition(i)
  }
  function audition(id){
    error('');player.preview(id);scene.tap(id)
  }
  function turn(i,v,preview){
    if(!kit().dial)return
    const level=Math.round(v*100)
    song().knobs[i]=level/100
    $('#knob'+i).value=level
    $('#tone output[for="knob'+i+'"]').textContent=level+'%'
    player.invalidate()
    if(preview){if(!player.playing)audition(Number(pitch.value));scene.update()}
    touch()
  }
  function touch(){
    custom=true
    status('');error('');changed()
    summary()
  }
  function summary(){
    $('#readout').textContent=(custom?t('我的音序','MY LOOP'):'SUN LOOP')+' · '+song().bpm+' BPM'
    all('#lights i').forEach((n,i)=>{
      n.hidden=i>=song().steps
      n.classList.toggle('note',voices(kit(),i).length>0)
    })
  }
  function toggle(track,i){
    const s=song()
    let id
    if(!track){
      id=Number(pitch.value)
      s.notes[i]=s.notes[i]===id?-1:id
      if(s.notes[i]<0)id=-1
    }else{
      const row=s.hits[track-1],on=row[i]==='0'
      s.hits[track-1]=row.slice(0,i)+(on?'1':'0')+row.slice(i+1)
      id=on?12+track:-1
    }
    if(id>=0&&!player.playing)audition(id)
    touch()
    updateStep(grid.querySelector('[data-track="'+track+'"][data-step="'+i+'"]'),track,i)
  }
  function trackName(track){return track?t(...percussion[track-1]):t('旋律','Melody')}
  function updateStep(button,track,i){
    const s=song(),on=track?s.hits[track-1][i]==='1':s.notes[i]>=0
    button.setAttribute('aria-pressed',String(on))
    button.textContent=on?track?'●':pitches[s.notes[i]]:''
    button.ariaLabel=trackName(track)+' '+(i+1)+(on&&!track?' '+pitches[s.notes[i]]:'')
  }
  function available(){
    return Math.min(song().steps,grid.clientWidth>=950?16:grid.clientWidth>=540?8:4)
  }
  function renderGrid(){
    cells=available()
    const size=song().steps
    page=Math.min(Math.floor(page/cells)*cells,size-cells)
    grid.style.setProperty('--cells',cells)
    grid.replaceChildren()
    el('span',grid)
    for(let i=page;i<page+cells;i++){
      const number=el('span',grid,String(i+1).padStart(2,'0'),'num')
      number.dataset.step=i;number.ariaHidden='true'
    }
    for(let track=0;track<=(kit().drums?6:0);track++){
      const label=el('button',grid,'','track')
      icon('start',label);el('span',label,trackName(track))
      label.onclick=()=>audition(track?12+track:Number(pitch.value))
      for(let i=page;i<page+cells;i++){
        const b=el('button',grid,'','step')
        Object.assign(b.dataset,{step:i,track})
        if(!(i%4))b.dataset.first=''
        updateStep(b,track,i)
        b.onclick=()=>toggle(track,i)
      }
    }
    const pages=$('#pages')
    pages.replaceChildren()
    if(cells<size){
      for(let i=0;i<size;i+=cells){
        const b=el('button',pages,(i+1)+'–'+(i+cells))
        b.setAttribute('aria-current',page===i?'true':'false')
        b.dataset.page=i
        b.onclick=()=>{page=i;renderGrid();$('#pages [data-page="'+i+'"]').focus({preventScroll:true})}
      }
    }
    highlight()
  }
  function refresh(){
    player.invalidate();scene.update()
    const s=song()
    for(const button of all('[data-steps]'))button.setAttribute('aria-pressed',String(s.steps===Number(button.dataset.steps)))
    $('#bpm').value=s.bpm
    $('output[for=bpm]').textContent=s.bpm
    $('#tone').replaceChildren()
    if(kit().dial)dials.forEach((name,i)=>{
      const label=el('label',$('#tone'),t(...name))
      const out=el('output',label,Math.round(s.knobs[i]*100)+'%')
      const slider=el('input',label)
      Object.assign(slider,{type:'range',id:'knob'+i,min:0,max:100,value:Math.round(s.knobs[i]*100)})
      out.setAttribute('for',slider.id)
      slider.oninput=()=>turn(i,Number(slider.value)/100,false)
      slider.onchange=()=>turn(i,Number(slider.value)/100,true)
    })
    else el('p',$('#tone'),t('加裝旋鈕可調整亮度、衰減、過載與混音。','Add Dials for tone, decay, drive and mix.'))
    $('#score-info').textContent=[
      !kit().drums?t('鼓機已拆下。鼓點會保留，回放及 WAV 僅含旋律。','Drums removed. Drum steps are retained but muted in playback and WAV.'):null,
      s.steps===8?t('僅播放前 8 步，後 8 步會保留。','Steps 9–16 stay saved while the first eight play.'):null,
      t('WAV 為一輪循環，單聲道 44.1 kHz。','WAV renders one loop in 44.1 kHz mono.')
    ].filter(Boolean).join(' ')
    $('#hint').textContent=kit().keys&&kit().drums?t('點按琴鍵與鼓墊試音','Tap the keys and pads to play'):
      kit().keys?t('點按琴鍵試音','Tap the keys to play'):kit().drums?t('點按鼓墊試音','Tap the pads to play'):t('按播放鍵試聽內建音源','Press play to hear the onboard synth')
    summary();renderGrid()
  }
  for(let i=0;i<16;i++)el('i',$('#lights'))
  pitches.forEach((p,i)=>{el('option',pitch,p).value=i})
  pitch.onchange=()=>audition(Number(pitch.value))
  for(const b of all('[data-steps]'))b.onclick=()=>{
    if(song().steps===Number(b.dataset.steps))return
    player.stop();page=0
    song().steps=Number(b.dataset.steps);touch();refresh()
  }
  $('#bpm').oninput=e=>{
    song().bpm=Number(e.target.value)
    $('output[for=bpm]').textContent=song().bpm
    player.invalidate();touch()
  }
  $('#bpm').onchange=()=>scene.update()
  $('#clear').onclick=()=>{
    player.stop()
    song().notes.fill(-1);song().hits.fill('0'.repeat(16))
    touch();refresh();status(t('已清除全部 16 步。點格子加入音符。','All 16 steps cleared. Tap a step to write a note.'))
  }
  $('#restore').onclick=()=>{
    player.stop();page=0;kit().song=sample();pitch.value='0'
    touch();custom=false;refresh()
    status(t('已恢復 Sun Loop，按播放試聽。','Sun Loop restored. Press play to listen.'))
  }
  $('#score').onclick=()=>{
    const {finish,keys,drums,dial,echo,song}=kit()
    download('PATCH-P01.json',new Blob([JSON.stringify({instrument:'PATCH P–01',language:t('zh-Hant','en'),finish,keys,drums,dial,echo,pitches,rest:-1,drumRows:percussion.map(p=>t(...p)),dials:dials.map(d=>t(...d)),song},null,2)],{type:'application/json'}))
  }
  $('#wav').onclick=()=>{
    const any=Array.from({length:song().steps},(_,i)=>voices(kit(),i).length).some(Boolean)
    if(!any)return status(t('請先在音序中加入聲音。','Add a sound to the sequence first.'))
    download('PATCH-'+song().bpm+'bpm-'+song().steps+'.wav',wav(kit()))
  }
  new ResizeObserver(()=>{if(cells!==available())renderGrid()}).observe(studio)
  setLabel(false);refresh()
  return {refresh,stop:()=>player.stop(),load(){
    player.stop();custom=true;page=0;error('');pitch.value='0';status('');refresh()
  }}
}
