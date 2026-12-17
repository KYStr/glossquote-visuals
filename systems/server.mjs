import { createHash, randomBytes } from 'node:crypto';
import { openWorkspace } from './workspace.mjs';
import { publicDocument, studioHome, studioOrigin } from './domains/studio-pages.mjs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const projects = new Set(['ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof', 'morrow', 'pogo', 'sill','keyform','pelagic','groove','halo','foldwood','aperture','forma','ridge','patch','sillage','bonbon','turbine','stillroom','loaf','stay']);
const cookieName = 'gq_demo';
const lifetime = 7 * 24 * 60 * 60;
const requestLimit = 64 * 1024;

const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};
const headers = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const notFound = () => new RequestError(404, '無此頁面或作品。 / Not found.');
const conflict = () => new RequestError(409, '資料已變動，請重新整理後再試。 / Refresh to load the latest version.');

function json(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
}

function checkSource(request, host, originUrl) {
  if (originUrl) {
    if (request.headers.host !== originUrl.host ||
        ((request.headers.origin || request.method === 'POST') && request.headers.origin !== originUrl.origin)) {
      throw new RequestError(403, '請從本站操作。 | Same-origin requests only.');
    }
    return;
  }
  const { localAddress, localPort } = request.socket;
  const candidates = ['localhost', '127.0.0.1', '::1', host, localAddress.replace(/^::ffff:/, '')];
  const allowed = candidates.map(name => {
    const hostname = name.includes(':') ? '[' + name + ']' : name;
    return hostname + (localPort === 80 ? '' : ':' + localPort);
  });
  const authority = request.headers.host?.toLowerCase();
  const origin = request.headers.origin;
  if (!allowed.includes(authority) || (origin && origin !== 'http://' + authority)) {
    throw new RequestError(403, '請從本站操作。 / Same-origin requests only.');
  }
}

function cookie(request, name) {
  return request.headers.cookie?.split(';').map(item => item.trim()).find(item =>
    item.startsWith(name + '='))?.slice(name.length + 1) || '';
}

function setCookie(response, name, token) {
  const secure = response.secure ? '; Secure' : '';
  response.appendHeader('Set-Cookie', name + '=' + (token || '') +
    '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (token ? lifetime : 0) + secure);
}

function sandbox(request, response) {
  const name = response.secure ? '__Host-gq_demo' : cookieName;
  let token = cookie(request, name);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    token = randomBytes(32).toString('base64url');
    setCookie(response, name, token);
  }
  return createHash('sha256').update(token).digest('hex');
}

function makeLimiter() {
  const buckets = new Map();
  let nextSweep = 0;
  return (name, key, limit, interval = 60000) => {
    const now = Date.now();
    if (now >= nextSweep) {
      nextSweep = now + 30000;
      for (const [id, bucket] of buckets) if (bucket.until <= now) buckets.delete(id);
    }
    const id = name + ':' + key;
    let bucket = buckets.get(id);
    if (!bucket || bucket.until <= now) {
      bucket = { count: 0, until: now + interval };
      if (buckets.size < 10000) buckets.set(id, bucket);
      else bucket.count = limit;
    }
    if (++bucket.count > limit) throw new RequestError(429, '操作過於頻繁，請稍後再試。 | Too many requests. Try again later.');
  };
}

async function readBody(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, '需要 JSON 格式。 / Expected JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > requestLimit) throw new RequestError(413, '輸入過長。 / Input is too large.');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new RequestError(400, '無法讀取 JSON。 / Malformed JSON.');
  }
  return body;
}

async function readCommand(request) {
  const { action, version, payload = {} } = (await readBody(request)) ?? {};
  if (!Number.isSafeInteger(version) || version < 0 || typeof action !== 'string' ||
      !action.trim() || action.length > 80 || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new RequestError(422, '請檢查操作與欄位內容。 / Invalid command.');
  }
  return { action, version, payload };
}

// Shape the desk response only. Fulfilment still uses the complete stored
// record to verify the code presented by the customer.
function ownerView(slug, state, ownerId) {
  if (slug !== 'bonbon' && slug !== 'stillroom') return state;
  const customer = slug === 'bonbon' ? 'member' : 'buyer';
  const visible = row => row.sample === true || row[customer] === ownerId;
  const deskRow = row => {
    if (visible(row)) return row;
    const {code, requestId, ...details} = row;
    return details;
  };
  const orders = state.orders.map(deskRow);
  if (slug === 'bonbon') return {...state, orders, rewards:state.rewards.map(deskRow)};
  return {...state, orders, shelves:state.shelves.filter(visible)};
}

