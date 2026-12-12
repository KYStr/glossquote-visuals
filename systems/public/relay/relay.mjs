import { connect, lang } from '../client.mjs';
import { t, taipei, amount, local, html } from './ui.mjs';
import { roles, header, workspace, rows } from './screens.mjs';
import { createPanel, detailPanel, itemRow, choices, panelBody } from './details.mjs';

import { routes, directory, profile, customers, exportLedger } from './service.mjs';
import { statement } from './records.mjs';
import { preview } from './photo.mjs';

const $ = selector => document.querySelector(selector);
const mast = $('#mast');
const main = $('#workspace');
const panel = $('#panel');
const toast = $('#toast');
const [role, tech, date] = location.hash.slice(1).split('/');
const validDay = value => /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);
const demo = { role:'demo', id:'demo' };
const view = {
  month: taipei().slice(0,7),
  role: Object.hasOwn(roles, role) ? role : matchMedia('(max-width: 700px)').matches ? 'field' : 'desk',
  tech, date: validDay(date) ? date : taipei(), filter:'', query:'',
};
let data, selected, origin, timer, preferred;
let saving = false;
document.title = lang === 'en' ? 'Relay · Appliance service' : '巡修 Relay · 到府維修與派工';

const jobById = id => data.jobs.find(job => job.id === id);
function notify(text) {
  clearTimeout(timer);
  toast.textContent = text;
  timer = setTimeout(() => toast.replaceChildren(), 3800);
}

function message(text) {
  if (!panel.open) return notify(text);
  const error = $('#panel-error');
  error.textContent = text;
  error.focus();
}

function render() {
  const focused = document.activeElement;
  mast.innerHTML = header(data,view);
  main.innerHTML = workspace(data,view);
  if (!panel.open && focused.id) document.getElementById(focused.id)?.focus({ preventScroll: true });
}

function changeView(patch, scroll = false) {
  if (!view.manager && patch.role === 'office') return;
  if (patch.role || patch.tech) Object.assign(view, { filter:'', query:'' });
  Object.assign(view, patch);
  history.replaceState(null, '', '#' + [view.role, view.tech, view.date].join('/'));
  render();
  if (scroll) {
    main.querySelector('h1').tabIndex = -1;
    main.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0,0);
  }
}

function show(content) {
  panel.innerHTML = content;
  if (!panel.open) {
    const element = document.activeElement;
    origin = element instanceof HTMLButtonElement ? element.outerHTML : '';
    panel.showModal();
  }
  panel.scrollTop = 0;
  $('[data-dismiss]').focus({ preventScroll: true });
  updateForm();
}

function openJob(job, tech) {
  if (!job) return message(t('工單已移除。','This order was removed.'));
  selected = job;
  show(detailPanel(data,job,view,tech));
}

function editLines() {
  const form = $('#finish');
  const items = [...form.querySelectorAll('.line-item')].map(row => {
    const [kind, name, qty, price] = [...row.querySelectorAll('input,select')].map(input => input.value);
    const valid = [...row.querySelectorAll('input[type=number]')].every(input => input.validity.valid);
    row.querySelector('output').textContent = valid ? amount(Number(qty) * Number(price)) : '—';
    return { kind, name, qty: Number(qty), price: Number(price) };
  });
  form.querySelector('[data-add]').disabled = items.length === 12;
  form.querySelectorAll('[data-remove]').forEach(button => button.disabled = items.length === 1);
  const valid = [...form.querySelectorAll('input[type=number]')].every(input => input.validity.valid);
  $('#total').textContent = valid ? amount(items.reduce((a,b) => a + b.qty * b.price,0)) : '—';
  return items;
}

function updateForm(refresh = false) {
  if ($('#finish')) editLines();
  const assign = $('#assign');
  if (!assign || assign.dataset.stale) return;
  if (refresh) {
    const { date, slot, tech } = Object.fromEntries(new FormData(assign));
    assign.querySelector('fieldset').innerHTML = choices(data,date,slot,tech);
  }
  assign.querySelector('[type=submit]').disabled = !assign.querySelector('input[type=radio]:enabled');
}

