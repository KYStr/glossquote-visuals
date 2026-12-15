// node systems/flows/stage-teams.mjs [loaf stay halo foldwood aperture]
// No GQ_BASE_URL = a new in-memory loopback server. An authorized live run
// registers one disposable team per selected site. Never print login material.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';

const demo = 'https://demo.glossquote.com';
const visuals = 'https://visuals.glossquote.com';
const deployments = new Map([[demo, ['loaf', 'stay']], [visuals, ['halo', 'foldwood', 'aperture']]]);
const target = process.env.GQ_BASE_URL?.replace(/\/$/, '');
assert(!process.env.GQ_BASE_URL || deployments.has(target), 'Unexpected deployment origin');
const hex = bytes => randomBytes(bytes).toString('hex');
const credentials = () => ({username:'qa_' + hex(9), password:hex(20)});

let server, origin = target;
function session(role) {
  let cookie, actor;
  const cookieName = target ? '__Host-gq_team=' : 'gq_team=';
  return async function request(path, body, expected = 200) {
    const label = role + ' ' + path + (body?.action ? ' ' + body.action : '');
    const headers = {Origin:origin, 'Content-Type':'application/json'};
    if (cookie) headers.Cookie = cookie;
    if (actor && body?.action) headers['X-GQ-Actor'] = actor;
    const response = await fetch(origin + '/api/' + path, {
      method:body ? 'POST' : 'GET', headers, body:JSON.stringify(body),
      redirect:'error', signal:AbortSignal.timeout(15000),
    });
    assert.equal(response.status, expected, label);
    assert.match(response.headers.get('cache-control') || '', /no-store/i, label + ' cache policy');
    const data = await response.json();
    if (expected !== 200) {
      assert(data.error && !data.state && !data.user, label + ' response exposed team data');
      return;
    }
    if (path === 'team/register' || path === 'team/login') {
      const header = response.headers.getSetCookie().find(value => value.startsWith(cookieName));
      assert(header && /; HttpOnly/i.test(header) && /; SameSite=Strict/i.test(header) &&
        (!target || /; Secure/i.test(header)), label + ' invalid session cookie');
      cookie = header.split(';')[0];
      assert(data.user?.role === role && data.user.id, label + ' wrong login');
      actor = data.user.id;
      if (role !== 'owner') assert(!data.members && !data.audit, label + ' exposed owner data');
    } else if (!path.startsWith('team/')) {
      assert(data.actor?.role === role && data.actor.id === actor, label + ' wrong actor');
    }
    return data;
  };
}

