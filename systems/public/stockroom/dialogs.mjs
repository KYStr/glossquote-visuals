import { preferredSupplier } from './books.mjs';
import { html, icon } from './ui.mjs';
import { t, label, money, kg, stamp, today, lot, alias, product, badge, stockBadge, totalKg, sum, isFront } from './views.mjs';

export const orderById = (s, id) => [...s.sales, ...s.purchases].find(o => o.id === id);
const pair = (name, value) => html`<div class="pair"><span>${name}</span><strong>${value}</strong></div>`;
const head = title => html`<div class="dialog-top"><h2 id="dialog-title">${title}</h2>
  <button data-action="close" aria-label="${t('關閉', 'Close')}">${icon('close', 22)}</button></div>`;
const warning = text => html`<div class="warning">${icon('alert', 17)}<span>${text}</span></div>`;
const errors = html`<div role="alert" id="error"></div>`;
const close = html`<button class="outline" data-action="close" type="button">${t('關閉', 'Close')}</button>`;
const backOrder = id => html`<button type="button" class="outline" data-action="detail" data-id="${id}">${icon('back', 16)}${t('回到 ', 'Back to ')}${id}</button>`;
const purchaseLink = (l, origin = '') => html`<button type="button" class="outline" data-action="purchase" data-id="${l.id}" data-origin="${origin}">${icon('plus', 16)}${t('開採購單補貨', 'Replenish')}</button>`;
const incomingLinks = (s, l, origin = '') => s.purchases.filter(p => p.lot === l.id && p.status === 'open').map(p =>
  html`<button class="text" data-action="detail" data-id="${p.id}" data-origin="${origin}">${t('前往入庫', 'Receive')} ${p.id} · ${kg(p.qty)} ${icon('arrow', 16)}</button>`);

export function lotDialog(s, id) {
  const l = lot(s, id);
  const refs = s.sales.filter(o => !o.closed && o.items.some(i => i.lot === id));
  return html`${head(t('批次明細', 'Batch details') + ' · ' + id)}
    <div class="dialog-body">
      <div class="pair">${product(l)}${stockBadge(l)}</div>
      <div class="stats">
        ${pair(t('現有量', 'On hand'), kg(l.onHand))}${pair(t('訂單保留', 'Reserved'), kg(l.reserved))}
        ${pair(t('可用量', 'Available'), kg(l.available))}${pair(t('安全量', 'Safety stock'), kg(l.safety))}
        ${pair(t('訂單缺口', 'Shortage'), kg(l.short))}${pair(t('在途量', 'Inbound'), kg(l.incoming))}
      </div>
      ${pair(t('供應商', 'Supplier'), label(l.vendor))}
      ${pair(t('採購 / 售價', 'Cost / Price'), money(l.cost) + ' / ' + money(l.price))}
      ${incomingLinks(s, l)}
      ${refs.length ? html`<h3>${t('相關待出貨訂單', 'Pending sales')}</h3>${refs.map(o => html`<button class="link-row" data-action="detail" data-id="${o.id}">
        ${o.id} · ${alias(s, o.customer)} · ${kg(o.items.find(i => i.lot === id).qty)} ${icon('right', 15)}</button>`)}` : ''}
      <button class="text" data-action="history" data-id="${id}">${t('查看批次異動', 'Batch history')}${icon('arrow', 16)}</button>
    </div>
    <div class="dialog-bottom">${purchaseLink(l)}<button class="primary" data-action="sale" data-id="${l.id}">${t('開銷貨單', 'New sale')}</button></div>`;
}

