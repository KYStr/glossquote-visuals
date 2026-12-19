import { html, t, icon } from './ui.mjs';

export function upload() {
  return html`<div class="photo-upload">
    <label>${t('完工照（選填）','Completion photo (optional)')}
      <input id="photo" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="photo-hint">
    </label>
    <small id="photo-hint">${t('限一張虛構示範照，送出前在此裝置壓縮至 36 KiB 以下。','One demo image. Compressed on this device to under 36 KiB.')}</small>
    <div id="preview" role="status"></div>
  </div>`;
}

export function picture(photo) {
  if (typeof photo !== 'string' || !photo.startsWith('data:image/jpeg;base64,')) return '';
  return html`<figure class="photo"><img src="${photo}" alt="${t('完工照','Completion photo')}"></figure>`;
}

async function compress(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error(t('限 12 MiB 內的 JPEG、PNG 或 WebP。','Use JPEG, PNG or WebP up to 12 MiB.'));
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha:false });
    for (const edge of [1024,768,512,352,240]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width,bitmap.height));
      canvas.width = Math.max(1,Math.round(bitmap.width*scale));
      canvas.height = Math.max(1,Math.round(bitmap.height*scale));
      ctx.fillStyle = 'white';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for (const quality of [.82,.63,.46]) {
        const photo = canvas.toDataURL('image/jpeg',quality);
        if (photo.startsWith('data:image/jpeg;base64,') && photo.length - 23 < 49152) return photo;
      }
    }
    throw new Error(t('圖片過大，請換一張。','Choose a smaller photo.'));
  } finally {
    bitmap.close();
  }
}

export async function preview(input) {
  const form = input.form;
  const box = form.querySelector('#preview');
  const button = form.querySelector('[type=submit]');
  const file = input.files[0];
  box.replaceChildren();
  if (!file) return;
  button.disabled = true;
  input.disabled = true;
  box.textContent = t('正在壓縮…','Compressing…');
  try {
    const photo = await compress(file);
    box.innerHTML = html`${picture(photo)}
      <button type="button" data-clear-photo>${icon('x',16)}${t('移除照片','Remove photo')}</button>
      <small>JPEG · ${((photo.length - 23) * .75 / 1024).toFixed(2)} KiB</small>`;
  } catch (error) {
    input.value = '';
    box.textContent = error.name === 'Error' ? error.message : t('無法讀取，請重選照片。','Cannot read this image. Try another.');
  } finally {
    input.disabled = false;
    button.disabled = Boolean(form.dataset.stale);
  }
}
