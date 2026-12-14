const locationUrl = new URL(location.href);
const visual = /^\/(zh-hant|en)\/works\//.test(locationUrl.pathname);
export const lang = (visual ? locationUrl.pathname.startsWith('/en/') : locationUrl.searchParams.get('lang') === 'en') ? 'en' : 'zh-Hant';
const en = lang === 'en';
const choose = (zh, english) => en ? english : zh;
document.documentElement.lang = lang;
const gallery = visual ? (en ? '/en/' : '/zh-hant/') : (en ? '/?lang=en' : '/');
const counterpart = visual ? locationUrl.pathname.replace(/^\/(?:en|zh-hant)\//,en ? '/zh-hant/' : '/en/') : null;
if (visual) {
  document.addEventListener('DOMContentLoaded',() => {
    for (const link of document.links) {
      if (link.matches('[data-portfolio],.portfolio,.back,#portfolio') || ['/', '/?lang=en'].includes(link.getAttribute('href'))) link.href = gallery;
      else if (link.matches('[hreflang],#language,.locale,a.language,[data-language]') || ['?lang=en','./'].includes(link.getAttribute('href'))) link.href = counterpart;
    }
  },{once:true});
}
if (document.querySelector('canvas[data-art]:not([data-self-rendered])')) {
  import('./brand-light.mjs').then(({ light }) => light()).catch(() => {
    document.querySelector('canvas[data-art]').dataset.status = 'fallback';
  });
}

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
      [hidden]{display:none!important} .team{font-weight:700;color:#204ab1}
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
      <a href="${gallery}">${visual ? choose('全部作品','All projects') : choose('全部系統','All systems')}</a>
      <a class="team"></a>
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
  shadow.querySelector('.language').href = counterpart || other.href;
  document.body.append(host);
  const dialog = shadow.querySelector('dialog');
  shadow.querySelector('.cancel').onclick = () => dialog.close();
  shadow.querySelector('.reset').onclick = () => dialog.showModal();
  return { dialog, team:shadow.querySelector('.team'), summary:shadow.querySelector('footer span'),
    reset:shadow.querySelector('.reset'), confirm:shadow.querySelector('.confirm'), notice:shadow.querySelector('[role=alert]') };
}

const offline = choose('暫時無法連線，請檢查連線並重試。','Connection lost. Check your connection and retry.');
async function request(endpoint, options) {
  let response, data;
  try {
    response = await fetch(endpoint, { ...options, cache:'no-store', signal:AbortSignal.timeout(12000) });
    if (response.status === 304) return null;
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
  return {...data, etag:response.headers.get('etag')};
}

export function connect(slug, render) {
  const endpoint = '/api/' + encodeURIComponent(slug);
  const controls = makeControls();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gq-demo-' + slug) : null;
  const teamUrl = '/team/?system=' + slug + (en ? '&lang=en' : '');
  const accountChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gq-account') : null;
  let actor, etag;
  let version = -1;
  let timer;
  function clearDrafts() {
    try {
      Object.keys(sessionStorage).filter(key => /^(ember[.:]|proof:|gq-actor)/.test(key))
        .forEach(key => sessionStorage.removeItem(key));
    } catch { /* no session storage available */ }
  }
  function switchAccount() {
    clearDrafts();
    location.reload();
  }
  if (accountChannel) accountChannel.onmessage = switchAccount;
  function configure(user) {
    actor = user;
    try {
      const stored = sessionStorage.getItem('gq-actor');
      if (stored && stored !== user.id) clearDrafts();
      sessionStorage.setItem('gq-actor', user.id);
    } catch { /* storage blocked */ }
    const demo = user.role === 'demo';
    controls.team.href = teamUrl;
    controls.team.textContent = demo ? choose('建立團隊・跨裝置試用','Try with your team') : choose('管理帳號','My account');
    if (!demo) {
      const role = {owner:choose('負責人','Owner'),staff:choose('同事','Staff'),guest:choose('顧客','Guest')};
      controls.summary.textContent = role[user.role] + choose(' · 團隊同步中，請勿填入真實個資。',' · Team sync on. Use fictional data only.');
      controls.reset.hidden = user.role !== 'owner';
      if (user.role === 'owner') {
        controls.reset.textContent = choose('重設團隊案例','Reset team demo');
        controls.dialog.querySelector('p').textContent = choose('所有成員的業務紀錄都會恢復成示範資料，無法復原。帳號會保留。','This permanently resets business records for every member. Accounts stay active.');
      }
      timer = setInterval(() => { if (!document.hidden && !sending && !pending) sync(); }, 3000);
    }
  }
  let current;
  let sending = false;
  let pending = false;
  let needsSync = false;
  function accept(data) {
    if (!data) { controls.notice.replaceChildren(); return current; }
    const next = data.actor || {id:'demo',role:'demo'};
    if (actor && next.id !== actor.id) return switchAccount();
    if (!actor) configure(next);
    etag = data.etag;
    if (data.version !== version) {
      current = data.state;
      version = data.version;
      render(current, actor);
    }
    controls.notice.replaceChildren();
    return current;
  }
  function showError(error) {
    if (error.status === 401 || error.status === 403) {
      clearInterval(timer);
      clearDrafts();
      location.replace(teamUrl + '#login');
      return;
    }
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
      const data = await request(endpoint, etag ? {headers:{'If-None-Match':etag}} : {});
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
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });

  async function send(action, payload = {}) {
    if (version === -1) await ready;
    if (sending) throw new Error(choose('上一筆仍在處理，請稍候。','Please wait for the current operation.'));
    sending = true;
    try {
      const data = await request(endpoint, {
        method:'POST', headers:{'Content-Type':'application/json','X-GQ-Actor':actor.id},
        body:JSON.stringify({ version, action, payload })
      });
      channel?.postMessage(data.version);
      return accept(data);
    } catch (error) {
      if (error.status === 401) showError(error);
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
