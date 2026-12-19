import { html, icon } from './ui.mjs';
import { t, label, money, stamp, today, alias, sum, encodeCsv } from './views.mjs';

const ar = t('應收', 'Receivable'), ap = t('應付', 'Payable');
const method = { transfer: t('轉帳', 'Transfer'), cash: t('現金', 'Cash'), check: t('支票', 'Check') };
const balance = t('未結金額', 'Outstanding');
const paid = t('已收付', 'Applied');
const settled = t('已結清', 'Settled');
const active = t('啟用中', 'Active'), inactive = t('已停用', 'Inactive');
const pending = t('未結清', 'Open');
const kind = a => a.kind === 'ar' ? ar : ap;
const phase = a => !a.balance ? settled : a.due < today() ? t('逾期', 'Overdue') : a.paid ? t('部分核銷', 'Partial') : pending;
const record = a => a.kind === 'ar' ? t('登記收款', 'Record receipt') : t('登記付款', 'Record payment');
const due = t('到期日', 'Due date');
const total = t('單據金額', 'Order total');
const heading = title => html`<div class="dialog-top"><h2 id="dialog-title">${title}</h2>
  <button type="button" data-action="close" aria-label="${t('關閉','Close')}">${icon('close', 22)}</button></div>`;
const pair = (name, value) => html`<div class="pair"><span>${name}</span><strong>${value}</strong></div>`;
const beginPurchase = id => html`<button type="button" class="outline" data-action="buyFrom" data-id="${id}">${icon('plus',16)}${t('開採購單', 'New purchase')}</button>`;
const customer = (s, a) => a.kind === 'ar'
  ? alias(s, s.sales.find(o => o.id === a.id).customer)
  : label(s.purchases.find(o => o.id === a.id).vendor);

function list(s, page, filter, query) {
  const match = (...fields) => fields.flat().join(' ').toLowerCase().includes(query.trim().toLowerCase());
  if (page === 'suppliers') {
    return s.suppliers.filter(v => (!filter || v.active === (filter === 'active')) && match(v.name, v.id, v.contact));
  }
  return s.accounts.filter(a => (!filter || filter === a.kind || (filter === 'open' && a.balance)
    || (filter === 'paid' && !a.balance) || (filter === 'late' && a.balance && a.due < today()))
    && match(a.id, customer(s, a), a.due, s.payments.filter(p => p.ref === a.id).map(p => p.id))).reverse();
}

function summary(s) {
  const receivables = s.accounts.filter(a => a.kind === 'ar');
  const payables = s.accounts.filter(a => a.kind === 'ap');
  const income = sum(receivables, 'paid'), spent = sum(payables, 'paid');
  const metric = (name, value) => html`<div><span>${name}</span><b>${money(value)}</b></div>`;
  return html`<section class="panel totals">
    ${metric(t('應收未收', 'Receivables due'), sum(receivables, 'balance'))}
    ${metric(t('應付未付', 'Payables due'), sum(payables, 'balance'))}
    ${metric(t('累計實收', 'Cash received'), income)}
    ${metric(t('累計實付', 'Cash paid'), spent)}
    <div class="net"><span>${t('收支淨額', 'Net cash')}</span><b>${income < spent ? '−' : ''}${money(Math.abs(income-spent))}</b></div>
  </section>`;
}

