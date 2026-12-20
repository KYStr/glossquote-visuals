import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { createSystemServer } from '../server.mjs';
import { seed, apply as inventory } from '../domains/stockroom.mjs';
import { seed as restaurant, apply } from '../domains/ember.mjs';
import { seed as quote, apply as proof } from '../domains/proof.mjs';
import { calculate, services as deliverables } from '../public/proof/quote.mjs';
import { seed as salon, apply as bloom } from '../domains/bloom.mjs';
import { nowInTaipei, plusDays, slots, serviceById } from '../public/bloom/schedule.mjs';
import { seed as orders, apply as relay } from '../domains/relay.mjs';

const host = 'demo.glossquote.com';
const origin = 'https://' + host;
const additions = ['/guides/design-quote/', '/guides/salon-booking/', '/guides/repair-dispatch/'];
const guides = ['/guides/restaurant-pos/', '/guides/class-waitlist/', '/guides/inventory-shortage/', '/guides/housekeeping-handover/', ...additions];
const pages = ['/', ...guides].flatMap(path => [path,path + '?lang=en']);

async function setup(t, domain = host) {
  const server = createSystemServer({publicOrigin:'https://' + domain,databasePath:':memory:'});
  t.after(() => server.close());
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return (path,method='GET',headers={}) => new Promise((resolve,reject) => {
    const req = request({host:'127.0.0.1',port:server.address().port,method,path,
      headers:{host:domain,'x-forwarded-proto':'https',...headers}}, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => body+=chunk);
      res.on('end', () => resolve({status:res.statusCode,headers:res.headers,body}));
    });
    req.on('error', reject);
    req.end();
  });
}

test('only bilingual Studio editorial pages appear in the sitemap and link to one another', async t => {
  const get = await setup(t);
  const robots = await get('/robots.txt');
  assert.equal(robots.status,200);
  assert.ok(robots.body.includes('Sitemap: ' + origin + '/sitemap.xml'));
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status,200);
  assert.match(sitemap.headers['content-type'],/^application\/xml/);
  const locations = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(locations.sort(),pages.map(path => origin + path).sort());
  const titles = new Set();
  for (const path of pages) {
    const page = await get(path);
    assert.equal(page.status,200,path);
    assert.equal(page.headers['x-robots-tag'],undefined);
    assert.equal(page.headers['content-length'],String(Buffer.byteLength(page.body)));
    assert.match(page.headers['content-security-policy'],/script-src 'self'/);
    assert.doesNotMatch(page.body,/noindex/i);
    const base = path.split('?')[0];
    const english = path.endsWith('?lang=en');
    assert.ok(page.body.includes(`<html lang="${english ? 'en' : 'zh-Hant'}">`));
    assert.equal(page.body.match(/<h1\b/g)?.length,1);
    assert.equal(page.body.match(/rel="canonical"/g)?.length,1);
    assert.ok(page.body.includes(`rel="canonical" href="${origin}${path}"`));
    for (const [lang,suffix] of [['zh-Hant',''],['en','?lang=en'],['x-default','']]) {
      assert.ok(page.body.includes(`hreflang="${lang}" href="${origin}${base}${suffix}"`));
    }
    assert.match(page.body,/<meta name="description" content="[^"]+">/);
    titles.add(page.body.match(/<title>([^<]+)<\/title>/)[1]);
    if (english) assert.doesNotMatch(page.body.replace('繁中',''),/[\u4e00-\u9fff]/);
    const head = await get(path,'HEAD');
    assert.equal(head.status,200);
    assert.equal(head.body,'');
    assert.equal(head.headers['content-length'],page.headers['content-length']);
    const cookieResult = await get(path,'GET',{cookie:'__Host-gq_team=unknown; __Host-gq_demo=TEST'});
    assert.equal(cookieResult.body,page.body);
    if (base === '/') {
      assert.equal(page.body.match(/<article class="entry">/g)?.length,8);
      for (const route of guides) assert.ok(page.body.includes(`href="${route}${english ? '?lang=en' : ''}"`));
    } else {
      assert.equal(page.headers['set-cookie'],undefined);
      assert.doesNotMatch(page.body,/<script|\/api\/|\/team\//);
      for (const route of guides) if (route!==base) {
        assert.equal(page.body.split('href="'+route+(english?'?lang=en':'')+'"').length,2);
      }
      assert.match(page.body,/<ol>/);
      assert.ok(page.body.includes(`href="/${english ? '?lang=en' : ''}#systems"`));
    }
  }
  assert.equal(titles.size,pages.length);
});

