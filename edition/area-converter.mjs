// The conversion runs independently of the project planner and booking form.
// 1 m² = 0.3025 ping, exactly 121/400. Keep the input as a scaled integer.
const scale = 10000n;

function number(raw) {
  const text = raw.trim().replace(/[０-９]/g, d => String(d.charCodeAt(0) - 65296)).replaceAll('．', '.');
  if (!text) return null;
  if (!/^(?:[0-9]{1,7}(?:\.[0-9]{0,4})?|\.[0-9]{1,4})$/.test(text)) return false;
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole + fraction.padEnd(4, '0')) || false;
}

function format(n, d) {
  const digits = n * scale;
  if (digits < d) return '< 0.0001';
  const rounded = (digits + d / 2n) / d;
  const fraction = String(rounded % scale).padStart(4, '0').replace(/0+$/, '');
  return (digits % d ? '≈ ' : '') + String(rounded / scale) + (fraction ? '.' + fraction : '');
}

export function convertArea(mode, values) {
  if (!['sqm', 'ping', 'cm'].includes(mode) || values.length !== (mode === 'cm' ? 2 : 1)) {
    throw new RangeError('Check the area inputs');
  }
  const nums = values.map(number);
  if (nums.includes(false) || nums.includes(null)) return { invalid: nums.map(n => n === false) };
  // The two room dimensions are in centimetres, so the area is in cm².
  const n = mode === 'cm' ? nums[0] * nums[1] : mode === 'ping' ? nums[0] * 400n : nums[0];
  const d = mode === 'cm' ? scale * scale * 10000n : mode === 'ping' ? scale * 121n : scale;
  return { sqm: format(n, d), ping: format(n * 121n, d * 400n) };
}

export function mountArea(template, en) {
  const root = template.content.cloneNode(true);
  const selector = root.querySelector('select');
  const output = root.querySelector('output');
  const inputs = [...root.querySelectorAll('input')];
  const groups = [...root.querySelectorAll('[data-area-mode]')];
  const empty = en ? 'Enter all measurements.' : '請填入所有尺寸。';
  const error = en ? 'Use positive numbers with up to 7 digits before the point and 4 after it.'
    : '請填大於 0 的數字，整數最多 7 位，小數最多 4 位。';

  function refresh() {
    const mode = selector.value;
    for (const group of groups) group.hidden = group.dataset.areaMode !== mode;
    const current = inputs.filter(el => el.closest('[data-area-mode]').dataset.areaMode === mode);
    const result = convertArea(mode, current.map(el => el.value));
    for (const el of inputs) el.removeAttribute('aria-invalid');
    if (result.invalid) {
      current.forEach((el, i) => { if (result.invalid[i]) el.setAttribute('aria-invalid', 'true'); });
      output.textContent = result.invalid.some(Boolean) ? error : empty;
      return;
    }
    const metres = result.sqm + ' m²';
    const ping = result.ping + (en ? ' ping' : ' 坪');
    output.textContent = mode === 'ping' ? metres + '  /  ' + ping : ping + '  /  ' + metres;
  }
  selector.addEventListener('change', refresh);
  for (const el of inputs) el.addEventListener('input', refresh);
  refresh();
  template.replaceWith(root);
}

if (typeof document !== 'undefined') {
  const template = document.getElementById('gq-area-template');
  if (template) mountArea(template, document.documentElement.lang === 'en');
}
