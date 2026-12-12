import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const projects = new Set(['ember', 'stockroom', 'bloom', 'relay', 'kiln', 'proof']);
const cookieName = 'gq_demo';
const lifetime = 7 * 24 * 60 * 60;
const requestLimit = 64 * 1024;
const stateLimit = 1024 * 1024;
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
  'Cache-Control': 'no-store',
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

function checkSource(request, host) {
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

// Establish the sandbox on HTML navigation, before the page starts issuing concurrent reads.
function sandbox(request, response) {
  const cookie = request.headers.cookie?.split(';').map(item => item.trim())
    .find(item => item.startsWith(cookieName + '='));
  let token = cookie?.slice(cookieName.length + 1);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    token = randomBytes(32).toString('base64url');
    response.setHeader('Set-Cookie', cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + lifetime);
  }
  return createHash('sha256').update(token).digest('hex');
}

async function readCommand(request) {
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
  const { action, version, payload = {} } = body ?? {};
  if (!Number.isSafeInteger(version) || version < 0 || typeof action !== 'string' ||
      !action.trim() || action.length > 80 || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new RequestError(422, '請檢查操作與欄位內容。 / Invalid command.');
  }
  return { action, version, payload };
}

function encodeState(state) {
  if (!state || typeof state !== 'object' || typeof state.then === 'function') {
    throw new Error('Invalid domain state');
  }
  const encoded = JSON.stringify(state);
  if (Buffer.byteLength(encoded) > stateLimit) {
    throw new RequestError(422, '展示空間已滿，請重設後再試。 / Reset this demo to free space.');
  }
  return encoded;
}

function openStore(databasePath) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });
  const db = new DatabaseSync(databasePath);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS demos (
      sandbox TEXT NOT NULL, slug TEXT NOT NULL,
      version INTEGER NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL,
      PRIMARY KEY (sandbox, slug)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS demos_updated ON demos(updated);
  `);
  const read = db.prepare('SELECT version, data FROM demos WHERE sandbox = ? AND slug = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO demos VALUES (?, ?, 0, ?, ?)');
  const update = db.prepare(`
    UPDATE demos SET version = version + 1, data = ?, updated = ?
    WHERE sandbox = ? AND slug = ? AND version = ?
  `);
  const expire = db.prepare('DELETE FROM demos WHERE updated < ?');
  let nextCleanup = 0;
  function access(session, slug, domain, command) {
    const now = Date.now();
    if (now >= nextCleanup) {
      expire.run(now - lifetime * 1000);
      nextCleanup = now + 3600000;
    }
    let row = read.get(session, slug);
    if (!row) {
      if (command) throw conflict();
      insert.run(session, slug, encodeState(domain.seed()), now);
      row = read.get(session, slug);
    }
    const current = JSON.parse(row.data);
    if (!command) return { state: current, version: row.version };
    const { action, payload, version } = command;
    if (version !== row.version) throw conflict();
    let state;
    if (action === '__reset') {
      state = domain.seed();
    } else {
      try {
        state = domain.apply(current, action, payload);
      } catch (error) {
        if (error.constructor !== Error) throw error;
        throw new RequestError(422, error.message);
      }
    }
    // One conditional write is the commit point, including across server instances.
    const saved = update.run(encodeState(state), now, session, slug, version);
    if (!saved.changes) throw conflict();
    return { state, version: version + 1 };
  }
  return { access, close: () => db.close() };
}

async function serveFile(request, response, publicRoot, pathname) {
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
  const data = await readFile(target);
  if (extension === '.html') sandbox(request, response);
  else response.setHeader('Cache-Control', 'no-cache');
  response.writeHead(200, { 'Content-Type': contentTypes[extension], 'Content-Length': data.length });
  response.end(request.method === 'HEAD' ? undefined : data);
}

export function createSystemServer({
  host = '127.0.0.1',
  root = import.meta.dirname,
  databasePath = resolve(root, '../.runs/systems/demo.sqlite'),
} = {}) {
  const store = openStore(databasePath);
  const publicRoot = resolve(root, 'public');
  const server = createServer(async (request, response) => {
    for (const [key, value] of Object.entries(headers)) response.setHeader(key, value);
    try {
      checkSource(request, host);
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
        const slug = pathname.slice(5);
        if (!projects.has(slug)) throw notFound();
        if (!['GET', 'POST'].includes(request.method)) {
          response.setHeader('Allow', 'GET, POST');
          throw new RequestError(405, '不支援此方法。 / Method not allowed.');
        }
        const command = request.method === 'POST' ? await readCommand(request) : null;
        const domain = await import(pathToFileURL(resolve(root, 'domains', slug + '.mjs')).href);
        const result = store.access(sandbox(request, response), slug, domain, command);
        return json(response, 200, result);
      }
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.setHeader('Allow', 'GET, HEAD');
        throw new RequestError(405, '不支援此方法。 / Method not allowed.');
      }
      await serveFile(request, response, publicRoot, pathname);
    } catch (error) {
      if (error instanceof RequestError) return json(response, error.status, { error: error.message });
      if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ERR_MODULE_NOT_FOUND'].includes(error.code)) {
        return json(response, 404, { error: notFound().message });
      }
      console.error('System request failed:', error.code ?? error.name);
      json(response, 500, { error: '服務暫時無法使用，請稍後再試。 / Please try again later.' });
    }
  });
  server.once('close', store.close);
  return server;
}

if (import.meta.main) {
  const host = process.env.GQ_HOST || '127.0.0.1';
  const port = Number(process.env.GQ_PORT || 4178);
  const server = createSystemServer({ host, databasePath: process.env.GQ_DB_PATH || undefined });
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