test('trial apps, teams, APIs, alternate URLs, previews and errors retain noindex', async t => {
  const get = await setup(t);
  const paths = ['/index.html','/?q=test','/?lang=en&other=1','/team/','/api/team/me','/api/stockroom',
    '/api/studio-pages','/api/studio-guides','/guides/','/guides/class-waitlist/?draft=1','/not-found',
    ...additions.flatMap(path=>[path+'?workspace=demo',path+'?lang=en&draft=1',path+'index.html']),
    '/guides/restaurant-pos/?team=example','/guides/restaurant-pos/?lang=en&draft=1',
    ...['ember','stockroom','bloom','relay','kiln','proof','morrow','pogo','sill','keyform','pelagic','groove',
      'halo','foldwood','aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom','loaf','stay']
      .flatMap(slug => ['/' + slug + '/', '/' + slug + '/?lang=en'])];
  for (const path of paths) {
    const page = await get(path);
    assert.equal(page.headers['x-robots-tag'],'noindex, nofollow',path);
    if (['/team/', '/api/team/me','/api/stockroom','/stockroom/'].includes(path)) assert.equal(page.status,200);
    if (path.startsWith('/api/studio-')) assert.equal(page.status,404);
  }
  for (const res of [await get('/','POST'),await get('/','GET',{host:'other.invalid'}),
    await get('/','GET',{'x-forwarded-proto':'http'})]) {
    assert.notEqual(res.status,200);
    assert.equal(res.headers['x-robots-tag'],'noindex, nofollow');
  }
  const preview = await setup(t,'preview.invalid');
  for (const path of pages) assert.equal((await preview(path)).headers['x-robots-tag'],'noindex, nofollow');
});

function readCheck(body,project,suffix,count,rowCount=4) {
  const article = body.split('<article class="frame workflow">')[1].split('</article>')[0];
  const target = 'href="/'+project+'/'+suffix+'"';
  assert.equal(article.split(target).length,3);
  assert.ok(article.indexOf(target) < article.indexOf('<table>'));
  assert.ok(article.indexOf('</table>') < article.indexOf('<ol>'));
  assert.ok(article.lastIndexOf(target) > article.indexOf('</ol>'));
  assert.ok(article.includes(suffix ? 'Use fictional data only.' : '個人試用免註冊，請只填虛構資料。'));
  assert.match(article,/<caption>[^<]+<\/caption>/);
  assert.equal((article.match(/<th scope="col">/g)||[]).length,count);
  const rows = [...article.matchAll(/<tr><th scope="row">[^<]+<\/th>(.*?)<\/tr>/g)];
  assert.equal(rows.length,rowCount);
  return rows.map(([,cells]) => {
    const values = [...cells.matchAll(/<td>([^<]+)<\/td>/g)].map(([,value])=>value);
    assert.equal(values.length,count-1);
    return values;
  });
}

test('quote guide agrees with V.01, draft lines, client approval and payment schedule',async t=>{
  const get=await setup(t);
  const state=quote();
  const [initial,draft]=state.versions;
  assert.equal(initial.status,'changes');
  assert.equal(draft.status,'draft');
  assert.equal(calculate(initial).total,78000);
  const {items,discount,validUntil,version}=draft;
  const {subtotal,deduction,total}=calculate(draft);
  assert.deepEqual([version,discount,subtotal,deduction,total],[2,5,92000,4600,87400]);
  const submitted=proof(state,'send',{items,discount,validUntil,version});
  assert.throws(()=>proof(submitted,'approve',{version:1}));
  const approved=proof(submitted,'approve',{version});
  assert.equal(approved.versions.at(-1).status,'approved');
  assert.deepEqual(approved.contract.installments.map(line=>line.amount),[43700,43700]);
  assert.throws(()=>proof(approved,'revise',{version}));
  const format=n=>n.toLocaleString('en-US');
  for (const suffix of ['','?lang=en']){
    const {body}=await get('/guides/design-quote/'+suffix);
    const rows=readCheck(body,'proof',suffix,3,7);
    for (const [i,line] of items.entries()){
      assert.deepEqual(rows[i],[line.quantity+' × '+format(line.price),format(line.price*line.quantity)]);
      const name=deliverables.find(service=>service.id===line.service)[suffix?'en':'zh'];
      assert(body.includes('<th scope="row">'+name+'</th>'));
    }
    assert.deepEqual(rows.slice(-3).map(cells=>cells.at(-1)),[format(subtotal),'−'+format(deduction),format(total)]);
    for (const amount of [total-calculate(initial).total,...approved.contract.installments.map(x=>x.amount)]) assert(body.includes(format(amount)));
    assert(body.includes('V.02') && body.includes('V.01') && body.includes('5%'));
  }
});

