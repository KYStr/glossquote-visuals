import { taipeiDay, installmentBalance } from './quote.mjs'
import { t, nt, date, customer, ver, nameOf, scopeOf, project, statusText, el, icon, button, studio } from './ui.mjs'

const deposit = t('首期訂金','Deposit')
const balance = t('交付尾款','Final payment')
const partName = part => part.id === 1 ? deposit : balance
const editClient = t('編輯客戶資料','Edit client')
const issue = t('開立請款單','Issue invoice')
const receive = t('登記收款','Record payment')
const remind = t('記錄提醒','Log reminder')
const contact = t('聯絡人','Contact')
const email = t('電子郵件','Email')
const note = t('內部備註','Private notes')
const row = (label,value) => el('div','book-row',el('span','',label),el('strong','',value))
const section = (number, title,...rest) => el('section','book-section',
  el('h2','',el('span','index',number),title),...rest)
const action = (id,title,glyph,part,style='cancel') => {
  const control = button(id,style,icon(glyph,16),title)
  if (part) control.dataset.part = part.id
  return control
}

export const canBill = account => ['demo','owner'].includes(account)
export const officeMessages = {
  updateClient:t('已更新客戶資料。已送出的版本保持原樣。','Client updated. Sent versions remain unchanged.'),
  issue:t('已建立試用請款單。','Invoice issued in this demo.'),
  recordPayment:t('已登記收款，餘額已更新。','Payment recorded and balance updated.'),
  remind:t('已記錄提醒，未寄出訊息。','Reminder logged. No message was sent.'),
}

function installment(part,ledger) {
  const {bill,paid,outstanding} = installmentBalance(part,ledger)
  const logged = bill?.reminders.some(r => r.on === taipeiDay())
  const overdue = outstanding > 0 && part.dueOn < taipeiDay()
  const status = outstanding === 0 ? t('已結清','Settled') : !bill ? t('待請款','Unbilled') :
    overdue ? t('已逾期','Overdue') : paid ? t('部分收款','Part paid') : t('待收款','Unpaid')
  const entries = bill && [
    [bill.issued.on,t('開立請款單','Invoice issued'),part.amount],
    ...bill.payments.map(p => [p.on,t('收款 ','Payment ') + p.reference,p.amount]),
    ...bill.reminders.map(r => [r.on,t('提醒未收餘額','Balance reminder'),r.amount]),
  ].sort((a,b) => a[0].localeCompare(b[0]))
  return el('article',{class:'installment','data-installment':part.id},
    el('div','bill-head',el('h3','',partName(part)),el('b',overdue ? 'late' : '',status)),
    el('p','book-hint',t('到期日 ','Due ') + date(part.dueOn)),
    el('div','amounts',row(t('本期金額','Amount'),nt(part.amount)),
      row(t('已收','Received'),nt(paid)),row(t('未收','Balance'),nt(outstanding))),
    bill && el('ol','entries',entries.map(([on,label,amount]) =>
      el('li','',el('time','',date(on)),el('span','',label),el('b','',nt(amount))))),
    el('div','book-actions',
      !bill && outstanding > 0 && action('issue',issue,'plus',part,'confirm-action'),
      bill && outstanding > 0 && action('recordPayment',receive,'plus',part,'confirm-action'),
      bill && outstanding > 0 && !logged && action('remind',remind,'chat',part),
      bill && action('invoice',t('查看請款單','View invoice'),'compare',part)),
    logged && outstanding > 0 && el('p','book-hint',t('今日已記錄提醒。','Reminder logged today.')))
}

