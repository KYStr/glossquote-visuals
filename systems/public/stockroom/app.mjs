import { prepareBooks, preferredSupplier } from './books.mjs';
import { officePage, officeResults, officeCsv, accountDialog, supplierDialog } from './office.mjs';
import { connect, lang } from '../client.mjs';
import { html, icon, mount } from './ui.mjs';
import { workspace, results, csv, isFront, names, label, t, today, kg, lot, sum } from './views.mjs';
import { orderDialog, lotDialog, draft, line, pricing, quote } from './dialogs.mjs';

const root = document.querySelector('#app');
const modal = document.querySelector('#detail');
const note = document.querySelector('#notice');
const find = selector => document.querySelector(selector);
let state, page, dialog, timer, actor;
const manager = () => ['owner', 'demo'].includes(actor?.role);
const office = () => page === 'suppliers' || (page === 'finance' && manager());
let query = '', filter = '', tab = 'stock', busy = false;
document.title = lang === 'en' ? 'Stockroom | Coffee inventory' : '合庫 Stockroom｜咖啡豆進銷存';

function notify(message) {
  clearTimeout(timer);
  mount(note, html`${icon('check', 18)}${message}`);
  timer = setTimeout(() => note.replaceChildren(), 3800);
}

function render() {
  const focus = document.activeElement;
  const cursor = focus.id === 'q' ? [focus.selectionStart, focus.selectionEnd] : null;
  mount(root, workspace(state, page, filter, query, tab, actor.role, officePage(state, page, filter, query, manager())));
  if (cursor) {
    find('#q')?.focus({ preventScroll: true });
    find('#q')?.setSelectionRange(...cursor);
  }
}

function route() {
  const [name, status] = location.hash.slice(1).split('/');
  page = Object.hasOwn(names, name) && (name !== 'finance' || manager()) ? name : 'home';
  filter = ['stock/short', 'sales/pending', 'purchases/open'].includes(name + '/' + status) ? status : '';
  query = '';
}
function navigate(target, search = '') {
  history.pushState(null, '', '#' + target);
  route();
  query = search;
  render();
  window.scrollTo(0, 0);
  find('h1').focus({ preventScroll: true });
}
function closeDialog() {
  dialog = undefined;
  modal.close();
  if (document.activeElement === document.body) find('h1')?.focus({ preventScroll: true });
}
function show(action, id = '', origin = '', supplier = '') {
  if (!state || (!manager() && ['account', 'supplier'].includes(action))) return;
  const form = action === 'sale' || action === 'purchase';
  dialog = { action, id, origin, form, fixed: !!supplier };
  const content = action === 'account' ? accountDialog(state, id)
    : action === 'supplier' ? supplierDialog(state, id)
    : form ? draft(state, action, id, origin, supplier)
    : action === 'lot' ? lotDialog(state, id) : orderDialog(state, id, page, origin);
  mount(modal, content);
  if (form) updateQuote();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  const first = form ? find('#draft input[name="customer"]') || find('#draft select') : find('#supplier-form input[name=name]') || find('.dialog-top button');
  first.focus({ preventScroll: true });
}
const items = () => Array.from(modal.querySelectorAll('.line'), row => ({
  lot: row.querySelector('select').value, qty: row.querySelector('input').valueAsNumber,
}));
function updateQuote() {
  const lines = items();
  const sale = dialog.action === 'sale';
  const supplier = state.suppliers.find(v => v.id === find('#draft [name=supplier]')?.value);
  modal.querySelectorAll('.info').forEach((info, i) => mount(info, pricing(state, lines[i], sale, supplier)));
  if (sale) find('[data-action="add"]').disabled = lines.length === state.lots.length;
  mount(find('#quote'), quote(state, lines, sale));
}
function refreshDialog() {
  if (!dialog || !state) return;
  if (dialog.form) {
    const select = find('#draft select[name=supplier]');
    if (select) {
      const selected = select.value;
      select.replaceChildren(new Option(t('請選擇供應商', 'Select supplier'), ''),
        ...state.suppliers.filter(v => v.active).map(v => new Option(label(v.name) + ' · ' + v.id, v.id)));
      select.value = selected;
    }
    updateQuote();
  } else if (dialog.action === 'supplier' || dialog.action === 'account') {
    // Leave typed values intact. A stale balance or version must never post
    // against a refreshed account, even if the browser has a newer API version.
    const {id, action} = dialog;
    const account = action === 'account';
    const row = (account ? state.accounts : state.suppliers).find(v => v.id === id);
    const expected = find(account ? '[name=expectedPaid]' : '[name=revision]');
    if (expected && Number(expected.value) !== (account ? row?.paid : row?.revision)) {
      find('#error').textContent = t('資料已變更，請重新開啟核對。', 'This record changed. Reopen it to review.');
      modal.querySelector('[type=submit]').disabled = true;
    }
  } else show(dialog.action, dialog.id, dialog.origin);
}
const api = connect('stockroom', (next, user = {role:'demo', id:'demo'}) => {
  if (!actor || actor.role !== user?.role || actor.id !== user?.id) {
    actor = user ?? { role:'blocked' };
    if (modal.open) closeDialog();
    modal.replaceChildren();
    note.replaceChildren();
    route();
  }
  if (!manager() && actor.role !== 'staff') {
    state = undefined;
    mount(root, html`<main><h1>Stockroom</h1><p>${t('合庫僅供團隊成員使用。', 'Stockroom is for team members only.')}</p>
      <a class="text" href="${t('/team/?system=stockroom','/team/?system=stockroom&lang=en')}">${t('返回團隊入口','Back to team')}</a></main>`);
    return;
  }
  state = prepareBooks(structuredClone(next), manager());
  if (!manager()) {
    delete state.accounts;
    delete state.payments;
  }
  render();
  if (!busy) refreshDialog();
});
window.addEventListener('hashchange', () => {
  if (!state) return;
  closeDialog();
  route();
  render();
  window.scrollTo(0, 0);
  find('h1').focus({ preventScroll: true });
});