export function orderDialog(s, id, page, origin) {
  const o = orderById(s, id);
  if (!o) return html`${head(id)}<div class="dialog-body">${t('資料已重設，找不到此單。', 'This record no longer exists.')}</div>`;
  const sale = !!o.items;
  const front = isFront(page);
  const eligible = o.status === 'ready' || o.status === 'open';
  const shipped = o.status === 'shipped';
  const title = sale ? t('銷貨單', 'Sales order') : t('採購單', 'Purchase order');
  const ready = !sale && o.closed && s.sales.filter(order => (!origin || origin === order.id)
    && order.status === 'ready' && order.items.some(i => i.lot === o.lot));
  return html`${head(title + ' · ' + id)}
    <div class="dialog-body">
      <div class="pair"><h3>${sale ? alias(s, o.customer) : label(o.vendor)}</h3>${badge(o.status)}</div>
      ${pair(t('建單時間', 'Created'), stamp(o.at))}
      ${pair(sale ? t('預計出貨', 'Ship by') : t('預計到貨', 'Expected'), o.due)}
      ${o.closed ? pair(sale ? t('出貨時間', 'Shipped') : t('入庫時間', 'Received'), stamp(o.closed)) : ''}
      ${(o.items ?? [o]).map(i => {
        const l = lot(s, i.lot);
        const price = i.price ?? i.cost;
        return html`<div class="item">
          ${product(l)}${pair(kg(i.qty) + ' × ' + money(price), money(i.qty * price))}
          ${sale && !shipped ? pair(t('本單保留', 'Reserved for order'), kg(i.reserved)) : ''}
          ${i.short ? html`${warning(t('本單缺 ' + kg(i.short) + '，該批次共缺 ' + kg(l.short) + '，在途 ' + kg(l.incoming) + '。', 'Short ' + kg(i.short) + ' here, ' + kg(l.short) + ' across orders. ' + kg(l.incoming) + ' inbound.'))}
            ${front ? '' : html`${incomingLinks(s, l, id)}${purchaseLink(l, id)}`}` : ''}
          ${!sale && !o.closed ? pair(t('入庫後現有量', 'On hand after receipt'), kg(l.onHand + i.qty)) : ''}
        </div>`;
      })}
      ${pair(t('合計', 'Total') + ' · ' + kg(totalKg(o)), money(o.total))}
      ${!front && s.accounts?.some(a => a.id === id) ? html`<button class="text" data-action="account" data-id="${id}">${sale ? t('查看應收帳款', 'View receivable') : t('查看應付帳款', 'View payable')} ${icon('arrow', 16)}</button>` : ''}
      ${ready?.length ? html`<h3>${origin ? t('已備齊，回到原銷貨單出貨', 'Ready to ship · return to sale') : t('此批次可出貨', 'Ready to ship')}</h3>${ready.map(r => html`<button class="link-row" data-action="detail" data-id="${r.id}">${r.id} · ${alias(s, r.customer)} ${icon('right', 15)}</button>`)}` : ''}
      ${eligible && !front ? html`<p>${sale ? t('確認出貨後會整單扣庫，並寫入異動紀錄。', 'Dispatch posts all lines to the stock ledger.') : t('確認入庫後會依建單順序分配給待出貨訂單。', 'Receipt allocates stock to sales in creation order.')}</p>` : ''}
    </div>
    ${errors}
    <div class="dialog-bottom">${origin && !ready?.length ? backOrder(origin) : close}
      ${front ? html`<button class="primary" data-action="warehouse" data-id="${id}">${t('前往倉管後台', 'Open in warehouse')}${icon('arrow', 16)}</button>`
       : eligible ? html`<button class="primary" data-action="${sale ? 'ship' : 'receive'}" data-id="${id}">${icon(sale ? 'truck' : 'inbound')}${sale ? t('確認出貨', 'Confirm shipment') : t('確認入庫', 'Confirm receipt')}</button>`
       : o.closed ? html`<button class="primary" data-action="history" data-id="${id}">${t('查看異動紀錄', 'View ledger')}</button>`
       : html`<button disabled>${t('缺貨，待入庫', 'Awaiting stock')}</button>`}
    </div>`;
}

export function line(s, id, qty = 1, removable = false) {
  return html`<div class="line">
    <div class="fields">
      <label>${t('咖啡豆批次', 'Coffee batch')}
      <select name="lot">${s.lots.map(l => html`<option value="${l.id}" ${l.id === id ? 'selected' : ''}>${label(l.name)} · ${l.id}</option>`)}</select></label>
      <label>${t('數量', 'Qty')} (kg)<input name="qty" type="number" inputmode="numeric" required min="1" max="9999" step="1" value="${qty}"></label>
      ${removable ? html`<button type="button" data-action="remove" aria-label="${t('刪除品項', 'Remove item')}">${icon('trash', 18)}</button>` : ''}
    </div>
    <div class="info"></div>
  </div>`;
}

