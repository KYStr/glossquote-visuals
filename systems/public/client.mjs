const locationUrl = new URL(location.href);
export const lang = locationUrl.searchParams.get('lang') === 'en' ? 'en' : 'zh-Hant';
const en = lang === 'en';
const choose = (zh, english) => en ? english : zh;
document.documentElement.lang = lang;

function makeControls() {
  const host = document.createElement('gq-demo');
  const shadow = host.attachShadow({mode: 'open'});
  const other = new URL(location.href);
  if (en) other.searchParams.delete('lang');
  else other.searchParams.set('lang','en');
  shadow.innerHTML = `
    <style>
      :host { display:block; width:100%; clear:both; grid-column:1/-1; color-scheme:light; }
      footer,dialog { font: 500 14px/1.6 system-ui,"Microsoft JhengHei",sans-serif; color:#20262b; text-align:left; }
      footer { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:0 22px;
        padding:16px 16px calc(16px + env(safe-area-inset-bottom)); background:#f5f5f2; border-top:1px solid #dbdcd8; }
      a,button { box-sizing:border-box; background:none; font:inherit; color:inherit; min-height:44px; padding:8px 4px;
        border:0; text-decoration:underline; text-underline-offset:4px; cursor:pointer; }
      a:focus-visible,button:focus-visible {outline:3px solid #186ae7; outline-offset:2px}
      dialog { max-width:min(360px, 76vw); padding:24px; border:0; border-radius:18px; background:white; }
      dialog::backdrop { background:#06112480; }
      h2 { margin:0; font-size:20px; }
      .controls { display:flex; justify-content:end; gap:18px; }
      .confirm { background:#182221; color:#fff; padding:0 14px; border-radius:8px; text-decoration:none; }
      [role=alert]:not(:empty) { position:fixed; top:12px; left:50%; transform:translateX(-50%); z-index:99999;
        background:#fff5e2; color:#68260d; padding:12px 18px; font:16px/1.6 system-ui; box-shadow:0 4px 18px #14161421; width:max-content; max-width:83vw; }
      @media(max-width:700px) {footer{padding-bottom:calc(90px + env(safe-area-inset-bottom))} span{width:100%;text-align:center}}
      @media print { :host {display:none} }
    </style>
    <footer>
      <span>${choose('試用資料僅供此瀏覽器使用，保留最多 7 天。','This browser’s demo data lasts up to 7 days.')}</span>
      <a href="${en?'/?lang=en':'/'}">${choose('全部系統','All systems')}</a>
      <a class="language" lang="${en?'zh-Hant':'en'}">${choose('English','繁體中文')}</a>
      <button class="reset">${choose('重設試用資料','Reset demo')}</button>
    </footer>
    <dialog aria-labelledby="question">
      <h2 id="question">${choose('回到最初的示範資料？','Restore the original demo?')}</h2>
      <p>${choose('你在這個系統的試用紀錄會清除。其他作品的資料會保留。','Your changes in this system will be cleared. Other demos will keep their data.')}</p>
      <div class="controls"><button class="cancel" autofocus>${choose('取消','Cancel')}</button>
      <button class="confirm">${choose('確認重設','Reset data')}</button></div>
    </dialog>
    <div role="alert"></div>`;
  shadow.querySelector('.language').href = other.href;
  document.body.append(host);
  const dialog = shadow.querySelector('dialog');
  shadow.querySelector('.cancel').onclick = () => dialog.close();
  shadow.querySelector('.reset').onclick = () => dialog.showModal();
  return { dialog, confirm:shadow.querySelector('.confirm'), notice:shadow.querySelector('[role=alert]') };
}

const offline = choose('暫時無法連線，請檢查連線並重試。','Connection lost. Check your connection and retry.');
async function request(endpoint, options) {
  let response, data;
  try {
    response = await fetch(endpoint, { ...options, cache:'no-store', signal:AbortSignal.timeout(12000) });
    data = await response.json();
  } catch {
    throw new Error(offline);
  }
  if (!response.ok) {
    const messages = (data.error || offline).split(/ \| | \/ /);
    const error = new Error(messages[en ? 1 : 0] || messages[0]);
    error.status = response.status;
    throw error;
  }
  return data;
}

export function connect(slug, render) {
  const endpoint = '/api/' + encodeURIComponent(slug);
  const controls = makeControls();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gq-demo-' + slug) : null;
  let version = -1;
  let current;
  let sending = false;
  let pending = false;
  let needsSync = false;
  function accept(data) {
    if (data.version !== version) {
      current = data.state;
      version = data.version;
      render(current);
    }
    controls.notice.replaceChildren();
    return current;
  }
  function showError(error) {
    const retry = document.createElement('button');
    retry.textContent = choose('重新載入','Reload');
    retry.onclick = () => location.reload();
    controls.notice.replaceChildren(error.message + ' ',retry);
  }
  async function refresh() {
    if (sending || pending) {
      needsSync = true;
      return current;
    }
    needsSync = false;
    pending = true;
    const previous = version;
    try {
      const data = await request(endpoint);
      if (previous !== version || sending) return current;
      return accept(data);
    } finally {
      pending = false;
      if (needsSync && !sending) queueMicrotask(sync);
    }
  }
  const ready = refresh();
  ready.catch(showError);
  const sync = () => refresh().catch(showError);
  if (channel) channel.onmessage = sync;
  window.addEventListener('focus', sync);
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  window.addEventListener('online', sync);

  async function send(action, payload = {}) {
    if (version === -1) await ready;
    if (sending) throw new Error(choose('上一筆仍在處理，請稍候。','Please wait for the current operation.'));
    sending = true;
    try {
      const data = await request(endpoint, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ version, action, payload })
      });
      channel?.postMessage(data.version);
      return accept(data);
    } catch (error) {
      if (error.status === 409) {
        accept(await request(endpoint));
        throw new Error(choose('資料已更新，請核對最新內容再操作。','Data changed. Review the updated details before retrying.'));
      }
      throw error;
    } finally {
      sending = false;
      if (needsSync && !pending) queueMicrotask(sync);
    }
  }
  controls.confirm.onclick = async () => {
    controls.confirm.disabled = true;
    try {
      await send('__reset');
      location.reload();
    } catch (error) {
      controls.dialog.close();
      controls.confirm.disabled = false;
      showError(error);
    }
  };
  return {ready,send,refresh};
}