function sync(next, actor = demo) {
  const switched = view.actor && (view.actor.role !== actor?.role || view.actor.id !== actor?.id);
  if (switched && panel.open) panel.close();
  if (!['staff','owner','demo'].includes(actor?.role)) {
    data = null;
    mast.replaceChildren();
    main.innerHTML = html`<h1>${t('巡修僅供團隊成員使用','Relay is for team members only')}</h1>
      <a href="${lang === 'en' ? '/team/?system=relay&lang=en' : '/team/?system=relay'}">${t('返回團隊','Return to team')}</a>`;
    return;
  }
  if (switched) Object.assign(view,{ filter:'',query:'',role:'desk' });
  if (actor.role === 'staff' && (view.role === 'office' || (!view.actor && !role))) view.role = 'field';
  view.actor = actor;
  view.manager = actor.role !== 'staff';
  main.classList.toggle('staff',!view.manager);
  data = next;
  if (!Object.hasOwn(data.crew, view.tech)) view.tech = Object.keys(data.crew)[0];
  if (saving) return;
  render();
  if (!panel.open) return;
  if ($('#route-tech')) return showRoutes();
  if ($('#contact-query')) {
    $('#contacts').innerHTML = customers(data,$('#contact-query').value);
    return;
  }
  if (!selected) return;
  const latest = jobById(selected.id);
  if (latest?.history[0].at !== selected.history[0].at || latest.status !== selected.status) {
    if (latest && !$('#finish')) {
      openJob(latest);
      return message(t('其他頁面已更新此工單，以下為最新進度。','Updated in another tab. The latest status is shown below.'));
    }
    message(t('工單已在其他頁面更新。草稿仍在此處，請複製後重新開啟。','Order changed elsewhere. Copy your draft, then reopen the order.'));
    const form = panel.querySelector('form');
    if (form) form.dataset.stale = 'true';
    panel.querySelectorAll('button:not([data-dismiss])').forEach(button => button.disabled = true);
  } else {
    updateForm(true);
  }
}

const api = connect('relay', sync);
async function send(action, payload) {
  if (saving) return;
  if (['accept','arrive','finish'].includes(action) && jobById(payload.id)?.tech !== view.tech) {
    return message(t('請先切換至負責技師。','Switch to the assigned technician first.'));
  }
  saving = true;
  document.body.setAttribute('aria-busy','true');
  if (panel.open) $('#panel-error').replaceChildren();
  try {
    const next = await api.send(action,payload);
    data = next;
    if (action === 'reconcile') {
      render();
      notify(t('本月結案金額已核對。','Monthly total reconciled.'));
      return;
    }
    const job = action === 'create' ? data.jobs[0] : jobById(payload.id);
    const feedback = {
      create: t('已建立工單，請選擇技師','Created. Choose a technician.'),
      assign: t('已指派給 ','Assigned to ') + local(data.crew[job.tech]),
      accept: t('已接案，抵達後請確認到場','Accepted. Check in on arrival.'),
      arrive: t('已到場，請填寫工料','Checked in. Add labor and parts.'),
      finish: t('完工單已送主管核對','Report sent for review.'),
      close: t('已結案，可列印完工單','Closed. Report ready to print.'),
    };
    changeView({ date: job.date, ...(job.tech && view.role !== 'field' ? { tech: job.tech } : {}) });
    openJob(job,action === 'create' ? preferred : null);
    const result = document.createElement('div');
    result.className = 'success';
    result.setAttribute('role','status');
    result.textContent = feedback[action];
    $('#panel-error').after(result);
  } catch (error) {
    saving = false;
    sync(data,view.actor);
    message(error.message);
  } finally {
    saving = false;
    document.body.removeAttribute('aria-busy');
  }
}

panel.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
panel.addEventListener('close', () => {
  if (panel.open) return;
  selected = null;
  panel.replaceChildren();
  const button = [...document.querySelectorAll('button')].find(button => button.outerHTML === origin);
  if (button) button.focus({ preventScroll: true });
  else mast.querySelector('[aria-current=page]')?.focus({ preventScroll: true });
});

panel.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.dataset.stale) return;
  const payload = Object.fromEntries(new FormData(form));
  const id = form.dataset.id;
  if (form.id === 'create') send('create', { ...payload, urgent: payload.urgent === 'on',
    ...(form.dataset.repeat && { repeatOf:form.dataset.repeat }) });
  if (form.id === 'assign') send('assign', { ...payload, id });
  if (form.id === 'finish' && !$('#photo').disabled) {
    const photo = $('#preview img')?.getAttribute('src');
    send('finish', { id, tech: view.tech, items: editLines(), summary: payload.summary, ...(photo && { photo }) });
  }
  if (form.id === 'close' && payload.verified) send('close', { id, total: selected.total });
});

