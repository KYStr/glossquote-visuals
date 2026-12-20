// Wall length and sofa widths are entered in cm. Use mm for exact comparisons.
export const defaults = {wall:'240', side:'10', two:'190', three:'228'};
export const labels = {
  wall:['牆面淨寬','Clear wall width'],
  side:['每側留白','Gap on each side'],
  two:['雙人沙發外寬','Two-seat width'],
  three:['三人沙發外寬','Three-seat width']
};
const keys = Object.keys(defaults);

function mm(raw, zeroOK) {
  const value = String(raw).trim().replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296))
    .replace('．','.').replace(',','.').replace('，','.');
  if (!/^(?:\d{1,4}(?:\.\d)?|\.\d)$/.test(value)) return null;
  const n = Math.round(Number(value)*10);
  return (n || zeroOK) ? n : null;
}

export function measure(widths, en=false) {
  const t=(zh,english)=>en?english:zh;
  const values = keys.map(k=>mm(widths[k],k==='side'));
  const [wall,side,two,three] = values;
  const invalid = keys.filter((_,i)=>values[i]===null);
  if(invalid.length) {
    const fields = invalid.map(k=>labels[k][+en]).join(t('、',', '));
    return {invalid,lines:[
      t('請檢查「'+fields+'」。寬度須大於 0，每側留白可填 0，最多四位整數和一位小數。',
        'Check '+fields+'. Use positive widths, up to four digits and one decimal place. Gaps can be zero.')
    ]};
  }
  const limit = wall-2*side;
  if(limit<=0) return {invalid:['wall','side'],lines:[
    t('兩側留白已占滿或超過牆寬，請減少留白或增加牆寬。',
      'The two gaps use the entire wall or more. Reduce the gaps or increase the wall width.')
  ]};
  const cm = n=>n/10+t(' 公分',' cm');
  const compare = (label,width)=>{
    const extra = limit-width;
    const quantity = cm(Math.abs(extra));
    const message = extra===0 ? t('剛好放得下','fits exactly')
      : extra<0 ? t('還差 '+quantity,'short by '+quantity)
      : t('放得下，扣除留白後多出 '+quantity,'fits with '+quantity+' to spare');
    return label+' '+cm(width)+t('，',' · ')+message;
  };
  return {invalid,lines:[
    t('扣掉兩側留白，沙發最寬可選 '+cm(limit),'Maximum sofa width after both gaps is '+cm(limit)),
    compare(t('雙人座','Two seats'),two),
    compare(t('三人座','Three seats'),three),
    compare(t('展間疊嶼','Showroom Fold'),2240)
  ]};
}

export function activate(group) {
  const inputs = keys.map(k=>group.querySelector('#gq-fit-'+k));
  const results = group.querySelectorAll('[data-fit-line]');
  const reset = group.querySelector('[data-fit-reset]');
  if(inputs.some(node=>!node) || results.length!==4 || !reset) return;
  function update() {
    const values = Object.fromEntries(keys.map((k,i)=>[k,inputs[i].value]));
    const {invalid,lines} = measure(values,group.lang==='en');
    inputs.forEach((node,i)=>node.setAttribute('aria-invalid',String(invalid.includes(keys[i]))));
    results.forEach((node,i)=>{
      const next = lines[i] ?? '';
      if (node.textContent!==next) node.textContent=next;
    });
  }
  group.addEventListener('input',update);
  group.addEventListener('change',update);
  reset.addEventListener('click',()=>{
    inputs.forEach((node,i)=>{ node.value=defaults[keys[i]]; });
    update();
    inputs[0].focus();
  });
  update();
  group.disabled=false;
}

if(typeof document!=='undefined') {
  const group=document.getElementById('gq-fit-fields');
  if(group) activate(group);
}
