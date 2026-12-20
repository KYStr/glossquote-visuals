import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { createSystemServer } from '../server.mjs';
import { seed, apply as inventory } from '../domains/stockroom.mjs';
import { seed as restaurant, apply } from '../domains/ember.mjs';

const host = 'demo.glossquote.com';
const origin = 'https://' + host;
const guides = ['/guides/restaurant-pos/', '/guides/class-waitlist/', '/guides/inventory-shortage/', '/guides/housekeeping-handover/'];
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

function readCheck(body,project,suffix,count) {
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
  assert.equal(rows.length,4);
  return rows.map(([,cells]) => {
    const values = [...cells.matchAll(/<td>([^<]+)<\/td>/g)].map(([,value])=>value);
    assert.equal(values.length,count-1);
    return values;
  });
}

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
