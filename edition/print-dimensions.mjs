// Millimetres in finished reading orientation. Only the file size adds bleed.
const sizes = {card:[90,54], A3:[297,420], A2:[420,594]};

export function dimensions(format, orientation, bleed, ppi) {
  if (typeof format !== 'string' || !Object.hasOwn(sizes,format)) return {error:'format'};
  if (!['portrait','landscape'].includes(orientation)) return {error:'orientation'};
  if (typeof bleed !== 'string' || !/^(?:\d{1,2}(?:\.\d)?|\.\d)$/.test(bleed.trim())) return {error:'bleed'};
  const margin = Math.round(Number(bleed)*10);
  if (margin > 100) return {error:'bleed'};
  if (typeof ppi !== 'string' || !/^\d{2,4}$/.test(ppi.trim()) || Number(ppi)<72 || Number(ppi)>1200) return {error:'ppi'};
  const [w,h] = sizes[format];
  const trim = (orientation === 'portrait') === (w<h) ? [w,h] : [h,w];
  // 254 tenths of a millimetre per inch. Round each side up just once.
  const tenths = trim.map(mm => mm*10+2*margin);
  return {
    trim,
    file:tenths.map(n=>n/10),
    pixels:tenths.map(n=>Math.ceil(n*Number(ppi)/254))
  };
}

export function mountPrint(root, en) {
  const controls = [...root.querySelectorAll('[data-print]')];
  const values = Object.fromEntries(controls.map(element => [element.dataset.print,element]));
  const output = root.querySelector('output');
  const messages = en ? {
    format:'Choose a finished size.',orientation:'Choose an orientation.',
    bleed:'Enter 0–10 mm per edge with at most one decimal place.',
    ppi:'Enter a whole number between 72 and 1200 PPI.'
  } : {
    format:'請選擇成品尺寸。',orientation:'請選擇方向。',
    bleed:'每邊出血請填 0 至 10 mm，最多一位小數。',
    ppi:'解析度請填 72 至 1200 的整數。'
  };
  function update() {
    const result = dimensions(values.format?.value ?? root.dataset.fixed,values.orientation.value,values.bleed.value,values.ppi.value);
    for (const control of controls) {
      if (control.dataset.print === result.error) control.setAttribute('aria-invalid','true');
      else control.removeAttribute('aria-invalid');
    }
    if (result.error) {
      output.textContent = messages[result.error];
      return;
    }
    const {trim,file,pixels}=result;
    output.textContent = (en?'Trim size ':'成品 ')+trim.join(' × ')+' mm\n'+
      (en?'File with bleed ':'含出血檔案 ')+file.join(' × ')+' mm\n'+
      (en?'Minimum image size ':'全版圖片至少 ')+pixels.join(' × ')+' px';
  }
  root.addEventListener('input',update);
  root.addEventListener('change',update);
  update();
}

if (typeof document !== 'undefined') {
  const template = document.getElementById('gq-print-template');
  if (template) {
    const panel = template.content.firstElementChild.cloneNode(true);
    mountPrint(panel,document.documentElement.lang==='en');
    template.replaceWith(panel);
  }
}