test('salon guide matches actual free starts, lunch break, closing, changes and cancellation',async t=>{
  const get=await setup(t);
  const state=salon(), now=nowInTaipei(), date=plusDays(now.date,2), stylist='Mina';
  const available=service=>slots(state.events,{date,stylist,duration:serviceById(service).duration},now);
  assert.deepEqual(['cut','color'].map(k=>serviceById(k).duration),[60,150]);
  assert(available('cut').includes(720));
  assert(!available('color').includes(720));
  assert(available('color').includes(840));
  assert.equal(available('color').at(-1),1020);
  const starts=()=>[720,840,870,900].map(start=>available('cut').includes(start));
  assert.deepEqual(starts(),[true,true,true,true]);
  bloom(state,'book',{date,stylist,start:720,service:'cut',alias:'Leaf'});
  const id=state.events.at(-1).id;
  assert.deepEqual(starts(),[false,true,true,true]);
  bloom(state,'reschedule',{id,date,start:840,revision:1});
  assert.equal(state.events.at(-1).id,id);
  assert.deepEqual(starts(),[true,false,false,true]);
  bloom(state,'cancel',{id,revision:2});
  assert.deepEqual(starts(),[true,true,true,true]);
  for (const suffix of ['','?lang=en']){
    const {body}=await get('/guides/salon-booking/'+suffix);
    const rows=readCheck(body,'bloom',suffix,3);
    assert.deepEqual(rows.map(cells=>cells[0]),['12:00–13:00','12:00–14:30','14:00–16:30','17:30–20:00']);
    assert.deepEqual(rows.map(cells=>cells[1]===(suffix?'Yes':'可以')),[true,false,true,false]);
    for(const time of ['14:30','15:00','17:00','19:30']) assert(body.includes(time));
  }
});

test('repair guide rejects an occupied technician and closes exactly one matching report',async t=>{
  const get=await setup(t);
  const state=orders();
  const id='R-1053',tech='lin',job=state.jobs.find(j=>j.id===id);
  const {date,slot,area,device}=job;
  assert.deepEqual([slot,area,device,job.status],['17:00','songshan','ac','pending']);
  assert.equal(state.jobs.find(j=>j.id==='R-1046').tech,'chen');
  assert.throws(()=>relay(state,'assign',{id,date,slot,tech:'chen'}),/technician is booked/);
  relay(state,'assign',{id,date,slot,tech});
  relay(state,'accept',{id,tech});
  relay(state,'arrive',{id,tech});
  const items=[{kind:'labor',name:'Visit',price:800,qty:1},{kind:'part',name:'Part',price:250,qty:2}];
  relay(state,'finish',{id,tech,items,summary:'Demo visit complete'});
  assert.equal(job.total,1300);
  assert.equal(job.status,'review');
  assert.throws(()=>relay(state,'close',{id,total:1050}));
  relay(state,'close',{id,total:1300});
  assert.equal(job.status,'closed');
  assert.throws(()=>relay(state,'close',{id,total:1300}));
  for (const suffix of ['','?lang=en']){
    const {body}=await get('/guides/repair-dispatch/'+suffix);
    const rows=readCheck(body,'relay',suffix,3,5);
    const index=Number(!!suffix);
    for (const value of [id,'R-1046',state.crew[tech][index],state.crew.chen[index],job.issue[index],slot,'19:00']) assert(body.includes(value),value);
    assert.deepEqual(rows.slice(-3).map(cells=>Number(cells[1].replace(/\D/g,''))),[800,500,1300]);
    assert(rows[3][0].includes('2 × 250'));
  }
});

test('the repair guide follows the open work order instead of another visit on the route',async t=>{
  const get=await setup(t);
  // After each command the active order is reopened. On arrival its panel already
  // contains the report form. The separate next-stop action belongs to the route.
  for(const suffix of ['', '?lang=en']){
    const {body}=await get('/guides/repair-dispatch/'+suffix);
    const instructions=body.split('<ol>')[1].split('</ol>')[0].replaceAll('&amp;', '&');
    const actions=suffix ? ['Open in field view','Accept job','Check in','Service report','Labor & parts',
      'Add item','Submit for review','Open billing desk','Close order','Print report'] :
      ['前往技師端','確認接案','確認到場','完工回報','工料明細','新增工料','提交完工，送主管核對','前往主管核對','確認結案','列印完工單'];
    let start=0;
    for (const label of actions) {
      const found = instructions.indexOf(label,start);
      assert.ok(found>=start,label);
      start=found+label.length;
    }
    assert.doesNotMatch(instructions,/Complete report|填寫工料與完工摘要/);
  }
});

test('stock example still matches the initial ledger', () => {
  const beans = seed().lots.find(lot => lot.id === 'ID-008');
  assert.equal(beans.available,64);
  assert.equal(beans.safety,30);
  assert.equal(beans.incoming,0);
  assert.equal(70 - beans.available + beans.safety,36);
});