async function exercise(slug) {
  const owner = session('owner');
  const name = 'StageQA-' + hex(8);
  if (target) console.log('Disposable fixture', slug, name);
  const team = await owner('team/register', {slug, name, ...credentials()});
  assert(team.team.slug === slug && team.team.name === name && team.members.length === 1, 'New team scope');

  async function invite(role) {
    const login = credentials();
    const roster = await owner('team/add', {role, ...login});
    const request = session(role);
    const {user} = await request('team/login', login);
    assert(roster.members.some(row => row.id === user.id && row.role === role), 'Roster membership');
    return {request, id:user.id};
  }
  const {request:staff, id:staffId} = await invite('staff');
  await staff('team/add', {role:'staff', ...credentials()}, 403);
  await staff(deployments.get(visuals).includes(slug) ? 'morrow' : 'ember', undefined, 403);
  const initial = await owner(slug);
  let version = initial.version;
  const writes = [];
  const command = (action, payload, at = version) => ({
    version:at, action, payload:slug === 'loaf' ? {...payload, epoch:initial.state.epoch} : payload,
  });
  async function read(who) {
    const snapshot = await who(slug);
    assert.equal(snapshot.version, version, slug + ' lost sync');
    return snapshot.state;
  }
  async function write(who, action, payload) {
    const result = await who(slug, command(action, payload));
    assert.equal(result.version, ++version, action + ' version');
    writes.push({action, payload});
    return result.state;
  }
  const reject = (who, action, payload, status, at) => who(slug, command(action, payload, at), status);
  await reject(staff, '__reset', {}, 403);
  const ctx = {owner, staff, staffId, read, write, reject, before:initial.version};
  if (slug === 'stay') {
    await owner('team/add', {role:'guest', ...credentials()}, 403);
  } else {
    const {request:guest, id:guestId} = await invite('guest');
    const {request:other} = await invite('guest');
    await reject(guest, '__reset', {}, 403);
    Object.assign(ctx, {guest, guestId, other});
  }
  await sites[slug](ctx);

  // Rejected requests must neither increment the version nor enter the audit.
  const {audit, members} = await owner('team/me');
  assert.equal(members.length, slug === 'stay' ? 2 : 4, 'Unexpected membership');
  const actions = audit.map(e => e.action).filter(op => op.startsWith('app:')).reverse();
  assert.deepEqual(actions, writes.map(({action}) => 'app:' + action));
  const finalState = await read(owner);
  await owner('team/remove', {id:staffId});
  await staff(slug, undefined, 401);
  const {action, payload} = writes.at(-1);
  await reject(staff, action, payload, 401);
  assert.deepEqual(await read(owner), finalState, 'Revoked staff changed state');
  console.log('PASS', slug, writes.map(w => w.action).join(' -> '),
    slug === 'stay' ? 'staff only' : 'guest isolation', 'roles, stale writes, audit, revocation');
}

function one(rows, id) {
  const matches = rows.filter(row => row.id === id);
  assert.equal(matches.length, 1, 'Expected one matching record');
  return matches[0];
}

async function loaf({owner, staff, guest, guestId, other, read, write, reject, before}) {
  const initial = await read(guest);
  assert.equal(initial.orders.length, 0);
  const date = Object.keys(initial.free).sort().at(-2);
  const shop = 'daan';
  const order = {key:randomUUID(), date, shop, items:{croissant:2, bagel:1}};
  const placed = await write(guest, 'placeOrder', order);
  assert.equal(placed.orders.length, 1);
  const [{id, rev, code, total, phase}] = placed.orders;
  assert.equal(phase, 'open');
  assert.match(code, /^\d{4}$/);
  assert.equal(total, 215);
  assert.equal(initial.free[date].croissant - placed.free[date].croissant, 2);
  assert.equal(initial.free[date].bagel - placed.free[date].bagel, 1);
  async function isolated() {
    const view = await read(other);
    const json = JSON.stringify(view);
    assert(!view.orders.length && ![guestId, id, order.key].some(key => json.includes(key)),
      'Second guest received private order details');
  }
  await isolated();
  const received = await read(staff);
  const ticket = one(received.orders, id);
  assert.deepEqual(ticket.items, order.items);
  assert(['code','key','by','total'].every(key => !(key in ticket)), 'Private fields on staff ticket');
  const start = {date, revision:received.changes[date]};
  await reject(guest, 'placeOrder', order, 409, before);
  await reject(guest, 'placeOrder', order, 422);
  await reject(staff, 'placeOrder', order, 403);
  await reject(guest, 'startBatch', start, 403);
  await reject(other, 'cancelOrder', {id, rev}, 403);
  await reject(staff, 'startBatch', {date, revision:start.revision - 1}, 422);
  assert.deepEqual(await read(guest), placed, 'Rejected write changed order or capacity');

  async function advance(action, payload, expected) {
    const updated = await write(staff, action, payload);
    assert.equal(one((await read(guest)).orders, id).phase, expected);
    return updated;
  }
  const started = await advance('startBatch', start, 'baking');
  const line = one(started.batches[date].sheet, 'croissant');
  const pending = received.orders.filter(o => o.date === date && !o.cancelled);
  const pieces = rows => rows.reduce((n, o) => n + (o.items.croissant || 0), 0);
  const count = pieces(pending);
  assert.equal(line.count, count);
  assert.equal(line.byShop[shop], pieces(pending.filter(o => o.shop === shop)));
  assert.equal(line.trays, Math.ceil(count / 6));
  assert.equal(line.grams.flour, count * 46);
  await reject(guest, 'cancelOrder', {id, rev}, 422);
  await advance('finishBatch', {date}, 'baked');
  await advance('readyShop', {date, shop}, 'ready');
  const pickup = {date, shop, id, code};
  await reject(staff, 'collectOrder', {...pickup, code:code === '1234' ? '5678' : '1234'}, 422);
  await advance('collectOrder', pickup, 'collected');
  await reject(staff, 'collectOrder', pickup, 422);
  assert(one((await read(owner)).orders, id).collected, 'Pickup missing from owner view');
  await isolated();
}