function guarded(slug, domain, expectedActor) {
  function limited(actor) { return actor.role !== 'owner' && actor.role !== 'demo'; }
  return {
    seed: domain.seed,
    project(state, actor) {
      if (actor.role === 'owner') return ownerView(slug, state, actor.id);
      if (actor.role === 'demo') return state;
      if (!domain.project) throw new RequestError(403, '沒有讀取權限。 | Access denied.');
      return domain.project(state, actor);
    },
    run(state, { action, payload }, actor) {
      if (expectedActor && expectedActor !== actor.id) {
        throw new RequestError(401, '已切換帳號，請重新載入。 | Account changed. Reload this page.');
      }
      if (limited(actor) && (action === '__reset' || domain.authorize?.(state,action,payload,actor) !== true)) {
        throw new RequestError(403, '沒有執行權限。 | Access denied.');
      }
      if (action === '__reset') return domain.seed();
      try {
        return domain.apply(state, action, payload, actor);
      } catch (error) {
        if (error.constructor !== Error) throw error;
        throw new RequestError(422, error.message);
      }
    }
  };
}

async function serveFile(request, response, publicRoot, pathname, canonicalHost) {
  const file = resolve(publicRoot, '.' + pathname);
  const info = await stat(file);
  if (info.isDirectory() && !pathname.endsWith('/')) {
    response.writeHead(308, { Location: request.url.replace(/(\?|$)/, '/$1') });
    return response.end();
  }
  const target = await realpath(info.isDirectory() ? resolve(file, 'index.html') : file);
  const local = relative(publicRoot, target);
  const extension = extname(target).toLowerCase();
  if (isAbsolute(local) || local.split(sep).some(part => part.startsWith('.')) || !contentTypes[extension]) {
    throw notFound();
  }
  let data = await readFile(target);
  if (extension === '.html') {
    if ((pathname === '/' || pathname === '/index.html') && local === 'index.html' && data.includes('<!-- studio-guides -->')) {
      const english = new URL(request.url, studioOrigin).searchParams.get('lang') === 'en';
      data = Buffer.from(studioHome(data.toString('utf8'),english));
      if (canonicalHost && (request.url === '/' || request.url === '/?lang=en')) {
        response.removeHeader('X-Robots-Tag');
      }
    }
    sandbox(request, response);
    if (!response.secure && /^\/(?:(?:zh-hant|en)\/works\/)?forma\/(?:index\.html)?$/.test(pathname)) {
      response.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), xr-spatial-tracking=(self)');
    }
  }
  else response.setHeader('Cache-Control', 'no-cache');
  response.writeHead(200, { 'Content-Type': contentTypes[extension], 'Content-Length': data.length });
  response.end(request.method === 'HEAD' ? undefined : data);
}