export function office(state, quote, account) {
  const {client,contract,ledger = []} = state
  const finance = canBill(account)
  const clientCard = section('01',t('客戶資料','Client details'),
    row(t('委託客戶','Client'),customer(state,{status:'draft'})),row(contact,client.contact),row(email,client.email),
    finance && row(note,client.internalNote || '—'),
    el('div','book-actions',action('updateClient',editClient,'pen')))
  const parts = contract?.installments || []
  const paid = parts.reduce((sum,p) => sum + installmentBalance(p,ledger).paid,0)
  const remaining = contract ? contract.total - paid : 0
  const unissued = parts.filter(p => !ledger.some(b => b.id === p.id)).reduce((sum,p) => sum + p.amount,0)
  const work = section('02',t('報價與合約','Quote & contract'),
    row(state.number + ' · ' + ver(quote.version),statusText[quote.status]),
    contract && row(t('合約編號','Contract no.'),contract.number),
    contract && row(t('簽核日期','Approval date'),date(contract.approvedOn)),
    !contract && el('p','book-hint',t('客戶確認報價後，系統會依定稿建立合約和付款期程。','Approval creates a contract and a payment schedule.')),
    el('div','book-actions',action('designer',t('回到報價單','Open quote'),'arrow'),
      contract && action('contract',t('查看合約','View contract'),'compare',null,'confirm-action')))
  const accounts = finance && section('03',t('分期請款與收款帳','Installments & payments'),
    el('p','book-hint',t('試用帳務只記錄金額，不會扣款、寄信或開立發票。','Demo records only. No funds, emails or tax invoices are sent.')),
    !contract && el('p','standby',t('等待客戶簽核，尚無可請款項。','Awaiting approval. No installments can be issued yet.')),
    parts.map(part => installment(part,ledger)))
  const due = parts.filter(p => p.dueOn <= taipeiDay() && installmentBalance(p,ledger).outstanding > 0)
  const tasks = finance && contract && el('section','feedback',
    el('h3','',icon('chat',17),t('未收款提醒','Collection reminders')),
    due.length ? due.map(p => {
      const {bill,outstanding} = installmentBalance(p,ledger)
      return el('p','',partName(p) + ' · ' + nt(outstanding) + ' · ' +
        (!bill ? t('請先開單','Issue invoice first') : p.dueOn < taipeiDay() ? t('已逾期','Overdue') : t('今日到期','Due today')))
    }) : el('p','',remaining ? t('目前沒有到期款項。','No installments due today.') : t('所有款項已結清。','Paid in full.')))
  const sidebar = el('aside','rail',el('section','summary',
    el('span','status',finance ? t('負責人','Owner') : t('設計師','Designer')),
    el('h2','',contract && finance ? t('未收總額','Outstanding total') : t('報價總額','Quote total')),
    el('div','grand compact',el('strong','',nt(contract && finance ? remaining : quote.total))),
    contract && finance && [row(t('合約總額','Contract total'),nt(contract.total)),
      row(t('待請款','Unbilled'),nt(unissued)),row(t('已請未收','Billed & unpaid'),nt(remaining-unissued)),row(t('實收','Received'),nt(paid))],
    el('div','commands',action('designer',t('查看報價單','View quote'),'arrow',null,'primary'))),tasks)
  return [el('article','paper book',
    el('div','mast',el('h1','',t('專案後台','Workspace'),el('span','spark')),el('div','serial',project)),
    clientCard,work,accounts),sidebar]
}

function field(label,name,value,maxlength,attrs={}) {
  return el('label','book-field',label,el('input',{name,required:true,value,maxlength,...attrs}))
}

