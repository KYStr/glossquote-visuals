import {products} from './furniture.mjs'
import {placement} from './placement.mjs'
import {available,startXR} from './xr.mjs'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const sampleURL=new URL('./sample.webp',import.meta.url).href
const sheet=document.createElement('link')
sheet.rel='stylesheet'
sheet.href=new URL('./room.css',import.meta.url).href
const ready=new Promise((resolve,reject)=>{sheet.onload=resolve;sheet.onerror=reject})
document.head.append(sheet)

export async function openRoom({sku,finish,add,lang}) {
  await ready
  const en=lang==='en',t=(zh,eng)=>en?eng:zh,name=p=>t(p.zh,p.en)
  const d=document.createElement('dialog')
  d.className='forma-room'
  d.setAttribute('aria-label',t('放進我家','Try at home'))
  const $=s=>d.querySelector(s), key=s=>$('[data-r="'+s+'"]')
  const button=(id,word,attrs='')=>'<button type="button" data-r="'+id+'" '+attrs+'>'+word+'</button>'
  const options=products.map(p=>'<option value="'+p.id+'">'+name(p)+'</option>').join('')
  const control=(id,word,min,max,value)=>`<label class="rm-range"><span>${word}</span><input aria-label="${word}" data-r="${id}" type="range" min="${min}" max="${max}" value="${value}"><output></output></label>`
  d.innerHTML=`
    <div class="rm-layout">
      <div class="rm-bar">
        <strong>FORMA <span>/ ${t('放進我家','At home')}</span></strong>
        <div>${button('save',t('儲存圖片','Save photo'))}${button('close','×','aria-label="'+t('回到展間','Back to shop')+'" autofocus')}</div>
      </div>
      <div class="rm-view">
        <img data-r="image" alt="" draggable="false" src="${sampleURL}">
        <video data-r="video" muted playsinline hidden></video>
        <canvas data-r="furniture" tabindex="0" aria-label="${t('拖曳或按方向鍵移動家具','Drag or use arrow keys to move furniture')}"></canvas>
        <div class="rm-tools">
          ${button('compare',t('看空房','Before'),'aria-pressed="false"')}
          ${button('reset',t('重設','Reset'))}
          ${button('freeze',t('定格並關閉鏡頭','Take still & stop camera'),'hidden')}
        </div>
        <div class="rm-notice" role="status"></div>
      </div>
      <div class="rm-panel">
        <div class="rm-sources">
          ${button('sample',t('範例房','Sample'),'aria-pressed="true"')}
          ${button('file',t('選照片','Photo'))}
          ${button('live',t('開相機','Camera'))}
          ${button('xr',t('實境 AR','Live AR'),'hidden')}
          <input hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif">
        </div>
        <p class="rm-privacy">${t('照片和鏡頭畫面只在這台裝置處理。','Photos and camera frames stay on this device.')}</p>
        <div class="rm-list" hidden></div>
        <div class="rm-row">
          <select data-r="sku" aria-label="${t('家具','Furniture')}">${options}</select>
          ${button('new',t('＋ 添一件','＋ Add piece'))}
          ${button('remove','−','hidden aria-label="'+t('移除這件','Remove piece')+'"')}
        </div>
        <div class="rm-finishes"></div>
        <p class="rm-measure"></p>
        ${control('angle',t('旋轉','Rotate'),-180,180,0)}
        ${control('scale',t('比例','Scale'),30,190,100)}
        <details class="rm-cal">
          <summary>${t('手動對位，尺寸僅供參考 · 校正比例','Manual placement · Calibrate scale')}</summary>
          <p>${t('在家具落地處找一條水平線，填入實際長度，再點線的左右兩端。結果為估算值。','Use a horizontal edge on the floor at the depth of the furniture. Enter its length and tap both ends. Sizes are estimates.')}</p>
          <div class="rm-row"><input type="number" min="10" max="600" value="100" data-r="length" aria-label="${t('長度（公分）','Length in centimetres')}">cm${button('calibrate',t('點選兩端','Mark ends'))}</div>
        </details>
        </div><div class="rm-final">${button('add',t('加入選品','Save selection'))}</div>
    </div>
    <div data-r="immersive" hidden></div>`
  document.body.append(d)
  const was=document.documentElement.style.overflow
  document.documentElement.style.overflow='hidden'
  d.showModal()
  const canvas=key('furniture'),stage=placement(canvas),video=key('video'),image=key('image'),file=$('input[type=file]')
  const notice=$('.rm-notice'),overlay=key('immersive')
  const message=text=>{notice.textContent=text}
  const hint=()=>message(t('點地板定位，拖曳微調','Tap the floor or drag to move'))
  let closed=false,compare=false,stream=null,url=null,request=0,mode='sample',raf=0,gesture,marks=null
  let active=0,scale=100,baseline=1,pieces=[]
  const current=()=>pieces[active],item=(id)=>products.find(p=>p.id===id)||products[0]
  const make=(id,tone,x=.49,y=.76)=>{
    const p=item(id)
    return {sku:p.id,finish:p.finishes.find(f=>f.id===tone)?.id||p.finishes[0].id,x,y,width:p.width,depth:p.depth,angle:-20}
  }
  pieces=[make(sku,finish)]
  function defaultScale(){
    // Stay below the horizon, including tall pieces and narrow portrait photos.
    const ratio=canvas.clientWidth/Math.max(canvas.clientHeight,1)
    return Math.min(.94,ratio*1.68,1.42/(item(current().sku).height/100),ratio*1.72/(item(current().sku).width/100))
  }
  function repaint(){
    if(closed||raf)return
    raf=requestAnimationFrame(()=>{
      raf=0
      stage.draw(pieces,.30,baseline*scale/100,compare)
      if(marks?.length){
        const ctx=canvas.getContext('2d')
        ctx.fillStyle='#e65321';ctx.strokeStyle='white';ctx.lineWidth=3
        ctx.beginPath();ctx.arc(marks[0].x*canvas.width,marks[0].y*canvas.height,9,0,2*Math.PI);ctx.fill();ctx.stroke()
      }
    })
  }
  const reveal=()=>{
    compare=false;marks=null
    key('compare').setAttribute('aria-pressed','false')
    key('compare').textContent=t('看空房','Before')
    key('calibrate').textContent=t('點選兩端','Mark ends')
  }
  const labelValue=(id,val,unit)=>{
    const slider=key(id);slider.value=val;slider.nextElementSibling.textContent=val+unit
  }
  const setTone=tone=>{
    current().finish=tone
    for(const b of $('.rm-finishes').children)b.setAttribute('aria-pressed',b.dataset.tone===tone)
    const p=item(current().sku),f=p.finishes.find(f=>f.id===tone)
    $('.rm-measure').textContent=name(f)+'  ·  '+p.width+' × '+p.depth+' × '+p.height+' cm  ·  NT$'+p.price.toLocaleString('en-US')
    reveal();repaint()
  }
  function controls(){
    const p=current(),product=item(p.sku)
    key('sku').value=p.sku
    const list=$('.rm-list')
    list.hidden=key('remove').hidden=pieces.length===1
    key('new').disabled=pieces.length>=4
    list.replaceChildren(...pieces.map((q,i)=>{
      const b=document.createElement('button')
      b.type='button';b.textContent=(i+1)+' '+name(item(q.sku))
      b.setAttribute('aria-pressed',i===active)
      b.onclick=()=>{active=i;controls();list.children[i].focus()}
      return b
    }))
    $('.rm-finishes').replaceChildren(...product.finishes.map(f=>{
      const b=document.createElement('button')
      b.type='button';b.dataset.tone=f.id;b.title=name(f);b.setAttribute('aria-label',name(f))
      b.style.setProperty('--tone',f.tone)
      b.onclick=()=>{setTone(f.id);hint()}
      return b
    }))
    setTone(p.finish)
    labelValue('angle',p.angle,'°');labelValue('scale',scale,'%')
    key('add').textContent=t('加入選品','Save selection')+(pieces.length>1?' ('+pieces.length+')':'')+' ↗'
  }
  let customized=false
  function arrange(){
    // Start with a seating group, then leave hand-positioned pieces alone.
    if(pieces.length===1){
      baseline=defaultScale()
      Object.assign(current(),{x:.49,y:current().sku==='arc'?.73:.76,angle:-20})
      return
    }
    const ratio=canvas.clientWidth/Math.max(canvas.clientHeight,1)
    const full=pieces.length>=3
    baseline=full?Math.min(.64,ratio*.52):Math.min(.78,ratio*.69)
    const points=full
      ? {cove:[.20,.78,29],tide:[.55,.83,-8],fold:[.60,.615,-7],arc:[.80,.65,157]}
      : {cove:[.31,.76,22],tide:[.72,.79,-15],fold:[.66,.67,-12],arc:[.28,.7,0]}
    if(pieces.length===2&&pieces.some(p=>p.sku==='arc')){
      points.cove=[.65,.78,-17]
      points.tide=[.63,.74,0]
    }
    for(const p of pieces){
      const [x,y,angle]=points[p.sku]
      Object.assign(p,{x,y,angle})
    }
  }
  const reset=()=>{
    scale=100;customized=false;arrange()
    controls();hint()
  }
  key('reset').onclick=reset
  key('new').onclick=()=>{
    if(pieces.length===4)return
    const p=products.find(v=>pieces.every(q=>q.sku!==v.id))||products[0]
    const spots=[[.66,.62],[.24,.62],[.46,.79],[.21,.81],[.8,.8],[.56,.57]]
    const space=([x,y])=>Math.min(...pieces.map(q=>Math.hypot(q.x-x,1.6*(q.y-y))))
    const [x,y]=spots.sort((a,b)=>space(b)-space(a))[0]
    pieces.push(make(p.id,null,x,y))
    active=pieces.length-1
    if(!customized)arrange()
    controls();hint()
  }
  key('remove').onclick=()=>{if(pieces.length>1){pieces.splice(active,1);active=Math.max(0,active-1);if(!customized)arrange();controls();hint()}}
  key('sku').onchange=event=>{
    const p=current()
    const other=pieces.find(q=>q!==p&&q.sku===event.target.value)
    const tone=other?.finish
    if(other)Object.assign(other,make(p.sku,p.finish,other.x,other.y),{angle:other.angle})
    pieces[active]=make(event.target.value,tone,p.x,p.y)
    if(!customized)arrange()
    controls();hint()
  }
  key('add').onclick=()=>{
    const lines=pieces.map(({sku,finish})=>({sku,finish}))
    const saved=add.batch ? add.batch(lines) : lines.every(p=>add(p.sku,p.finish)!==false)
    if(!saved){
      message(t('無法加入。請確認可編輯清單，每色最多 6 件，合計 12 件。','Could not add. Check editing access and limits of 6 per finish and 12 in total.'))
      return
    }
    d.close()
  }
  key('close').onclick=()=>d.close()
  key('angle').oninput=e=>{customized=true;current().angle=+e.target.value;labelValue('angle',current().angle,'°');reveal();repaint();hint()}
  key('scale').oninput=e=>{customized=true;scale=+e.target.value;labelValue('scale',scale,'%');reveal();repaint();hint()}
  key('compare').onclick=()=>{
    if(compare){reveal();hint()}
    else {
      compare=true;marks=null
      key('compare').textContent=t('看家具','After')
      key('compare').setAttribute('aria-pressed','true');message('')
    }
    repaint()
  }
  key('calibrate').onclick=()=>{
    if(marks){reveal();repaint();hint();return}
    if(!key('length').value||!key('length').reportValidity())return
    compare=true;marks=[]
    key('calibrate').textContent=t('取消','Cancel')
    message(t('點選地板水平線的第一端','Tap the first end of the floor edge'));repaint()
  }
  $('.rm-cal').ontoggle=e=>{if(!e.target.open&&marks){reveal();repaint();hint()}}
  function position(e){
    const r=canvas.getBoundingClientRect()
    return {x:clamp((e.clientX-r.left)/r.width,.03,.97),y:clamp((e.clientY-r.top)/r.height,0,.97)}
  }
  function mark(point){
    if(point.y<.39)return message(t('請選畫面下半部的地板','Choose the floor in the lower frame'))
    if(!marks.length){marks.push(point);repaint();return message(t('點選同一條線的另一端','Tap the other end'))}
    const start=marks[0],length=+key('length').value
    const width=Math.abs(point.x-start.x)*canvas.clientWidth
    const calibrated=width/(length/100)/((point.y+start.y)*.5-.3)/canvas.clientHeight
    if(Math.abs(point.y-start.y)>.08||width<16||calibrated<.12||calibrated>2.4||length<10||length>600){
      marks=[];repaint();return message(t('請重新標示水平兩端，並確認長度','Check length and mark both ends again'))
    }
    customized=true;baseline=calibrated;scale=100;controls();$('.rm-cal').open=false
    message(t('已依 '+length+' 公分校正，尺寸仍為估算。','Calibrated to '+length+' cm. Approximate size.'))
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return
    const q=position(e)
    if(marks)return mark(q)
    if(compare)return
    const nearest=pieces.map((p,i)=>{
      const k=(p.y-.3)*baseline*scale/100
      const h=item(p.sku).height/100*k,w=p.width/100*k*canvas.clientHeight/canvas.clientWidth
      return {i,d:Math.hypot((p.x-q.x)/w,(p.y-h*.46-q.y)/h)}
    }).sort((a,b)=>a.d-b.d)[0]
    const grabbed=nearest.d<.68
    if(grabbed&&nearest.i!==active){active=nearest.i;controls()}
    const p=current()
    gesture={id:e.pointerId,x:grabbed?p.x-q.x:0,y:grabbed?p.y-q.y:0}
    canvas.setPointerCapture(e.pointerId)
    canvas.onpointermove(e)
  }
  canvas.onpointermove=e=>{
    if(!gesture||gesture.id!==e.pointerId)return
    const q=position(e)
    customized=true;current().x=clamp(q.x+gesture.x,.04,.96);current().y=clamp(q.y+gesture.y,.43,.93)
    message('');repaint()
  }
  canvas.onlostpointercapture=()=>{if(gesture){gesture=null;hint()}}
  canvas.onkeydown=e=>{
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if(!dir||compare)return
    e.preventDefault()
    const p=current()
    customized=true;p.x=clamp(p.x+dir[0]*.015,.04,.96);p.y=clamp(p.y+dir[1]*.015,.43,.93);repaint()
  }
  const cancelCamera=()=>{
    ++request
    for(const track of stream?.getTracks()||[])track.stop()
    stream=null;video.pause();video.srcObject=null;video.hidden=true;image.hidden=false
    key('freeze').hidden=true
    key('live').textContent=t('開相機','Camera')
    key('live').setAttribute('aria-pressed','false')
  }
  const background=(kind,href)=>{
    if(url&&url!==href)URL.revokeObjectURL(url)
    url=href===sampleURL?null:href
    mode=kind;image.src=href
    for(const type of ['file','sample'])key(type).setAttribute('aria-pressed',kind===type)
  }
  const stop=()=>{
    cancelCamera()
    for(const type of ['file','sample'])key(type).setAttribute('aria-pressed',mode===type)
  }
  key('sample').onclick=()=>{stop();background('sample',sampleURL);reset()}
  key('file').onclick=()=>{stop();file.click()}
  async function loadPhoto(blob,ticket){
    if(ticket!==request||closed)return
    let href
    try{
      if(!blob||blob.size>24*1024*1024||!['image/jpeg','image/webp','image/png','image/avif'].includes(blob.type))throw Error()
      const test=new Image()
      href=URL.createObjectURL(blob)
      test.src=href;await test.decode()
      if(closed||ticket!==request){URL.revokeObjectURL(href);return}
      if(!test.naturalWidth||test.naturalHeight*test.naturalWidth>64000000)throw Error()
      background('file',href)
      reset()
    }catch{
      if(href)URL.revokeObjectURL(href)
      if(!closed&&ticket===request)message(t('請選 24 MB 以內的 JPG、PNG、WebP 或 AVIF 照片。','Choose a JPG, PNG, WebP or AVIF photo under 24 MB.'))
    }
  }
  file.onchange=()=>{
    const photo=file.files[0]
    if(photo)loadPhoto(photo,++request)
    file.value=''
  }
  key('live').onclick=async()=>{
    const running=key('live').getAttribute('aria-pressed')==='true'
    stop()
    if(running){hint();return}
    const ticket=request
    key('live').setAttribute('aria-pressed','true')
    key('live').textContent=t('關相機','Stop')
    key('sample').setAttribute('aria-pressed','false')
    key('file').setAttribute('aria-pressed','false')
    try{
      message(t('等待鏡頭授權，可隨時取消','Waiting for permission. Press Stop to cancel.'))
      const capture=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(ticket!==request||closed||document.hidden||!d.open){capture.getTracks().forEach(track=>track.stop());return}
      stream=capture
      stream.getVideoTracks()[0].onended=()=>{if(ticket===request){stop();hint()}}
      video.srcObject=capture;video.muted=true
      await video.play()
      if(ticket!==request||closed)return
      image.hidden=true;video.hidden=false;key('freeze').hidden=false
      message(t('對準地板後定格，再移動家具。','Frame your floor and take a still to place pieces.'))
    }catch{
      if(ticket!==request||closed)return
      stop();message(t('無法開啟鏡頭，請選照片或使用範例房。','Camera unavailable. Choose a photo or use the sample.'))
    }
  }
  const snapshot=source=>{
    const c=document.createElement('canvas')
    c.width=canvas.width;c.height=canvas.height
    const ctx=c.getContext('2d')
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight
    if(!w||!h)return
    const r=Math.max(c.width/w,c.height/h)
    ctx.drawImage(source,(c.width-w*r)/2,(c.height-h*r)/2,w*r,h*r)
    return c
  }
  key('freeze').onclick=()=>{
    const pic=snapshot(video)
    if(!pic)return
    stop()
    const ticket=request
    pic.toBlob(blob=>loadPhoto(blob,ticket),'image/jpeg',.97)
  }
  key('save').onclick=()=>{
    const c=snapshot(video.hidden?image:video)
    if(!c||marks)return message(t('請先完成對位。','Finish placement first.'))
    if(!compare)c.getContext('2d').drawImage(canvas,0,0)
    c.toBlob(blob=>{
      if(!blob||closed)return
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob);a.download='FORMA-room.png'
      d.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
      message(t('已建立試擺圖，僅供比例參考。','Room preview created. Sizes are approximate.'))
    },'image/png')
  }
  available().then(ok=>{if(!closed)key('xr').hidden=!ok}).catch(()=>{})
  key('xr').onclick=async()=>{
    stop();overlay.hidden=false
    try{
      await startXR({sku:current().sku,finish:current().finish,lang:en?'en':'zh-hant',root:overlay,add})
      hint()
    }catch{
      message(t('此環境無法定位地板，請改用照片或鏡頭。','Floor tracking unavailable. Try a photo or the camera.'))
    }finally{overlay.hidden=true;overlay.replaceChildren();if(!closed)key('xr').focus()}
  }
  function deactivate(){
    if(stream||key('live').getAttribute('aria-pressed')==='true'){
      stop();message(t('已關閉鏡頭。','Camera stopped.'))
    }
  }
  const onHide=()=>{if(document.hidden)deactivate()}
  const observer=new ResizeObserver(()=>{if(!customized)arrange();repaint()})
  observer.observe(canvas)
  canvas.addEventListener('repaint',repaint)
  document.addEventListener('visibilitychange',onHide)
  window.addEventListener('pagehide',deactivate)
  reset()
  await new Promise(resolve=>d.addEventListener('close',resolve,{once:true}))
  closed=true
  overlay.dispatchEvent(new Event('forma-xr-close'))
  overlay.hidden=true;stop();observer.disconnect();cancelAnimationFrame(raf);stage.dispose()
  if(url)URL.revokeObjectURL(url)
  document.removeEventListener('visibilitychange',onHide)
  window.removeEventListener('pagehide',deactivate)
  document.documentElement.style.overflow=was
  d.remove()
}