export function createSystemServer({
  host = '127.0.0.1',
  root = import.meta.dirname,
  publicRoot = resolve(root, 'public'),
  databasePath = resolve(root, '../.runs/systems/demo.sqlite'),
  postgresUrl, publicOrigin,
} = {}) {
  const originUrl = publicOrigin && new URL(publicOrigin);
  if (originUrl && (originUrl.protocol !== 'https:' || originUrl.origin !== publicOrigin || host !== '127.0.0.1')) {
    throw new Error('Expected loopback listener with an HTTPS public origin.');
  }
  const authCookie = originUrl ? '__Host-gq_team' : 'gq_team';
  const enforce = makeLimiter();
  const workspace = openWorkspace({ databasePath, postgresUrl });
  workspace.catch(() => console.error('Workspace unavailable'));
  const server = createServer(async (request, response) => {
    for (const [key, value] of Object.entries(headers)) response.setHeader(key, value);
    try {
      checkSource(request, host, originUrl);
      response.secure = Boolean(originUrl);
      if (originUrl) {
        if (request.headers['x-forwarded-proto'] !== 'https' && request.url.startsWith('/')) {
          response.writeHead(308, { Location: originUrl.origin + request.url });
          return response.end();
        }
        response.setHeader('Strict-Transport-Security', 'max-age=2592000');
      }
      let pathname;
      try {
        pathname = decodeURIComponent(request.url.split('?')[0]);
      } catch {
        throw notFound();
      }
      if (!pathname.startsWith('/') || pathname.includes('//') || /[\\:\x00-\x1f]/.test(pathname) ||
          pathname.split('/').some(segment => segment.startsWith('.') || /[. ]$/.test(segment))) {
        throw notFound();
      }
      if (pathname.startsWith('/api/')) {
        const ip = request.headers['cf-connecting-ip'] || request.socket.remoteAddress;
        const post = request.method === 'POST';
        const token = cookie(request, authCookie);
        if (originUrl) {
          enforce('all', ip, 300);
          if (post) enforce('post', ip, 90);
        }
        const store = await workspace;
        if (pathname.startsWith('/api/team/')) {
          const op = pathname.slice(10);
          if (request.method !== (op === 'me' ? 'GET' : 'POST')) {
            throw new RequestError(405, '不支援此方法。 | Method not allowed.');
          }
          const body = post ? await readBody(request) : {};
          if (originUrl && post && op !== 'logout') {
            enforce('auth', ip, 30);
            if (op === 'register') {
              enforce('create', ip, 5, 600000);
              enforce('new', 'global', 80, 600000);
            }
            if (op === 'login') {
              enforce('login', ip, 20);
              enforce('user', String(body?.username ?? '').trim().toLowerCase().slice(0,32), 10);
            }
          }
          const result = await store.account(op, body, token);
          if (result.token !== undefined) setCookie(response, authCookie, result.token);
          return json(response, 200, result.data);
        }
        const slug = pathname.slice(5);
        if (!projects.has(slug)) throw notFound();
        if (!['GET', 'POST'].includes(request.method)) {
          response.setHeader('Allow', 'GET, POST');
          throw new RequestError(405, '不支援此方法。 / Method not allowed.');
        }
        const command = request.method === 'POST' ? await readCommand(request) : null;
        const domain = await import(pathToFileURL(resolve(root, 'domains', slug + '.mjs')).href);
        const session = token ? '' : sandbox(request, response);
        const result = await store.access(token, session, slug, guarded(slug, domain, request.headers['x-gq-actor']), command);
        if (result.actor.role === 'demo') delete result.actor;
        const etag = '"' + (result.actor?.id || session) + '-' + result.version + '"';
        response.setHeader('ETag', etag);
        if (!post && request.headers['if-none-match'] === etag) {
          response.writeHead(304);
          return response.end();
        }
        return json(response, 200, result);
      }
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.setHeader('Allow', 'GET, HEAD');
        throw new RequestError(405, '不支援此方法。 / Method not allowed.');
      }
      const canonicalHost = originUrl?.origin === studioOrigin;
      const page = publicDocument(request.url);
      if (page) {
        if (canonicalHost) response.removeHeader('X-Robots-Tag');
        response.writeHead(200, {
          'Content-Type': page.type + '; charset=utf-8',
          'Content-Length': Buffer.byteLength(page.body),
          'Cache-Control': 'no-cache',
        });
        return response.end(request.method === 'HEAD' ? undefined : page.body);
      }
      await serveFile(request, response, publicRoot, pathname, canonicalHost);
    } catch (error) {
      if (error instanceof RequestError || [401,403,404,409,422,429].includes(error.status)) return json(response, error.status, { error: error.message });
      if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ERR_MODULE_NOT_FOUND'].includes(error.code)) {
        return json(response, 404, { error: notFound().message });
      }
      console.error('System request failed:', error.code ?? error.name);
      json(response, 500, { error: '服務暫時無法使用，請稍後再試。 / Please try again later.' });
    }
  });
  server.ready = workspace.then(() => true, () => false);
  server.once('close', () => workspace.then(store => store.close(), () => {}));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const host = process.env.GQ_HOST || '127.0.0.1';
  const port = Number(process.env.GQ_PORT || 4178);
  const server = createSystemServer({ host, databasePath: process.env.GQ_DB_PATH || undefined,
    postgresUrl: process.env.GQ_POSTGRES, publicOrigin: process.env.GQ_ORIGIN });
  if (!await server.ready) process.exit(1);
  server.on('error', error => {
    console.error('Cannot start GlossQuote Systems:', error.code);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('GlossQuote Systems http://' + (host.includes(':') ? '[' + host + ']' : host) + ':' + server.address().port + '/');
  });
  process.once('SIGINT', () => server.close());
  process.once('SIGTERM', () => server.close());
}