test('the inventory guide reconciles purchases, receipts and sales without counting incoming stock twice', async t => {
  const get = await setup(t);
  const due = new Date(Date.now()+32*3600_000).toISOString().slice(0,10);
  const lot = 'ID-008';
  const checkpoints = [];
  for (const amounts of [[6],[36],[6,30]]) {
    let state = inventory(seed(),'sale',{customer:'範例店',due,items:[{lot,qty:70}]});
    const sale = state.sales.at(-1).id;
    const balance = () => {
      const {onHand,reserved,available,incoming,short} = state.lots.find(row=>row.id===lot);
      return [onHand,reserved,available,incoming,short];
    };
    const record = () => {
      if (amounts.length!==1 || amounts[0]!==6) return;
      const [onHand,,,incoming,short] = balance();
      checkpoints.push([onHand,incoming,short].map(String));
    };
    assert.deepEqual(balance(),[64,64,0,0,6]);
    record();
    const purchases = [];
    let total = 0;
    for (const qty of amounts) {
      state = inventory(state,'purchase',{lot,qty,due});
      purchases.push(state.purchases.at(-1).id);
      total += qty;
      assert.deepEqual(balance(),[64,64,0,total,6]);
      record();
      assert.throws(()=>inventory(state,'ship',{id:sale}),/Receive the missing stock/);
    }
    for (const id of purchases) state = inventory(state,'receive',{id});
    const extra = total - 6;
    assert.deepEqual(balance(),[70+extra,70,extra,0,0]);
    record();
    state = inventory(state,'ship',{id:sale});
    assert.deepEqual(balance(),[extra,0,extra,0,0]);
    record();
  }
  for (const suffix of ['', '?lang=en']) {
    const {body} = await get('/guides/inventory-shortage/'+suffix);
    assert.deepEqual(readCheck(body,'stockroom',suffix,4),checkpoints);
    const visible = body.split('</head>')[1];
    assert.ok(visible.includes('href="/stockroom/'+suffix+'"'));
    assert.ok(visible.includes(suffix ? '70 + 30 − 64 = 36 kg' : '70 ＋ 30 − 64 ＝ 36 公斤'));
    assert.ok(visible.includes(suffix ? '100 kg' : '100 公斤'));
    assert.ok(visible.includes(suffix ? '6 kg incoming' : '6 公斤在途'));
    assert.equal((visible.match(/<h3>/g)||[]).length,5);
  }
});

test('restaurant guide totals and change follow an actual two-ticket trial', async t => {
  const get = await setup(t);
  const state = restaurant();
  const table = 8;
  assert.equal(state.orders.filter(o => o.table === table).length,0);
  for (const [id,flavor] of [['gyudon','house'], ['karaage','mayo']]) {
    apply(state,'placeOrder',{requestId:'guide-ticket-'+id,table,items:[{id,flavor,qty:1}]});
  }
  const tickets = state.orders.filter(o => o.table === table).reverse();
  assert.deepEqual(tickets.map(o => o.total),[180,165]);
  const bill = {table,orderIds:tickets.map(o => o.id),tendered:500};
  const serve = ({id}) => {
    apply(state,'acceptOrder',{id});
    apply(state,'serveOrder',{id});
  };
  serve(tickets[0]);
  assert.throws(()=>apply(state,'checkout',bill),/全部出餐/);
  serve(tickets[1]);
  apply(state,'checkout',bill);
  const {total,change} = state.receipts[0];
  assert.deepEqual([total,change],[345,155]);
  const dish = state.menu.find(row=>row.id==='karaage');
  const extra = dish.flavors.find(row=>row.key==='mayo').extra;
  for (const suffix of ['', '?lang=en']) {
    const {body} = await get('/guides/restaurant-pos/'+suffix);
    const rows = readCheck(body,'ember',suffix,3);
    assert.deepEqual(rows.map(row=>row[1]),[tickets[0].total,tickets[1].total,total,change].map(String));
    const plus = suffix ? ' + ' : ' ＋ ';
    assert.equal(rows[1][0],dish.price+plus+extra);
    assert.equal(rows[2][0],tickets[0].total+plus+tickets[1].total);
    assert.equal(rows[3][0],bill.tendered+' − '+total);
    assert.ok(body.includes('href="/ember/'+suffix+'"'));
    for (const number of [total,change]) assert.ok(body.split('</head>')[1].includes(String(number)));
    assert.match(body,/\/shots\/ember(-en)?\.webp/);
    assert.ok((await get('/'+suffix)).body.includes('href="/guides/restaurant-pos/'+suffix+'"'));
  }
});
