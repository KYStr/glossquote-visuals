import { memberKey, pendingSales, stylists, totals, upcoming } from './schedule.mjs';
import { button, code, dateLabel, div, el, names, period, portrait, price, span, status, t } from './ui.mjs';
import { icon } from './icons.mjs';

export const methods = { cash: t('現金', 'Cash'), card: t('刷卡', 'Card'), transfer: t('轉帳', 'Transfer') };
export const sections = {
  desk: t('每日排班', 'Schedule'), reminders: t('到店提醒', 'Reminders'),
  history: t('會員服務史', 'Service history'), earnings: t('業績結算', 'Earnings'),
};
export const rateFor = (state, name) => state.rates?.[name] ?? 40;
const byTime = (a,b) => a.date.localeCompare(b.date) || a.start - b.start;
const metric = (title, amount) => div('metric', span('muted', title), el('strong', '', amount));
const note = text => el('p', 'hint', text);

function visit(e, now, open, extra) {
  return div('visit', div('who', el('strong', '', e.alias), span('muted', code(e) + ' · ' + names[e.service] + ' · ' + e.stylist)),
    div('when', el('strong', '', dateLabel(e.date, true)), span('muted', period(e))),
    extra || span(e.cancelled ? 'badge void' : 'badge', status(e, now)),
    button('secondary', () => open(e), t('查看明細', 'Details'), icon('next')));
}

export function reminders(events, now, open, save) {
  const list = events.filter(e => upcoming(e, now)).sort(byTime);
  const pending = list.filter(e => !e.reminded);
  const result = div('work-list', note(t('今明兩天尚未到店的預約。請聯絡顧客後再標記，系統不會發送訊息。',
    'Upcoming visits today and tomorrow. Mark after contacting the guest. No messages are sent.')));
  for (const [title, rows] of [[t('待提醒', 'To contact'), pending], [t('已提醒', 'Contacted'), list.filter(e => e.reminded)]]) {
    result.append(el('h2', '', title + ' · ' + rows.length));
    if (!rows.length) result.append(note(t('目前沒有符合的預約。', 'No matching visits.')));
    for (const e of rows) {
      result.append(visit(e, now, open, e.reminded ? span('muted', e.reminded) :
        button('primary', () => save('remind', { id:e.id, revision:e.revision }), t('標記已提醒', 'Mark contacted'))));
    }
  }
  return result;
}

export function memberHistory(events, now, open, filter) {
  const input = el('input');
  input.type = 'search';
  input.id = 'member-search';
  input.value = filter.value;
  input.autocomplete = 'off';
  input.placeholder = t('會員別名或編號', 'Nickname or ID');
  input.setAttribute('aria-label', t('搜尋會員別名或預約編號', 'Find a nickname or booking reference'));
  const members = new Map();
  for (const e of events.filter(e => e.service).sort((a,b) => byTime(b,a))) {
    const key = memberKey(e);
    if (!members.has(key)) members.set(key, []);
    members.get(key).push(e);
  }
  const results = div('member-list');
  function update() {
    results.replaceChildren();
    const q = input.value.trim().toLowerCase();
    for (const [key, entries] of members) {
      if (!entries.some(e => [e.alias, e.memberId || '', code(e)].some(value => value.toLowerCase().includes(q)))) continue;
      const first = entries[0];
      const completed = entries.filter(e => e.completed);
      const member = el('details', 'member', el('summary', '',
        span('member-name', el('strong', '', first.alias), span('muted', first.memberId || t('櫃檯別名', 'Desk nickname'))),
        span('', completed.length + t(' 次完工', ' completed')),
        span('muted', completed.length ? t('最近服務 ', 'Last visit ') + dateLabel(completed[0].date,true) : t('尚無完工紀錄', 'No completed services')),
        icon('next')));
      member.open = filter.expanded.has(key) || (q !== '' && !filter.collapsed.has(key));
      member.addEventListener('toggle', () => {
        if (!member.isConnected) return;
        if (member.open) { filter.expanded.add(key); filter.collapsed.delete(key); }
        else { filter.expanded.delete(key); filter.collapsed.add(key); }
      });
      for (const e of entries) member.append(visit(e, now, open));
      results.append(member);
    }
    if (!results.childElementCount) results.append(el('p','empty', t('找不到會員，請換個別名或編號。', 'Try another nickname or reference.')));
  }
  input.addEventListener('input', () => { filter.value = input.value; filter.collapsed.clear(); update(); });
  update();
  return div('work-list', div('search-bar', icon('search'),input),
    note(t('受邀顧客依會員編號歸戶。櫃檯代訂與個人試用依別名彙整，請用不同別名區分同名顧客。',
      'Invited guests are grouped by member ID. Desk and demo bookings use nicknames. Give different people distinct nicknames.')), results);
}

export function saleLine(e) {
  const p = e.payment;
  return div('sale',
    div('who', el('strong', '', code(e) + ' · ' + e.alias), span('muted', names[e.service] + ' · ' + e.completed)),
    div('when', span('', methods[p.method] + ' · ' + price(p.amount)), el('strong', '', p.rate + '%  ·  ' + price(p.share))));
}

export function earnings(state, show) {
  const paid = state.events.filter(e => e.payment);
  const total = totals(paid);
  const unsettled = totals(paid.filter(e => !e.payment.batch));
  const result = div('work-list',
    div('metrics', metric(t('累計收款', 'Total received'), price(total.amount)),
      metric(t('待結抽成', 'Commission due'), price(unsettled.share)),
      metric(t('已結抽成', 'Commission settled'), price(total.share - unsettled.share))),
    note(t('收款完工時鎖定抽成比例，逐筆四捨五入至元。試用結算只記錄金額，不會轉帳。',
      'Commission is fixed at checkout and rounded per receipt. Settlements record totals only. No money moves.')));
  for (const stylist of stylists) {
    const receipts = paid.filter(e => e.stylist === stylist);
    const due = pendingSales(receipts, stylist);
    const rate = rateFor(state, stylist);
    const share = totals(due).share;
    const settle = button('primary', () => show({ mode:'settle', stylist, ids:due.map(e => e.id) }), t('結算抽成', 'Settle'));
    settle.disabled = due.length === 0;
    const section = el('section', 'earnings-row',
      div('person', portrait(stylist), div('who', el('h2','',stylist), span('muted', t('現行抽成 ', 'Rate ') + rate + '%'))),
      metric(t('累計業績', 'All sales'), price(totals(receipts).amount)),
      metric(t('待結抽成', 'Due') + ' · ' + due.length + t(' 筆', due.length === 1 ? ' receipt' : ' receipts'), price(share)),
      div('row-actions', button('secondary', () => show({mode:'setRate', stylist, previous:rate, value:String(rate)}),
        t('設定抽成', 'Edit rate')), settle));
    section.dataset.stylist = stylist;
    result.append(section);
  }
  result.append(el('h2', '', t('結算紀錄', 'Settlements')));
  if (!state.settlements?.length) result.append(note(t('結算後可展開各批次核對收款明細。', 'Settled batches and their receipts will appear here.')));
  for (const batch of (state.settlements || []).slice().reverse()) {
    const row = el('details','member', el('summary','',
      el('strong','',batch.id + ' · ' + batch.stylist), span('', batch.stamp),
      span('', t('抽成 ', 'Commission ') + price(batch.share)), icon('next')));
    row.append(note(t('收款合計 ', 'Total received ') + price(batch.amount)));
    for (const e of paid.filter(e => e.payment.batch === batch.id)) row.append(saleLine(e));
    result.append(row);
  }
  return result;
}