export function officeForm(id,state,account,partId) {
  const {client,contract,ledger} = state
  const part = contract?.installments.find(p => p.id === partId)
  const {outstanding} = part ? installmentBalance(part,ledger) : {}
  const title = {updateClient:editClient,issue,recordPayment:receive,remind}[id]
  const form = el('form',{class:'confirm business-form','data-part':partId || null},
    id === 'updateClient' ? [
      field(t('客戶名稱','Client name'),'name',client.name,60),
      field(contact,'contact',client.contact,40),
      field(email,'email',client.email,120,{type:'email'}),
      canBill(account) && el('label','book-field',note,el('textarea',{name:'internalNote',rows:3,maxlength:500},client.internalNote)),
      el('p','book-hint',t('請使用試用別名。客戶名稱會套用到下次送出的版本。','Use aliases. Name changes take effect on the next sent version.')),
    ] : [
      el('p','',contract.number + ' · ' + partName(part)),
      row(t('本期未收','Outstanding'),nt(outstanding)),row(t('到期日','Due'),date(part.dueOn)),
      id === 'recordPayment' && [
        field(t('本次收款金額','Payment amount'),'amount',outstanding,12,{type:'number',min:1,max:outstanding,step:1,inputmode:'numeric'}),
        field(t('收款編號','Payment reference'),'reference','',48,{placeholder:t('輸入不重複的編號','Unique reference')})],
      id === 'remind' && el('p','reminder',t(
        client.contact + ' 您好，' + partName(part) + '尚有 ' + nt(outstanding) + ' 未收，到期日為 ' + date(part.dueOn) + '，敬請協助確認。',
        'Hello ' + client.contact + ', the open balance on your ' + partName(part).toLowerCase() + ' is ' + nt(outstanding) + ', due ' + date(part.dueOn) + '. Please confirm payment.')),
      el('p','book-hint',t('僅在試用帳上記錄，不會寄信或移轉款項。','Record only. No emails or funds are sent.')),
    ],
    el('p',{class:'form-error',role:'alert'}),
    el('div','dialog-actions',button('close','cancel',t('取消','Cancel')),
      el('button',{class:'confirm-action',type:'submit'},id === 'updateClient' ? t('儲存資料','Save details') : title)))
  return [title,form]
}

export function documentView(state,quote,partId,back) {
  const {contract} = state
  const part = contract.installments.find(p => p.id === partId)
  const bill = part && installmentBalance(part,state.ledger)
  const name = customer(state,quote)
  const number = contract.number + (part ? '-' + part.id : '')
  const title = part ? t('分期請款單','Invoice') : t('設計委託合約','Design contract')
  const document = el('article','paper book agreement',
    el('div','mast',el('h1','',title,el('span','spark')),el('div','serial',number)),
    section('01',project,
      row(t('委託方','Client'),name),row(t('設計方','Designer'),studio),
      row(t('核定報價','Approved quote'),state.number + ' · ' + ver(quote.version)),
      row(part ? t('請款日','Issued') : t('簽核日','Approved'),date(part ? bill.bill.issued.on : contract.approvedOn))),
    part ? section('02',partName(part),row(t('到期日','Due date'),date(part.dueOn)),
      row(t('本期金額','Installment'),nt(part.amount)),row(t('已收','Paid'),nt(bill.paid)),row(t('本期未收','Outstanding'),nt(bill.outstanding)))
      : [section('02',t('設計範圍與交付','Scope & deliverables'),
        quote.items.map(i => row(nameOf(i.service) + ' × ' + i.quantity + ' · ' + scopeOf(i.service),nt(i.price*i.quantity))),
        row(t('折扣','Discount') + ' ' + quote.discount + '%','−' + nt(quote.deduction)),
        row(t('含稅合約總額','Contract total incl. tax'),nt(contract.total))),
        section('03',t('付款與履約','Payment & delivery'),
          contract.installments.map(p => row(partName(p) + ' · ' + date(p.dueOn),nt(p.amount))),
          el('p','book-hint',t('委託方於簽核時支付訂金，設計方於尾款到期日前交付上述檔案。交付時支付尾款。含兩次細節調整，印刷與製作費另計，範圍變更由雙方另行確認。',
            'The deposit is due at approval. The designer delivers the listed files by the final payment date, with the balance due on delivery. Two revision rounds are included. Production costs are excluded. Scope changes require both parties’ agreement.')),
          el('div','signatures',t('委託方簽章','Client signature'),el('span','',t('設計方簽章','Designer signature'))))],
    el('p','book-hint',t('映樣試用文件，無實際交易。','Proof demo document. No real transaction.')))
  return [document,el('aside','rail',el('section','summary',el('span','status',title),
    el('h2','',part ? t('未收款','Balance') : t('合約總額','Contract total')),
    el('div','grand compact',el('strong','',nt(part ? bill.outstanding : contract.total))),
    el('div','commands',action('print',part ? t('列印請款單','Print invoice') : t('列印合約','Print contract'),'print',null,'primary'),
      action(back,t('返回上一頁','Go back'),'back',null,'secondary'))))]
}