document.addEventListener('input', ({ target }) => {
  if (target.id === 'contact-query') $('#contacts').innerHTML = customers(data,target.value);
  if (target.id === 'query') {
    view.query = target.value;
    $('#rows').innerHTML = html`${rows(data,view)}`;
  }
  if (target.closest('#finish')) editLines();
});

document.addEventListener('change', ({ target }) => {
  if (target.id === 'photo') preview(target);
  if (target.id === 'route-tech') {
    view.routeTech = target.value;
    view.area = '';
    showRoutes();
    $('#route-tech').focus();
  }
  if (target.id === 'month' && view.manager) {
    if (validDay(target.value+'-01') && target.value <= taipei().slice(0,7)) view.month = target.value;
    render();
  }
  if (target.id === 'tech') changeView({ tech: target.value });
  if (target.id === 'filter') {
    view.filter = target.value;
    render();
  }
  if (target.id === 'day') {
    if (validDay(target.value)) changeView({ date: target.value });
    else target.value = view.date;
  }
  if (target.closest('#assign') && target.name !== 'tech') updateForm(true);
});

function showRoutes() {
  selected = null;
  show(panelBody(t('區域路線示意圖','District route diagram'),routes(data,view)));
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button || saving || !data) return;
  const d = button.dataset;
  if ('clearPhoto' in d) {
    $('#photo').value = '';
    $('#preview').replaceChildren();
    $('#photo').focus();
  }
  if ('map' in d) {
    view.routeTech = view.tech;
    view.area = '';
    showRoutes();
  }
  if ('area' in d) {
    view.area = d.area === view.area ? '' : d.area;
    showRoutes();
    panel.querySelector('[data-area="'+d.area+'"]')?.focus();
  }
  if ('directory' in d) {
    selected = null;
    show(panelBody(t('客戶歷程','Customers'),directory(data)));
  }
  if (d.customer) {
    const job = jobById(d.customer);
    if (!job) return;
    selected = null;
    show(panelBody(t('客戶歷次工單','Customer history'),profile(data,job)));
  }
  if (view.manager && view.role === 'office') {
    if ('export' in d) exportLedger(data,view.month);
    if ('reconcile' in d) {
      const { count,total } = statement(data,view.month);
      send('reconcile',{month:view.month,count,total});
    }
  }
  if (d.role) changeView({ role:d.role }, true);
  if (d.move) {
    const date = new Date(view.date);
    date.setUTCDate(date.getUTCDate() + Number(d.move));
    const value = date.toISOString().slice(0,10);
    if (validDay(value)) changeView({ date: value });
    main.querySelector('[data-move="' + d.move + '"]')?.focus({ preventScroll: true });
  }
  if ('today' in d) changeView({ date: taipei() });
  if ('new' in d || d.repeat) {
    selected = null;
    preferred = d.new;
    show(createPanel(data,view,d.slot));
    const form = $('#create');
    if (d.district) form.elements.area.value = d.district;
    if (d.repeat) {
      const job = jobById(d.repeat);
      form.dataset.repeat = job.id;
      for (const key of ['customer','address','area','device']) form.elements[key].value = local(job[key]);
      form.elements.customer.readOnly = form.elements.address.readOnly = true;
      for (const option of form.elements.area.options) option.disabled = option.value !== job.area;
      form.elements.issue.focus();
    }
  }
  if ('dismiss' in d) panel.close();
  if (d.job) openJob(jobById(d.job));
  if (d.field) {
    const job = jobById(d.id);
    changeView({ role:'field', tech:d.field, date: job?.date || view.date }, true);
    if (job) openJob(job);
  }
  if (view.manager && d.review) {
    changeView({ role:'office' }, true);
    openJob(jobById(d.review));
  }
  if (d.action === 'report') openJob(jobById(d.id));
  if (['accept','arrive'].includes(d.action)) send(d.action,{ id:d.id, tech:view.tech });
  if ('add' in d) {
    $('#items').insertAdjacentHTML('beforeend',itemRow());
    editLines();
    $('#items .line-item:last-child select').focus();
  }
  if ('remove' in d) {
    button.closest('.line-item').remove();
    editLines();
    $('[data-add]').focus();
  }
  if (view.manager && 'print' in d) window.print();
});