export function draft(s, action, id, origin, vendor) {
  const sale = action === 'sale';
  const l = lot(s, id) ?? s.lots[0];
  const target = l.short ? l.short : l.safety * 2 - l.available;
  const qty = sale || !id ? 1 : Math.min(9999, Math.max(1, target - l.incoming));
  const title = sale ? t('新增銷貨單', 'New sale') : t('新增採購單', 'New purchase');
  const customers = new Set([...s.customers.map(label), ...s.sales.map(o => alias(s, o.customer))]);
  return html`${head(title)}
    <form id="draft">
      <div class="dialog-body">
        ${sale ? html`<label>${t('客戶別名', 'Customer alias')}<input name="customer" list="customers" placeholder="${t('選擇或輸入虛構別名', 'Select or enter a fictional alias')}" maxlength="48" autocomplete="off" required></label>
          <datalist id="customers">${[...customers].map(c => html`<option value="${c}"></option>`)}</datalist>` : ''}
        <label>${sale ? t('預計出貨日', 'Ship by') : t('預計到貨日', 'Expected delivery')}
          <input name="due" type="date" value="${today(sale ? 0 : 1)}" min="${today()}" max="${today(365)}" required></label>
        ${sale ? '' : html`<label>${t('供應商', 'Supplier')}<select name="supplier" required>
          ${s.suppliers.filter(v => v.active).map(v => html`<option value="${v.id}" ${v.id === (vendor || preferredSupplier(s, l)?.id) ? 'selected' : ''}>${label(v.name)} · ${v.id}</option>`)}
        </select></label>`}
        <div id="lines">${line(s, l.id, qty)}</div>
        ${sale ? html`<button class="text" type="button" data-action="add">${icon('plus', 16)}${t('新增品項', 'Add line')}</button>` : ''}
        <div id="quote" aria-live="polite"></div>
        <p>${sale ? t('缺貨仍可建單，現有量會依建單順序保留。補足後才能整單出貨。', 'You can record a shortage. Stock is reserved in order. Ship only when all lines are ready.') : t('本單只登記在途量。收到實貨後，請另行確認入庫。', 'This records inbound stock. Confirm receipt separately when it arrives.')}</p>
      </div>
      ${errors}
      <div class="dialog-bottom">${origin ? backOrder(origin) : close}
        <button type="submit" class="primary">${sale ? t('建立銷貨單', 'Create sale') : t('建立採購單', 'Create purchase')}</button>
      </div>
    </form>`;
}

export function pricing(s, item, sale, supplier) {
  const l = lot(s, item.lot);
  const shortage = item.qty - l.available;
  return html`${sale || supplier?.terms === undefined ? '' : pair(t('入庫後帳期', 'Terms after receipt'), supplier.terms + t(' 天', ' days'))}
    ${pair(t('可用 ', 'Available ') + kg(l.available) + ' · ' + t('在途 ', 'Inbound ') + kg(l.incoming), money(sale ? l.price : l.cost) + ' / kg')}
    ${sale && shortage > 0 ? warning(t('本單尚缺 ', 'Short by ') + kg(shortage)) : ''}
    ${!sale && (l.short || l.incoming) ? warning(t('未滿足需求 ', 'Unfilled ') + kg(l.short) + ' · ' + t('扣除在途後仍缺 ', 'Uncovered ') + kg(Math.max(l.short - l.incoming, 0))) : ''}`;
}

export function quote(s, items, sale) {
  const total = items.reduce((acc, i) => acc + i.qty * lot(s, i.lot)[sale ? 'price' : 'cost'], 0);
  if (new Set(items.map(i => i.lot)).size !== items.length) return warning(t('同批次請合併數量。', 'Merge duplicate batches.'));
  if (items.some(i => !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 9999)) return warning(t('每筆限 1 至 9,999 公斤的整數。', 'Enter 1–9,999 whole kg per line.'));
  return pair(t('合計', 'Total') + ' · ' + kg(sum(items, 'qty')), money(total));
}
