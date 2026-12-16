// node --test edition/worker.test.mjs. All traffic stays inside the mock.
import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './worker.mjs';

const origin = 'https://visuals.glossquote.com';
const backend = 'https://demo.glossquote.com';
const brands = ['morrow','pogo','sill','keyform','pelagic','groove','halo','foldwood','aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom'];
const teamCookie = '__Host-gq_team=' + 't'.repeat(43);
const demoCookie = '__Host-gq_demo=' + 'd'.repeat(43);
const etag = '"' + 'a'.repeat(64) + '-12"';
const actor = 'cd3503d7-5e71-4b5b-80b7-7f94a96c3a51';
const account = {user:{id:actor, role:'owner'}, team:{slug:'sill'}};
const another = {...account, team:{slug:'ember'}};

function fake(t, respond) {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push({url, method:init.method, headers:Object.fromEntries(init.headers),
      body:init.body && JSON.parse(new TextDecoder().decode(init.body)),
      redirect:init.redirect, cache:init.cache});
    return respond?.(sent.at(-1)) ?? Response.json({state:{}, version:12});
  });
  return sent;
}
function request(path, method = 'GET', headers = {}, body) {
  return worker.fetch(new Request(new URL(path, origin), {method,headers,body}), {});
}
function post(path, data, headers = {}) {
  return request(path, 'POST', {Origin:origin, 'Content-Type':'application/json; charset=utf-8', ...headers}, JSON.stringify(data));
}
function privateResponse(response, expected) {
  assert.equal(response.status, expected);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
  assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
  for (const key of ['Location','Access-Control-Allow-Origin','Server','Link']) {
    assert.equal(response.headers.get(key),null);
  }
}

test('existing home, archive, multilingual works and files remain on the asset binding', async t => {
  const sent = fake(t);
  for (const path of ['/','/zh-hant/','/en/archive/','/zh-hant/works/sill/','/assets/index.css','/team/','/404.html']) {
    const req = new Request(origin + path);
    const fallback = new Response('<html>');
    const result = await worker.fetch(req, {ASSETS:{fetch(got){assert.equal(got, req);return fallback;}}});
    assert.equal(result, fallback);
  }
  assert.equal(sent.length, 0);
});

test('six exact read and write paths, no user-supplied destination or credentials', async t => {
  const sent = fake(t);
  for (const slug of brands) {
    const path = '/api/' + slug;
    const headers = {
      Origin:origin, 'Sec-Fetch-Site':'same-origin', Cookie:'preferences=secret; '+teamCookie+'; '+demoCookie+'; other=private',
      Authorization:'Bearer ignored', 'X-Forwarded-For':'192.0.2.1', 'X-Real-IP':'192.0.2.2',
      'Cf-Connecting-Ip':'192.0.2.3', Referer:origin + '/secret', 'X-Unknown':'ignore', 'X-GQ-Actor':actor
    };
    privateResponse(await request(path, 'GET', {...headers,'If-None-Match':etag}), 200);
    const common = {url:backend+path, redirect:'manual', cache:'no-store'};
    const required = {origin:backend,accept:'application/json',cookie:teamCookie+'; '+demoCookie};
    assert.deepEqual(sent.at(-1),{...common,method:'GET',headers:{...required,'if-none-match':etag},body:undefined});
    const body = {action:'place',version:12,payload:{message:'交給朋友的禮物'}};
    privateResponse(await post(path, body, headers), 200);
    assert.deepEqual(sent.at(-1),{...common,method:'POST',headers:{...required,'content-type':'application/json','x-gq-actor':actor},body});
  }
  assert.equal(sent.length, brands.length*2);
});

test('reject wrong site, origin, route and method before any subrequest', async t => {
  const sent = fake(t);
  for (const url of ['http://visuals.glossquote.com/api/sill',backend+'/api/sill',origin+':444/api/pogo']) {
    privateResponse(await request(url),403);
  }
  for (const originValue of ['null',backend,'https://other.example','']) {
    privateResponse(await post('/api/pogo', {}, {Origin:originValue}),403);
    privateResponse(await request('/api/pogo','GET',{Origin:originValue}),403);
  }
  privateResponse(await request('/api/sill','POST',{'Content-Type':'application/json'},'{}'),403);
  privateResponse(await post('/api/sill', {}, {'Sec-Fetch-Site':'cross-site'}),403);
  privateResponse(await request('/api/sill','GET',{Host:'studio.example'}),403);
  for (const path of ['/api','/api/','/api/not-a-work','/api/ember','/api/pogo/','/api/team','/api/team/add/','/api/team/unknown',
      '/api/%73ill','/api/keyform?lang=en','/api/team/me?next=1','/api/sill%2Fextra']) {
    privateResponse(await request(path),404);
  }
  for (const path of ['/api/team/login','/api/team/logout','/api/team/register','/api/team/add','/api/team/remove','/api/team/password']) {
    privateResponse(await request(path),405);
  }
  privateResponse(await post('/api/team/me',{}),405);
  for (const method of ['HEAD','DELETE','OPTIONS','PUT']) privateResponse(await request('/api/groove',method),405);
  assert.equal(sent.length,0);
});