export function officePage(s, page, filter, query, manager) {
  if (page !== 'suppliers' && !(page === 'finance' && manager)) return;
  const directory = page === 'suppliers';
  const options = directory ? { active, inactive } : { open: pending, ar, ap, paid: settled, late: t('已逾期', 'Overdue') };
  const placeholder = directory ? t('名稱、編號或聯絡別名', 'Name, ID or contact') : t('單號、往來對象或收付編號', 'Order, account or payment');
  const actions = directory ? manager ? html`<button class="primary" data-action="supplier">${icon('plus')}${t('新增供應商', 'Add supplier')}</button>` : ''
    : html`<button class="primary" data-action="journal">${icon('download',17)}${t('匯出收付明細', 'Cash journal')}</button>`;
  const body = html`${directory ? '' : summary(s)}
    <section class="panel records">
      <div class="toolbar">
        <label class="search">${icon('search',18)}<input type="search" id="q" maxlength="100" value="${query}" placeholder="${placeholder}" aria-label="${placeholder}"></label>
        <select id="filter" aria-label="${t('篩選狀態', 'Filter by status')}">
          <option value="">${t('全部狀態', 'All statuses')}</option>
          ${Object.entries(options).map(([k, v]) => html`<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`)}
        </select>
      </div>
      <div id="results">${officeResults(s, page, filter, query, manager)}</div>
    </section>
    <p class="office-note">${directory ? t('停用後不可再開新單，既有採購單保留原名稱與帳期。', 'Inactive suppliers keep their previous orders and terms.')
      : t('上方為全部帳款。兩種匯出都依下方篩選結果。收付僅為試用紀錄，不會轉帳。', 'Totals cover all accounts. Both exports use the filtered list. Recording a payment does not transfer funds.')}</p>`;
  return { body, actions };
}
export function officeResults(s, page, filter, query, manager) {
  const rows = list(s, page, filter, query);
  if (!rows.length) return html`<div class="empty">${t('查無符合資料', 'No matching records')}</div>`;
  if (page === 'suppliers') return rows.map(v => {
    const orders = s.purchases.filter(p => p.supplier === v.id);
    return html`<article class="vendor-row">
      <div><strong>${label(v.name)}</strong><small>${v.id} · ${v.contact || t('未設聯絡別名', 'No contact')}</small></div>
      <div>${manager ? html`${t('帳期 ', 'Terms ')}${v.terms}${t(' 天', ' days')}` : ''}
        <button class="text" data-action="supplierOrders" data-id="${v.id}">${orders.length} ${t('張採購單', orders.length === 1 ? 'purchase' : 'purchases')} ${icon('right',14)}</button></div>
      <span class="badge ${v.active ? 'ready' : ''}">${v.active ? active : inactive}</span>
      <div class="vendor-actions">${manager ? html`<button class="outline" data-action="supplier" data-id="${v.id}">${t('編輯', 'Edit')}</button>` : ''}
        ${v.active ? beginPurchase(v.id) : ''}</div></article>`;
  });
  return html`<table class="books">
    <thead><tr>${[t('往來對象 / 單號','Account / Ref'), t('類別', 'Type'), due, total, paid, balance, t('狀態', 'Status'), ''].map(x => html`<th>${x}</th>`)}</tr></thead>
    <tbody>${rows.map(a => html`<tr data-action="account" data-id="${a.id}">
      <td><button class="open-row" data-action="account" data-id="${a.id}"><span>${customer(s,a)}<small>${a.id}</small></span></button></td>
      <td>${kind(a)}</td><td data-label="${due}">${a.due}</td>
      <td data-label="${total}">${money(a.total)}</td><td data-label="${paid}">${money(a.paid)}</td>
      <td data-label="${balance}" class="${a.balance ? 'unpaid' : ''}"><strong>${money(a.balance)}</strong></td>
      <td class="flag"><span class="badge ${a.balance ? 'short' : 'ready'}">${phase(a)}</span></td>
      <td class="next">${icon('right',16)}</td>
    </tr>`)}</tbody></table>`;
}

export function supplierDialog(s, id) {
  const v = s.suppliers.find(entry => entry.id === id);
  const edit = !!v;
  const title = edit ? t('編輯供應商', 'Edit supplier') + ' · ' + id : t('新增供應商', 'Add supplier');
  return html`${heading(title)}
    <form id="supplier-form">
      <div class="dialog-body">
        <label>${t('供應商名稱', 'Supplier name')}<input name="name" required maxlength="48" value="${edit ? label(v.name) : ''}" placeholder="${t('使用虛構名稱', 'Use a fictional name')}"></label>
        <label>${t('聯絡別名', 'Contact alias')}<input name="contact" maxlength="48" value="${v?.contact}"></label>
        <label>${t('入庫後帳期（天）', 'Days from receipt')}<input type="number" min="0" max="180" required step="1" name="terms" value="${v?.terms ?? 30}"></label>
        ${edit ? html`<input type="hidden" name="revision" value="${v.revision}">
          <label>${t('接單狀態', 'Order status')}<select name="active">
            <option value="yes" ${v.active ? 'selected' : ''}>${active}</option><option value="no" ${v.active ? '' : 'selected'}>${inactive}</option>
          </select></label>` : ''}
        <p>${t('限新開採購單。帳期設為 0 表示入庫當日到期。', 'Applies to new orders. Set 0 days for payment on receipt.')}</p>
      </div>
      <div role="alert" id="error"></div>
      <div class="dialog-bottom"><button type="button" data-action="close" class="outline">${t('取消', 'Cancel')}</button>
        <button type="submit" class="primary">${t('儲存供應商', 'Save supplier')}</button></div>
    </form>`;
}