async function stay({owner, staff, staffId, read, write, reject, before}) {
  const initial = await read(staff);
  assert(initial.log.every(event => !('actorId' in event)), 'Staff log exposed private IDs');
  const room = '201';
  const current = state => one(state.rooms, room);
  const roomRef = state => ({room, revision:current(state).revision});
  const booking = status => {
    const row = initial.bookings.find(b => b.room === room && b.status === status);
    assert(row, 'Missing turnover booking');
    return {id:row.id, revision:row.revision};
  };
  const outgoing = booking('in');
  const incoming = booking('booked');
  const out = await write(owner, 'checkOut', outgoing);
  assert.equal(one(out.bookings, outgoing.id).status, 'out');
  assert.notEqual(one(out.bookings, outgoing.id).revision, outgoing.revision);
  assert.equal(current(out).condition, 'dirty');
  await reject(owner, 'checkOut', outgoing, 409, before);
  await reject(owner, 'checkOut', outgoing, 422);
  await reject(staff, 'startClean', roomRef(initial), 422);
  await reject(staff, 'checkIn', incoming, 422);
  assert.deepEqual(current(await read(staff)), current(out));

  async function turnover(who, action, expected, extra) {
    const old = roomRef(await read(who));
    const updated = await write(who, action, {...old, ...extra});
    assert.notEqual(current(updated).revision, old.revision);
    assert.equal(current(updated).condition, expected);
    assert.deepEqual(current(await read(who === owner ? staff : owner)), current(updated));
  }
  await turnover(staff, 'startClean', 'cleaning');
  await turnover(staff, 'finishClean', 'inspect');
  await reject(staff, 'checkIn', incoming, 422);
  await turnover(owner, 'returnClean', 'dirty', {reason:'linen'});
  assert.equal(current(await read(staff)).reason, 'linen');
  await turnover(staff, 'startClean', 'cleaning');
  await turnover(staff, 'finishClean', 'inspect');
  await turnover(owner, 'approve', 'ready');
  const checked = await write(staff, 'checkIn', incoming);
  assert.equal(one(checked.bookings, incoming.id).status, 'in');
  assert.notEqual(one(checked.bookings, incoming.id).revision, incoming.revision);
  assert(checked.log.every(event => !('actorId' in event)), 'Staff log exposed private IDs');
  const final = await read(owner);
  assert.equal(final.log[0].action, 'checkIn');
  assert(final.log[0].actorId === staffId, 'Missing employee attribution');
  assert.equal(one(final.bookings, incoming.id).status, 'in');
}

