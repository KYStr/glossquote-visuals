import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createSystemServer } from './server.mjs';

test('TLS forwarding, owner sign-in and restricted browser sessions', async t => {
  const host = 'demo.example.invalid';
  const origin = 'https://' + host;
  const server = createSystemServer({databasePath:':memory:', publicOrigin:origin});
  t.after(() => server.close());
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  function call(path, cookie='', data, extra = {}) {
    return new Promise((resolve,reject) => {
      const req=request({host:'127.0.0.1',port:server.address().port,path,
        method:data?'POST':'GET', headers:{host,origin,cookie,'content-type':'application/json',
          'x-forwarded-proto':'https', ...extra}}, res=>{
        let body='';
        res.on('data', d=> body+=d);
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:body && JSON.parse(body)}));
      });
      req.on('error',reject);
      req.end(data ? JSON.stringify(data) : undefined);
    });
  }
  const me='/api/team/me';
  assert.equal((await call(me,'',null,{host:'example.invalid'})).status,403);
  assert.equal((await call(me,'',null,{'x-forwarded-proto':'http'})).headers.location,origin+me);
  assert.equal((await call('/api/team/login','',{}, {origin:'https://other.example.invalid'})).status,403);
  const credentials = () => ({username:randomBytes(10).toString('hex'),password:randomBytes(18).toString('hex')});
  const fresh = await call('/api/team/register','',{...credentials(),slug:'ember',name:'Demo team'});
  assert.equal(fresh.status,200);
  const [set]=fresh.headers['set-cookie'];
  assert.match(set,/^__Host-gq_team=[^;]+; Path=\/; HttpOnly; SameSite=Strict; Max-Age=604800; Secure$/);
  const owner = set.split(';')[0];
  const login=credentials();
  const team=await call('/api/team/add',owner,{...login,role:'guest'});
  const id=team.body.members.find(m=>m.role==='guest').id;
  const guest=(await call('/api/team/login','',login)).headers['set-cookie'][0].split(';')[0];
  const response=await call('/api/ember',guest);
  assert.equal(response.body.actor.id,id);
  assert.equal((await call('/api/ember',guest,null,{'if-none-match':response.headers.etag})).status,304);
  const reset={version:0,action:'__reset'};
  assert.equal((await call('/api/ember',guest,reset)).status,403);
  assert.equal((await call('/api/ember',owner,reset,{'x-gq-actor':id})).status,401);
  assert.equal((await call('/api/ember',owner,reset)).status,200);
  assert.equal((await call('/api/ember',guest,null,{'if-none-match':response.headers.etag})).status,200);
  assert.equal((await call('/api/team/remove',owner,{id})).status,200);
  assert.equal((await call('/api/ember',guest)).status,401);
  assert.equal((await call('/api/team/logout',owner,{})).status,200);
  assert.equal((await call(me,owner)).body.user,null);
  let attempt;
  for(let i=0;i<5;i++) attempt=await call('/api/team/register','',{});
  assert.equal(attempt.status,429);
});