export function accountDialog(s, id) {
  const a = s.accounts.find(x => x.id === id);
  if (!a) return html`${heading(t('查無帳款', 'Account not found'))}`;
  const payments = s.payments.filter(p => p.ref === id).reverse();
  return html`${heading(kind(a) + ' · ' + id)}
    <form id="account-form">
      <div class="dialog-body">
        <div class="pair"><h3>${customer(s,a)}</h3><button type="button" class="text" data-action="detail" data-id="${id}">${t('查看原單', 'View order')} ${icon('right',16)}</button></div>
        <div class="stats">${pair(due,a.due)}${pair(total,money(a.total))}${pair(paid,money(a.paid))}${pair(balance,money(a.balance))}</div>
        ${a.balance ? html`<input type="hidden" name="expectedPaid" value="${a.paid}">
          <label>${a.kind === 'ar' ? t('本次收款', 'Amount received') : t('本次付款', 'Amount paid')} (NT$)
            <input name="amount" type="number" inputmode="numeric" min="1" step="1" max="${a.balance}" value="${a.balance}" required></label>
          <label>${t('收付方式', 'Method')}<select name="method">${Object.entries(method).map(([k,v]) => html`<option value="${k}">${v}</option>`)}</select></label>
          <p>${t('可分次核銷。僅登記已發生的收付，不會轉帳。', 'Record all or part of a payment already made. No funds are transferred.')}</p>`
          : html`<strong class="positive">${icon('check')} ${settled}</strong>`}
        ${payments.length ? html`<h3>${t('收付紀錄','Payment history')}</h3>${payments.map(p => html`<div class="pair transfer"><span>${p.id} · ${method[p.method]}<small>${stamp(p.at)}</small></span><strong>${money(p.amount)}</strong></div>`)}` : ''}
      </div>
      <div role="alert" id="error"></div>
      <div class="dialog-bottom"><button class="outline" type="button" data-action="close">${t('關閉','Close')}</button>
        ${a.balance ? html`<button type="submit" class="primary">${record(a)}</button>` : ''}</div>
    </form>`;
}

export function officeCsv(s, page, filter, query, journal) {
  const rows = list(s, page, filter, query);
  if (!rows.length) return '';
  if (page === 'suppliers') {
    const manager = !!s.accounts;
    return encodeCsv([['ID', t('供應商','Supplier'), t('聯絡別名', 'Contact'), t('狀態','Status'), ...(manager ? [t('帳期（天）','Days')] : [])],
      ...rows.map(v => [v.id, label(v.name), v.contact, v.active ? active : inactive, ...(manager ? [v.terms] : [])])]);
  }
  const headers = [t('單號', 'Order'), t('類別', 'Type'), t('往來對象', 'Account')];
  const columns = a => [a.id, kind(a), customer(s, a)];
  if (!journal) return encodeCsv([[...headers, t('立帳時間','Posted'), due, total, paid, balance, t('狀態', 'Status')],
    ...rows.map(a => [...columns(a), stamp(a.at), a.due, a.total, a.paid, a.balance, phase(a)])]);
  const accounts = new Map(rows.map(a => [a.id, a]));
  const payments = s.payments.filter(p => accounts.has(p.ref));
  if (!payments.length) return '';
  return encodeCsv([[t('收付編號', 'Entry'), t('台北時間', 'Taipei time'), ...headers, t('方式', 'Method'), t('收入 TWD', 'Received TWD'), t('支出 TWD', 'Paid TWD')],
    ...payments.map(p => {
      const a = accounts.get(p.ref);
      return [p.id, stamp(p.at), ...columns(a), method[p.method], a.kind === 'ar' ? p.amount : 0, a.kind === 'ap' ? p.amount : 0];
    })]);
}