async function commission({owner,staff,guest,other,guestId,read,write,reject,before},slug,first,next,work) {
  const create=slug==='foldwood'?'book':'place';
  const initial={requestId:randomUUID(), ...first};
  assert.deepEqual((await read(guest)).orders,[]);
  await reject(staff,create,initial,403);
  const [order]=(await write(guest,create,initial)).orders;
  const {id,revision}=order, ref={id,revision};
  assert(order.total>0 && !('buyer' in order) && !('requestId' in order));
  assert.equal(one((await read(owner)).orders,id).buyer,guestId);
  await reject(guest,create,initial,422);
  const isolated=async()=>{
    assert.deepEqual((await read(other)).orders,[]);
    const row=one((await read(staff)).orders,id);
    for(const key of ['code','buyer','total','requestId'])assert(!(key in row));
  };
  await isolated();
  await reject(guest,'cancel',ref,409,before);
  await reject(other,'revise',{...ref,...next},403);
  await reject(other,'cancel',ref,403);
  await reject(guest,work[0][0],ref,403);
  const updated=one((await write(guest,'revise',{...ref,...next})).orders,id);
  assert.notEqual(updated.revision,revision);
  assert.notEqual(updated.total,order.total);
  await reject(guest,'cancel',ref,422);
  for(const [action,status] of work) {
    const row=one((await read(guest)).orders,id);
    const input={id,revision:row.revision};
    if(action==='collect'){
      assert.match(row.code,/^\d{6}$/);
      await reject(staff,action,{...input,code:'999999'===row.code?'888888':'999999'},422);
      input.code=row.code;
    }
    const processed=one((await write(staff,action,input)).orders,id);
    assert.equal(processed.status??processed.stage,status);
    // A theatre pass keeps its printed ticket number on entry.
    if(action==='checkIn')assert.equal(processed.revision,row.revision);
    else assert.notEqual(processed.revision,row.revision);
    await reject(staff,action,input,422);
    await isolated();
  }
  const final=one((await read(guest)).orders,id);
  assert.equal(final.status??final.stage,work.at(-1)[1]);
  await reject(guest,'cancel',{id,revision:final.revision},422);
  const placed=(await write(guest,create,{...first,requestId:randomUUID()})).orders.find(o=>o.id!==id);
  const cancelled=one((await write(guest,'cancel',{id:placed.id,revision:placed.revision})).orders,placed.id);
  assert.equal(cancelled.status??cancelled.stage,'cancelled');
  await isolated();
}

async function foldwood(ctx) {
  const {shows}=await import('../public/foldwood/seats.mjs');
  const first={date:shows()[0],family:1,adult:0,kits:0};
  await commission(ctx,'foldwood',first,{...first,kits:1},[['checkIn','checked']]);
}
async function aperture(ctx) {
  const first={nickname:'Mica',options:{mount:'e',finish:'black',kit:'lens',shop:'taipei'}};
  const next={...first,options:{...first.options,kit:'field'}};
  await commission(ctx,'aperture',first,next,[['prepare','preparing'],['ready','ready'],['collect','collected']]);
}
async function halo(ctx) {
  const first={voice:'ripple',tail:'clean',usage:'digital',cut:'logo'};
  await commission(ctx,'halo',first,{...first,voice:'spark',cut:'pair'},[['accept','active'],['deliver','done']]);
}
const sites = {loaf,stay,halo,foldwood,aperture};
const allowed = target ? deployments.get(target) : [...deployments.values()].flat();
const selected = process.argv.slice(2);
const tests = selected.length ? [...new Set(selected)] : allowed.filter(slug => Object.hasOwn(sites, slug));
assert(tests.length && tests.every(slug => allowed.includes(slug) && Object.hasOwn(sites, slug)),
  'Choose an implemented site for this origin (' + allowed.join(', ') + ')');
try {
  if (!target) {
    const {createSystemServer} = await import('../server.mjs');
    server = createSystemServer({databasePath:':memory:'});
    assert(await server.ready, 'In-memory workspace failed');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  // At most two teams per minute (9 auth POSTs each), three teams per
  // invocation. Share the five-registration/10 min budget across both origins.
  // Never automatically retry a timed out request.
  let next = 0;
  for (const slug of tests) {
    if (target && next) await wait(Math.max(0, next - Date.now()));
    next = Date.now() + 32000;
    await exercise(slug);
  }
} finally {
  server?.close();
}