test('JSON size, payload shape, actor and registration are checked before forwarding', async t => {
  const sent = fake(t);
  privateResponse(await request('/api/pogo','POST',{Origin:origin},'{}'),415);
  privateResponse(await request('/api/sill','POST',{Origin:origin,'Content-Type':'application/json'},'not JSON'),400);
  privateResponse(await post('/api/sill', {payload:{text:'花'.repeat(22000)}}),413);
  privateResponse(await post('/api/pelagic', {}, {'Content-Length':'65537'}),413);
  privateResponse(await post('/api/pelagic', {}, {'X-GQ-Actor':'bogus'}),400);
  for (const item of [null,[],1,{token:'unused'},{scope:'studio'},{scope:'visuals'}]) privateResponse(await post('/api/team/login',item),400);
  for (const slug of ['stockroom','ember','SILL','sill/','toString',null]) {
    privateResponse(await post('/api/team/register',{slug}),403);
  }
  assert.equal(sent.length,0);
});

test('session response only emits the scoped host cookie, with an enforced lifetime', async t => {
  const sent = fake(t, call => {
    const resp = Response.json(account,{headers:{'Access-Control-Allow-Origin':'*',Server:'private'}});
    resp.headers.append('Set-Cookie','unrelated=discard; Path=/');
    resp.headers.append('Set-Cookie',demoCookie + '; Path=/');
    resp.headers.append('Set-Cookie','__Host-gq_team=bad; Path=/');
    resp.headers.append('Set-Cookie',teamCookie + '; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Strict');
    if (call.url.endsWith('/login')) {
      const all = resp.headers.getSetCookie();
      resp.headers.getAll = key => {assert.equal(key,'Set-Cookie'); return all;};
    }
    return resp;
  });
  const fields = {username:'qa', password:'fictional-test-data'};
  for (const op of ['register','login','password','add','remove']) {
    const body = op === 'register' ? {...fields, slug:'sill',name:'Test'} : op === 'password' ?
      {current:'sample',password:'test'} : op === 'add' ? {...fields,role:'guest'} : op === 'remove' ? {id:actor} : fields;
    const result = await post('/api/team/'+op,body,{Cookie:teamCookie+'; '+demoCookie, 'X-GQ-Actor':'irrelevant'});
    privateResponse(result,200);
    assert.deepEqual(await result.json(), account);
    assert.equal(sent.at(-1).headers.cookie,teamCookie);
    assert.equal(sent.at(-1).headers['x-gq-actor'],undefined);
    assert.deepEqual(sent.at(-1).body,op === 'login' ? {...body,scope:'visuals'} : body);
    assert.deepEqual(result.headers.getSetCookie(),[teamCookie+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800']);
  }
  assert.equal(sent.filter(entry => entry.url.endsWith('/me')).length,3);
});

test('team logout clears a cookie, signed-out profile remains readable', async t => {
  const sent = fake(t, call => Response.json({user:null},{headers:call.url.endsWith('/logout') ?
    {'Set-Cookie':'__Host-gq_team=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Secure'}:{}}));
  const response = await post('/api/team/logout',{}, {Cookie:teamCookie});
  assert.deepEqual(response.headers.getSetCookie(),['__Host-gq_team=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0']);
  assert.deepEqual(await (await request('/api/team/me')).json(), {user:null});
  assert.equal(sent.length,2);
});

test('another catalog cannot sign in, expose its roster, or mutate via Visuals', async t => {
  const sent = fake(t,()=> Response.json(another,{headers:{'Set-Cookie':teamCookie+'; Path=/; Secure'}}));
  for (const op of ['login','me','add','remove','password']) {
    const res = op === 'me' ? await request('/api/team/me','GET',{Cookie:teamCookie}) : await post('/api/team/'+op,{}, {Cookie:teamCookie});
    privateResponse(res,403);
    assert.equal(res.headers.has('Set-Cookie'),false);
    assert.deepEqual(Object.keys(await res.json()),['error']);
  }
  assert.equal(sent.filter(f=>f.method==='POST').length,1);
});

test('anonymous sandbox, etag polling and bodyless 304 survive', async t => {
  const sent = fake(t, call => {
    if (call.headers['if-none-match']) return new Response(null,{status:304,headers:{ETag:etag}});
    const resp = Response.json({version:12},{headers:{ETag:etag}});
    resp.headers.append('Set-Cookie',demoCookie+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800');
    resp.headers.append('Set-Cookie',teamCookie+'; Secure');
    return resp;
  });
  const first = await request('/api/morrow','GET',{Cookie:'__Host-gq_team=bad; invalid=opaque'});
  assert.equal(sent[0].headers.cookie,undefined);
  assert.deepEqual(first.headers.getSetCookie(), [demoCookie + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800']);
  assert.equal(first.headers.get('ETag'),etag);
  const second = await request('/api/morrow','GET',{Cookie:demoCookie,'If-None-Match':'W/'+etag});
  privateResponse(second,304);
  assert.equal(second.body,null);
  assert.equal(second.headers.get('ETag'),etag);
  assert.equal(sent[1].headers['if-none-match'],etag);
});

test('upstream business errors survive, redirects and non-JSON errors never leak', async t => {
  const sent = fake(t,call=>{
    const action = call.body.action;
    if (action === 'offline') throw new Error('Internal diagnostics');
    if (action === 'html') return new Response('<html>service page</html>',{status:503});
    if (action === 'redirect') return Response.redirect('https://other.example/',307);
    return Response.json({error:'Check order'}, {status:Number(action),headers:{Link:'unsafe',Location:'/unsafe'}});
  });
  for (const action of ['401','403','409','422','429']) {
    const result = await post('/api/keyform',{action});
    privateResponse(result,Number(action));
    assert.deepEqual(await result.json(),{error:'Check order'});
  }
  for (const action of ['offline','html','redirect']) {
    const result = await post('/api/keyform',{action});
    privateResponse(result,502);
    assert.doesNotMatch(await result.text(),/Internal diagnostics|other\.example|service page/);
  }
  assert.equal(sent.length,8);
});
