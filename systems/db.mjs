import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Both stores use the same SQL. Only static statements are accepted by the
// callers below. All runtime values are supplied separately as parameters.
const schema = [
  `CREATE TABLE IF NOT EXISTS demos (
    sandbox TEXT NOT NULL, slug TEXT NOT NULL, version INTEGER NOT NULL,
    data TEXT NOT NULL, updated BIGINT NOT NULL, PRIMARY KEY (sandbox, slug)
  )`,
  'CREATE INDEX IF NOT EXISTS demos_updated ON demos(updated)',
  `CREATE TABLE IF NOT EXISTS gq_teams (
    id TEXT PRIMARY KEY, slug TEXT NOT NULL, name TEXT NOT NULL,
    active_at BIGINT NOT NULL, audit TEXT NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 0, data TEXT
  )`,
  'CREATE INDEX IF NOT EXISTS gq_team_age ON gq_teams(active_at)',
  `CREATE TABLE IF NOT EXISTS gq_members (
    id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES gq_teams(id) ON DELETE CASCADE,
    username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner','staff','guest'))
  )`,
  'CREATE INDEX IF NOT EXISTS gq_roster ON gq_members(team_id)',
  `CREATE TABLE IF NOT EXISTS gq_sessions (
    digest TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES gq_members(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS gq_member_sessions ON gq_sessions(member_id)',
  'CREATE INDEX IF NOT EXISTS gq_session_age ON gq_sessions(expires_at)',
];

export async function postgresConnection(url, searchPath) {
  const { default: postgres } = await import('postgres');
  const options = { max: 4, idle_timeout: 30, connect_timeout: 5, onnotice: () => {} };
  if (searchPath) {
    if (!/^gq_test_[a-f0-9]{32}$/.test(searchPath)) throw new Error('Invalid test schema');
    options.connection = { search_path: searchPath };
  }
  return url === 'peer'
    ? postgres({ ...options, host: '/var/run/postgresql', database: 'gqsystems', username: 'gqsystems' })
    : postgres(url, options);
}

function postgresStore(pool) {
  return {
    tx(fn) {
      return pool.begin(async sql => {
        const query = (statement, ...values) => {
          let index = 0;
          const text = statement.replaceAll('?', () => '$' + ++index);
          return sql.unsafe(text, values);
        };
        return fn(query);
      });
    },
    close: () => pool.end({ timeout: 5 }),
  };
}

// Async transaction callbacks must never overlap on a synchronous SQLite file,
// including two servers in one Node process opening the same path.
const tails = new Map();
async function sqliteStore(path) {
  const { DatabaseSync } = await import('node:sqlite');
  const key = path === ':memory:' ? Symbol() : resolve(path);
  if (path !== ':memory:') mkdirSync(dirname(key), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL;');
  const query = (statement, ...values) =>
    db.prepare(statement.replace(/ FOR UPDATE$/, '')).all(...values);
  function serial(fn) {
    const task = (tails.get(key) ?? Promise.resolve()).then(fn);
    const tail = task.catch(() => {});
    tails.set(key, tail);
    tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    return task;
  }
  return {
    tx: fn => serial(async () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const value = await fn(query);
        db.exec('COMMIT');
        return value;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }),
    close: () => serial(() => db.close()),
  };
}

export async function openDatabase({ databasePath, postgresUrl, testSchema }) {
  const store = postgresUrl
    ? postgresStore(await postgresConnection(postgresUrl, testSchema))
    : await sqliteStore(databasePath);
  try {
    await store.tx(async query => {
      for (const statement of schema) await query(statement);
    });
    return store;
  } catch (error) {
    await store.close();
    throw error;
  }
}
