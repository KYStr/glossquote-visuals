// The public Worker serves the brand APIs only. The Studio service owns
// authentication, validation, optimistic locking and all persistent data.
const site = 'https://visuals.glossquote.com';
const studio = 'https://demo.glossquote.com';
const brands = new Set(['morrow', 'pogo', 'sill', 'keyform', 'pelagic', 'groove', 'halo', 'foldwood', 'aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom']);
const teamFields = new Map([
  ['register', ['name', 'slug', 'username', 'password']],
  ['login', ['username', 'password']], ['logout', []],
  ['password', ['current', 'password']], ['add', ['role', 'username', 'password']],
  ['remove', ['id']]
]);
const limit = 64 * 1024;
const privacy = {
  'Cache-Control':'private, no-store',
  'Cross-Origin-Resource-Policy':'same-origin',
  'X-Content-Type-Options':'nosniff',
  'X-Robots-Tag':'noindex, nofollow'
};
const fail = (status, error) => Response.json({error}, {status, headers:privacy});
const wrongTeam = () => fail(403, '請到 Studio 登入這個團隊。 | Sign in to this team on Studio.');
const badGateway = () => fail(502, '暫時無法連線，請稍後再試。 | Service unavailable. Please try again.');
const invalid = () => fail(400, '請檢查輸入欄位。 | Check the input fields.');

// No untrusted header collection or URL is ever reused for the upstream fetch.
function headersFor(request, team) {
  const headers = new Headers({Origin:studio, Accept:'application/json'});
  const cookies = new Map();
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const match = /^(__Host-gq_(team|demo))=([A-Za-z0-9_-]{43})$/.exec(part.trim());
    if (match && !(team && match[2] === 'demo')) cookies.set(match[1], match[0]);
  }
  if (cookies.size) headers.set('Cookie', [...cookies.values()].join('; '));
  if (!team) {
    if (request.method === 'GET') {
      const etag = request.headers.get('If-None-Match');
      if (etag && /^(?:W\/)?"[a-f0-9-]{36,64}-\d{1,16}"$/.test(etag)) {
        headers.set('If-None-Match', etag.replace(/^W\//,''));
      }
    } else {
      const actor = request.headers.get('X-GQ-Actor');
      if (actor !== null) {
        if (!/^(demo|[a-f0-9-]{36})$/.test(actor)) return null;
        headers.set('X-GQ-Actor', actor);
      }
    }
  }
  return headers;
}

async function command(request, op) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return fail(415, '需要 JSON 格式。 | Expected JSON.');
  }
  const tooLarge = () => fail(413, '輸入過長。 | Input is too large.');
  if (Number(request.headers.get('Content-Length')) > limit) return tooLarge();
  if (!request.body || request.headers.has('Content-Encoding')) return invalid();
  const buffer = new Uint8Array(limit);
  let size = 0, body;
  try {
    const reader = request.body.getReader();
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (size + value.length > limit) {
        await reader.cancel();
        return tooLarge();
      }
      buffer.set(value, size);
      size += value.length;
    }
    body = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0, size)));
  } catch { return invalid(); }
  const fields = op ? teamFields.get(op) : ['action','version','payload'];
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !fields.includes(key))) return invalid();
  if (op === 'register' && !brands.has(body.slug)) return wrongTeam();
  // Scope the login before Studio issues a session or records a successful sign-in.
  // The public login fields above never permit callers to supply this restriction.
  if (op === 'login') {
    const scoped = new TextEncoder().encode(JSON.stringify({...body, scope:'visuals'}));
    return scoped.byteLength <= limit ? scoped : tooLarge();
  }
  return buffer.subarray(0, size);
}

function copySession(from, to, team) {
  // workerd exposes getAll for Set-Cookie; Node uses the standard accessor.
  const cookies = from.getAll ? from.getAll('Set-Cookie') : from.getSetCookie();
  const name = team ? '__Host-gq_team' : '__Host-gq_demo';
  for (const line of cookies) {
    const first = line.split(';',1)[0];
    if (!first.startsWith(name + '=')) continue;
    const token = first.slice(name.length + 1);
    if (token && !/^[a-zA-Z0-9_-]{43}$/.test(token)) continue;
    // Do not copy Domain, arbitrary lifetimes, or other upstream attributes.
    to.append('Set-Cookie', first + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + (token ? 604800 : 0));
  }
}

async function forward(request, path, brand, op) {
  const method = request.method;
  const headers = headersFor(request, !!op);
  if (!headers) return invalid();
  const options = {method, headers, redirect:'manual', cache:'no-store'};
  if (method === 'POST') {
    const data = await command(request, op);
    if (data instanceof Response) return data;
    // A separate origin hosts the other Studio teams. Check account scope
    // before changing passwords or membership, even for a manually supplied token.
    if (['password', 'add', 'remove'].includes(op)) {
      const me = await fetch(studio + '/api/team/me', {...options, method:'GET'});
      if (me.status !== 200) return badGateway();
      const viewer = await me.json();
      if (!viewer?.user) return fail(401, '請重新登入。 | Please sign in again.');
      if (!brands.has(viewer.team?.slug)) return wrongTeam();
    }
    headers.set('Content-Type','application/json');
    options.body = data;
  }
  const response = await fetch(studio + path, options);
  const {status} = response;
  const unchanged = status === 304 && brand && method === 'GET';
  if (response.redirected || (!unchanged && (status >= 300 && status < 400 ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get('Content-Type') || '')))) {
    return badGateway();
  }
  const outgoing = new Headers(privacy);
  if (brand && response.headers.has('ETag')) outgoing.set('ETag', response.headers.get('ETag'));
  if (unchanged) return new Response(null, {status, headers:outgoing});
  if (op && response.ok) {
    const account = await response.json();
    const signedOut = (op === 'me' || op === 'logout') && account.user === null;
    if (!signedOut && !brands.has(account.team?.slug)) return wrongTeam();
    copySession(response.headers, outgoing, true);
    return Response.json(account, {status, headers:outgoing});
  }
  if (brand) copySession(response.headers, outgoing, false);
  outgoing.set('Content-Type','application/json; charset=utf-8');
  return new Response(response.body, {status, headers:outgoing});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path !== '/api' && !path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin');
    const fetchSite = request.headers.get('Sec-Fetch-Site');
    const host = request.headers.get('Host');
    if (url.origin !== site || url.username || url.password ||
        (host !== null && !/^visuals\.glossquote\.com(?::443)?$/i.test(host)) ||
        ((origin !== null || request.method === 'POST') && origin !== site) ||
        (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) {
      return fail(403, '請從本站操作。 | Same-origin requests only.');
    }
    const brand = brands.has(path.slice('/api/'.length));
    const op = path.startsWith('/api/team/') ? path.slice('/api/team/'.length) : '';
    if (url.search || url.hash || (!brand && op !== 'me' && !teamFields.has(op))) {
      return fail(404, '找不到此功能。 | Not found.');
    }
    if (brand ? !['GET', 'POST'].includes(request.method) : request.method !== (op === 'me' ? 'GET' : 'POST')) {
      return fail(405, '不支援此方法。 | Method not allowed.');
    }
    try { return await forward(request, path, brand, op); }
    catch { return badGateway(); }
  }
};