async function save(action, payload) {
  if (busy) return;
  busy = true;
  const { origin } = dialog;
  modal.inert = true;
  modal.setAttribute('aria-busy', 'true');
  try {
    const identity = actor;
    const next = await api.send(action, payload);
    if (identity !== actor || !state) return;
    if (['addSupplier','editSupplier'].includes(action)) {
      closeDialog();
      navigate('suppliers');
      notify(t('供應商名冊已更新', 'Supplier saved'));
      return;
    }
    if (action === 'settle') {
      modal.inert = false;
      show('account', payload.id);
      notify(next.payments.at(-1).id + ' · ' + t('已登記收付', 'Payment recorded'));
      return;
    }
    const sale = action === 'sale' || action === 'ship';
    const rows = sale ? next.sales : next.purchases;
    const o = payload.id ? rows.find(order => order.id === payload.id) : rows.at(-1);
    if (action === 'sale') navigate(isFront(page) ? 'orders' : 'sales');
    if (action === 'purchase') navigate('purchases');
    const messages = {
      sale: t('銷貨單已建立', 'Sale created'), purchase: t('採購單已建立', 'Purchase created'),
      ship: t('已出貨', 'Shipped') + ' · ' + kg(o.items ? sum(o.items, 'qty') : 0),
      receive: t('已入庫', 'Received') + ' · ' + kg(o.qty ?? 0),
    };
    modal.inert = false;
    show('detail', o.id, origin);
    notify(o.id + ' · ' + messages[action]);
  } catch (error) {
    modal.inert = false;
    refreshDialog();
    const alert = find('#error');
    if (alert) {
      alert.textContent = error.message;
      alert.scrollIntoView({ block: 'nearest' });
    } else notify(error.message);
  } finally {
    busy = false;
    modal.inert = false;
    modal.removeAttribute('aria-busy');
  }
}

modal.addEventListener('cancel', event => {
  event.preventDefault();
  if (!busy) closeDialog();
});
modal.addEventListener('input', event => {
  if (!dialog?.form) return;
  if (event.target.name === 'supplier') dialog.fixed = true;
  if (dialog.action === 'purchase' && !dialog.fixed && event.target.name === 'lot') {
    find('#draft [name=supplier]').value = preferredSupplier(state, lot(state, event.target.value)).id;
  }
  find('#error').textContent = '';
  updateQuote();
});
modal.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.target);
  if (!dialog) return;
  if (dialog.action === 'supplier' && manager()) {
    const body = { name: data.get('name'), contact: data.get('contact'), terms: Number(data.get('terms')) };
    return dialog.id ? save('editSupplier', { ...body, id: dialog.id, revision: Number(data.get('revision')), active: data.get('active') === 'yes' })
      : save('addSupplier', body);
  }
  if (dialog.action === 'account' && manager()) {
    return save('settle', { id: dialog.id, amount: Number(data.get('amount')), method: data.get('method'), expectedPaid: Number(data.get('expectedPaid')) });
  }
  const due = data.get('due');
  if (dialog.action === 'sale') {
    const customer = data.get('customer').trim();
    const known = state.customers.find(c => label(c) === customer);
    save('sale', { customer: known?.[0] ?? customer, due, items: items() });
  } else if (dialog.action === 'purchase') save('purchase', { ...items()[0], due, supplier: data.get('supplier') });
});

function download(journal = false) {
  const data = office() ? officeCsv(state, page, filter, query, journal) : csv(state, page, filter, query);
  if (!data) return notify(t('沒有符合條件的紀錄可匯出', 'No matching records to export'));
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
  link.download = 'stockroom-' + (journal ? 'journal' : page) + '-' + today() + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
root.addEventListener('input', event => {
  if (event.target.id === 'q') query = event.target.value;
  if (event.target.id === 'filter') filter = event.target.value;
  mount(find('#results'), office() ? officeResults(state, page, filter, query, manager()) : results(state, page, filter, query));
});
document.addEventListener('click', event => {
  if (busy) return;
  const target = event.target.closest('[data-action]');
  if (!target || !state) return;
  const { action, id, origin } = target.dataset;
  switch (action) {
    case 'tab':
      tab = id;
      find('.dashboard').dataset.tab = tab;
      root.querySelectorAll('.work-tabs button').forEach(btn => btn.setAttribute('aria-pressed', btn === target));
      break;
    case 'add': {
      const used = items().map(item => item.lot);
      const next = state.lots.find(l => !used.includes(l.id));
      if (!next) return;
      const holder = document.createElement('div');
      mount(holder, line(state, next.id, 1, true));
      const row = holder.firstElementChild;
      find('#lines').append(row);
      row.querySelector('select').focus();
      updateQuote();
      break;
    }
    case 'remove':
      target.closest('.line').remove();
      updateQuote();
      find('[data-action="add"]').focus();
      break;
    case 'history':
      closeDialog();
      navigate('moves', id);
      break;
    case 'warehouse':
      navigate('sales');
      show('detail', id);
      break;
    case 'buyFrom': show('purchase', '', '', id); break;
    case 'supplierOrders': navigate('purchases', id); break;
    case 'journal': if (page === 'finance' && manager()) download(true); break;
    case 'account':
    case 'supplier':
    case 'detail':
    case 'sale':
    case 'purchase':
    case 'lot': show(action, id, origin); break;
    case 'ship':
    case 'receive': save(action, { id }); break;
    case 'close': closeDialog(); break;
    case 'export': download(); break;
  }
});
