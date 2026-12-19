// node systems/flows/atelier-teams.mjs [forma ridge patch sillage bonbon turbine stillroom]
// Loopback HTTP and disposable in-memory teams only. No browser or live writes.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createSystemServer } from '../server.mjs';

const hex = bytes => randomBytes(bytes).toString('hex');
const credentials = () => ({username:'qa_' + hex(9), password:hex(20)});

// Verify both GET and successful POST snapshots, including after revocation.
function checkOwnerDesk(slug, state, ownerId) {
  const bonbon = slug === 'bonbon';
  const customer = bonbon ? 'member' : 'buyer';
  const rows = bonbon ? [...state.orders, ...state.rewards] : state.orders;
  assert(rows.some(row => row.sample), 'Missing sample orders');
  for (const row of rows) {
    assert(row[customer] && row.id && row.status && row.revision, 'Missing desk fields');
    if (row.sample || row[customer] === ownerId) {
      assert.match(row.code, /^\d{6}$/);
      if (!row.sample || bonbon) assert(row.requestId, 'Missing own or sample request ID');
    } else {
      hidden(row, ['code', 'requestId']);
    }
  }
  if (!bonbon) assert(state.shelves.every(row => row.buyer === ownerId), 'Exposed a private film list');
}

function session(origin, role) {
  let cookie, actor;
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
      assert(data.error && Object.keys(data).length === 1, label + ' error exposed team data');
      return;
    }
    if (path === 'team/register' || path === 'team/login') {
      const header = response.headers.getSetCookie().find(value => value.startsWith('gq_team='));
      assert(header && /; HttpOnly/i.test(header) && /; SameSite=Strict/i.test(header),
        label + ' invalid session cookie');
      cookie = header.split(';')[0];
      assert(data.user?.role === role && data.user.id, label + ' wrong login');
      actor = data.user.id;
    }
    if (path.startsWith('team/')) {
      assert(data.user?.id === actor && data.user.role === role, label + ' wrong profile');
      if (role !== 'owner') assert(!data.members && !data.audit, label + ' exposed owner data');
    } else {
      assert(data.actor?.role === role && data.actor.id === actor, label + ' wrong actor');
      if (role === 'owner' && ['bonbon', 'stillroom'].includes(path)) checkOwnerDesk(path, data.state, actor);
    }
    return data;
  };
}

async function exercise(origin, slug, test) {
  const owner = session(origin, 'owner');
  const name = 'AtelierQA-' + hex(8);
  const team = await owner('team/register', {slug, name, ...credentials()});
  assert(team.team.slug === slug && team.team.name === name && team.members.length === 1, 'New team scope');
  const users = new Map([[owner, team.user]]);
  async function invite(role) {
    const login = credentials();
    const roster = await owner('team/add', {role, ...login});
    const request = session(origin, role);
    const {user} = await request('team/login', {...login, scope:'visuals'});
    assert(roster.members.some(row => row.id === user.id && row.role === role), 'Roster membership');
    users.set(request, user);
    return request;
  }
  const staff = await invite('staff');
  const guest = await invite('guest');
  const other = await invite('guest');
  const staffId = users.get(staff).id;
  const guestId = users.get(guest).id;
  await staff('team/add', {role:'staff', ...credentials()}, 403);
  await guest('team/remove', {id:staffId}, 403);
  await staff('morrow', undefined, 403);
  await guest('team/me');
  await staff('team/me');
  const initial = await owner(slug);
  let version = initial.version;
  const writes = [];
  async function read(who) {
    const snapshot = await who(slug);
    assert.equal(snapshot.version, version, slug + ' lost sync');
    return snapshot.state;
  }
  const reject = (who, action, payload, status) => who(slug, {version, action, payload}, status);
  async function write(who, action, payload) {
    const command = {version, action, payload};
    const result = await who(slug, command);
    assert.equal(result.version, ++version, action + ' version');
    writes.push({who, action, payload});
    // A delayed duplicate of the exact command must fail at the workspace
    // version check, separately from each domain's own revision guards.
    await who(slug, command, 409);
    assert.deepEqual(await read(who), result.state, action + ' failed to persist');
    return result.state;
  }
  await reject(staff, '__reset', {}, 403);
  await reject(guest, '__reset', {}, 403);
  await test({slug, owner, ownerId:team.user.id, staff, staffId, guest, guestId, other, read, write, reject});

  assert.equal((await owner('team/me')).members.length, 4, 'Unexpected membership');
  const finalState = await read(owner);
  for (const who of [staff, guest]) {
    const last = writes.findLast(entry => entry.who === who);
    assert(last, 'Missing staff or guest workflow');
    await owner('team/remove', {id:users.get(who).id});
    await who(slug, undefined, 401);
    await reject(who, last.action, last.payload, 401);
  }
  assert.deepEqual(await read(owner), finalState, 'Revocation changed saved records');

  // Only the owner may reset this disposable workspace. Verify that the
  // removed guests' data disappears and the membership and audit survive.
  const reset = await write(owner, '__reset', {});
  assert(!JSON.stringify(reset).includes(guestId), 'Reset retained former guest records');
  const {audit, members} = await owner('team/me');
  assert.deepEqual(members.map(m => m.id).sort(), [team.user.id, users.get(other).id].sort());
  const events = audit.filter(event => event.action.startsWith('app:')).reverse();
  assert.equal(events.length, writes.length, 'Missing or extra application audit records');
  for (const [i, {who, action}] of writes.entries()) {
    assert.equal(events[i].action, 'app:' + action, 'Incorrect audit entry');
    assert(events[i].username === users.get(who).username, 'Incorrect audit attribution');
  }
  console.log('PASS', slug, writes.map(w => w.action).join(' -> '),
    'guest isolation, staff permissions, stale writes, audit and revocation');
}

function one(rows, id) {
  const matches = rows.filter(row => row.id === id);
  assert.equal(matches.length, 1, 'Expected one matching record');
  return matches[0];
}
const ref = ({id, revision}) => ({id, revision});
const phase = row => row.status ?? row.stage;
function hidden(row, fields) {
  for (const key of fields) assert(!(key in row), 'Private field exposed: ' + key);
}

// Cancel one booking and then amend a fresh one. Keep the latter open for
// each site's actual staff workflow. A second guest never sees either record.
async function editOrder(ctx, {first, next, task, buyer = 'buyer', create = 'place', edit = 'revise',
    orders = 'orders', privateFields = ['total'], status = 'placed'}) {
  const {guest, guestId, staff, other, owner, read, write, reject} = ctx;
  const initial = await read(guest);
  assert.deepEqual(initial[orders], []);
  const request = () => ({...first, requestId:randomUUID()});
  await reject(staff, create, request(), 403);
  if ('total' in first) await reject(guest, create, {...request(), total:first.total - 1}, 422);
  const trial = await write(guest, create, request());
  const cancel = ref(trial[orders][0]);
  await reject(other, 'cancel', cancel, 403);
  const cancelled = await write(guest, 'cancel', cancel);
  assert.equal(phase(one(cancelled[orders], cancel.id)), 'cancelled');
  await reject(guest, 'cancel', cancel, 422);
  for (const key of ['available', 'used', 'occupied', 'remaining']) {
    if (initial[key]) assert.deepEqual(cancelled[key], initial[key], 'Cancellation lost capacity');
  }

  const input = request();
  const placed = await write(guest, create, input);
  assert.equal(placed[orders].length, 2);
  const order = placed[orders].find(o => o.id !== cancel.id);
  const {id} = order;
  assert.equal(phase(order), status);
  hidden(order, [buyer, 'requestId']);
  if ('total' in first) assert.equal(order.total, first.total);
  const stored = one((await read(owner))[orders], id);
  assert.equal(stored[buyer], guestId);
  if (['bonbon','stillroom'].includes(ctx.slug)) hidden(stored, ['code','requestId']);
  else assert.equal(stored.requestId, input.requestId);
  await reject(guest, create, input, 422);
  const update = {...ref(order), ...next};
  await reject(other, edit, update, 403);
  await reject(staff, edit, update, 403);
  await reject(guest, task, ref(order), 403);
  const amended = await write(guest, edit, update);
  const revised = one(amended[orders], id);
  assert.notEqual(revised.revision, order.revision);
  if ('total' in next) assert.equal(revised.total, next.total);
  await reject(guest, 'cancel', ref(order), 422);

  async function isolated() {
    const view = await read(other);
    assert.deepEqual(view[orders], []);
    assert(!JSON.stringify(view).includes(guestId), 'Exposed another guest identity');
    const ticket = one((await read(staff))[orders], id);
    hidden(ticket, [buyer, 'requestId', 'code', ...privateFields]);
    assert.equal(ticket.revision, one((await read(guest))[orders], id).revision);
  }
  await isolated();
  return {initial, placed, amended, order, revised, isolated};
}

async function advance(ctx, key, row, action, status, extra = {}) {
  const {guest, staff, read, write, reject} = ctx;
  const payload = {...ref(row), ...extra};
  await reject(guest, action, payload, 403);
  const updated = one((await write(staff, action, payload))[key], row.id);
  assert.equal(phase(updated), status);
  assert.notEqual(updated.revision, row.revision);
  await reject(staff, action, payload, 422);
  const received = one((await read(guest))[key], row.id);
  assert.equal(phase(received), status);
  assert.equal(received.revision, updated.revision);
  return received;
}

async function verifyCode(ctx, action, row, collection, status, operator = ctx.staff) {
  const {guest, staff, read, write, reject} = ctx;
  assert.match(row.code, /^\d{6}$/);
  const input = {...ref(row), code:row.code};
  await reject(guest, action, input, 403);
  await reject(operator, action, {...input, code:row.code === '999999' ? '888888' : '999999'}, 422);
  const result = one((await write(operator, action, input))[collection], row.id);
  assert.equal(result.status, status);
  assert.notEqual(result.revision, row.revision);
  hidden(result, ['code', 'requestId']);
  if (operator === staff) hidden(result, ['member','buyer']);
  await reject(operator, action, input, 422);
  const updated = one((await read(guest))[collection], row.id);
  assert.equal(updated.status, status);
  return updated;
}

async function forma(ctx) {
  const {times} = await import('../public/forma/catalog.mjs');
  const {guest, owner, staff, read, write, reject} = ctx;
  const [slot, later] = times().slice(6);
  const first = {slot:'', items:[{sku:'cove', finish:'poppy', qty:1}]};
  const next = {slot, items:[{sku:'cove', finish:'moss', qty:1}, {sku:'tide', finish:'ash', qty:2}]};
  await reject(guest, 'save', {...first, requestId:randomUUID(), total:1}, 422);
  await reject(guest, 'save', {...first, requestId:randomUUID(), items:[...first.items,...first.items]}, 422);
  const {initial, placed, amended, order, revised, isolated} =
    await editOrder(ctx, {first, next, task:'confirm', create:'save', status:'saved'});
  assert.deepEqual(placed.used, initial.used, 'A shortlist consumed a showroom slot');
  assert.equal(order.total, 38600);
  assert.equal(revised.total, 82200);
  assert.deepEqual(revised.items, next.items);
  assert.equal(revised.status, 'pending');
  assert.equal(amended.used[slot], 1);
  assert((await read(staff)).orders.every(o => o.slot), 'Staff can see private shortlists');
  const booked = await write(owner, 'book', {...next, requestId:randomUUID()});
  const extra = booked.orders.find(o => o.slot === slot && o.id !== revised.id);
  assert.equal((await read(guest)).used[slot], 2);
  await reject(guest, 'book', {...next, requestId:randomUUID()}, 422);
  await write(owner, 'cancel', ref(extra));
  await reject(staff, 'complete', ref(revised), 422);
  const confirmed = await advance(ctx, 'orders', revised, 'confirm', 'confirmed');
  const changed = await write(guest, 'revise', {...ref(confirmed), ...next, slot:later});
  const moved = one(changed.orders, revised.id);
  assert.equal(moved.status, 'pending');
  assert.deepEqual(changed.used, {...initial.used, [later]:1});
  await reject(staff, 'complete', ref(confirmed), 422);
  const ready = await advance(ctx, 'orders', moved, 'confirm', 'confirmed');
  const done = await advance(ctx, 'orders', ready, 'complete', 'done');
  await reject(guest, 'cancel', ref(done), 422);
  await isolated();
}

async function ridge(ctx) {
  const {route} = await import('../public/ridge/trips.mjs');
  const {guest, staff, other, read, write, reject} = ctx;
  const first = {alias:'Nora', trip:'cedar', date:route('cedar').dates[1], party:1, gear:'own', total:1680};
  const next = {alias:'Nora', trip:'amber', date:route('amber').dates[1], party:3, gear:'set', total:25290};
  await reject(guest, 'reserve', {...first, date:next.date, requestId:randomUUID()}, 422);
  const {initial, amended, revised, isolated} = await editOrder(ctx,
    {first, next, task:'accept', create:'reserve', edit:'change', orders:'bookings', status:'pending'});
  assert.equal(revised.gear, next.gear);
  assert.deepEqual(amended.occupied, {...initial.occupied, [next.date]:3});
  const visitor = await read(other);
  assert.equal(visitor.occupied[next.date], 3);
  assert(!JSON.stringify(visitor).includes(next.alias), 'Name exposed in public departure counts');
  await reject(other, 'reserve', {...next, requestId:randomUUID()}, 422); // Only two places remain.
  await reject(staff, 'checkin', ref(revised), 422);
  const accepted = await advance(ctx, 'bookings', revised, 'accept', 'accepted');
  const moved = await write(guest, 'change', {...ref(accepted), ...next, date:route('amber').dates[3]});
  const pending = one(moved.bookings, accepted.id);
  assert.equal(pending.status, 'pending');
  assert.equal(moved.occupied[next.date], initial.occupied[next.date]);
  await reject(staff, 'checkin', ref(accepted), 422);
  const ready = await advance(ctx, 'bookings', pending, 'accept', 'accepted');
  const arrived = await advance(ctx, 'bookings', ready, 'checkin', 'arrived');
  await reject(guest, 'cancel', ref(arrived), 422);
  await reject(guest, 'change', {...ref(arrived), ...first}, 422);
  await isolated();
}

async function patch(ctx) {
  const {starter} = await import('../public/patch/kit.mjs');
  const {guest, staff, reject} = ctx;
  const first = starter();
  const song = {...first.song, steps:8, bpm:98};
  const next = {...first, finish:'mint', drums:false, echo:true, total:10000, song};
  for (const invalid of [
    {budget:9000}, {echo:true, total:11800}, {echo:true, dial:false, total:10600},
    {keys:false, echo:true, total:9400}, {song:{...song, bpm:165}},
  ]) await reject(guest, 'place', {...first, ...invalid, requestId:randomUUID()}, 422);
  const {revised, isolated} = await editOrder(ctx,
    {first, next, task:'assemble', status:'new', privateFields:['budget','total']});
  assert.equal(revised.finish, next.finish);
  assert(revised.echo && !revised.drums);
  assert.deepEqual(revised.song, song);
  await reject(staff, 'complete', ref(revised), 422);
  const building = await advance(ctx, 'orders', revised, 'assemble', 'building');
  await reject(guest, 'revise', {...ref(building), ...first}, 422);
  await reject(guest, 'cancel', ref(building), 422);
  await advance(ctx, 'orders', building, 'complete', 'done');
  await isolated();
}

async function sillage(ctx) {
  const {guest, staff, read, reject} = ctx;
  const first = {nickname:'Nora', options:{formula:'ambre', size:50, qty:1, mark:'', gift:false}, total:3680};
  const next = {nickname:'Nora', options:{formula:'rose', size:30, qty:2, mark:'N.', gift:true}, total:6880};
  const {initial, placed, amended, revised, isolated} = await editOrder(ctx, {first, next, task:'blend'});
  assert.equal(placed.available.ambre, initial.available.ambre - 1);
  assert.equal(amended.available.ambre, initial.available.ambre);
  assert.equal(amended.available.rose, initial.available.rose - 2);
  assert.deepEqual(revised.options, next.options);
  await reject(staff, 'ship', ref(revised), 422);
  const blending = await advance(ctx, 'orders', revised, 'blend', 'blending');
  await reject(guest, 'cancel', ref(blending), 422);
  const packed = await advance(ctx, 'orders', blending, 'pack', 'packed');
  await advance(ctx, 'orders', packed, 'ship', 'shipped');
  assert.deepEqual((await read(guest)).available, initial.available, 'Dispatch did not free workshop capacity');
  await isolated();
}

async function bonbon(ctx) {
  const {guest, guestId, staff, owner, ownerId, other, read, write, reject} = ctx;
  const first = {alias:'Nora', qty:1, box:['rouge','noir','pistache','noisette','rose','cafe'], total:680};
  const next = {...first, qty:2, box:first.box.toReversed(), total:1360};
  const {revised, isolated} = await editOrder(ctx, {first, next, task:'complete', buyer:'member', privateFields:[]});
  assert.deepEqual(revised.box, next.box);
  const stamps = [await verifyCode(ctx, 'complete', revised, 'orders', 'complete', owner)];
  const redeem = () => ({requestId:randomUUID(), gift:'petal', stamps:stamps.map(o => o.revision)});
  await reject(guest, 'cancel', ref(stamps[0]), 422);
  await reject(guest, 'redeem', redeem(), 422);
  for (let i=0; i<2; i++) {
    const {orders} = await write(guest, 'place', {...first, requestId:randomUUID()});
    const pending = orders.filter(o => o.status === 'placed');
    assert.equal(pending.length, 1);
    stamps.push(await verifyCode(ctx, 'complete', pending[0], 'orders', 'complete'));
  }
  const request = redeem();
  await reject(other, 'redeem', request, 422);
  await reject(staff, 'redeem', request, 403);
  await reject(guest, 'redeem', {...request, stamps:request.stamps.toReversed()}, 422);
  const {rewards} = await write(guest, 'redeem', request);
  assert.equal(rewards.length, 1);
  const [reward] = rewards;
  assert.equal(reward.status, 'issued');
  assert.deepEqual(reward.stamps, stamps.map(o => o.id));
  await reject(guest, 'redeem', request, 422);
  await reject(guest, 'redeem', redeem(), 422);
  const ticket = one((await read(owner)).rewards, reward.id);
  assert.equal(ticket.member, guestId);
  assert.equal(ticket.gift, request.gift);
  await verifyCode(ctx, 'collect', reward, 'rewards', 'collected', owner);
  assert.equal(one((await read(owner)).rewards, reward.id).status, 'collected');
  // An owner can also shop. Their own codes, stamps and request IDs are
  // needed for the personal passport, independently of customer records.
  const personal = [];
  for (let i=0; i<3; i++) {
    const input = {...first, requestId:randomUUID()};
    const {orders} = await write(owner, 'place', input);
    const row = orders.find(o => o.requestId === input.requestId);
    assert.equal(row.member, ownerId);
    await write(staff, 'complete', {...ref(row), code:row.code});
    personal.push(one((await read(owner)).orders, row.id));
  }
  const ownGift = {gift:'roast', stamps:personal.map(o => o.revision), requestId:randomUUID()};
  const ledger = await write(owner, 'redeem', ownGift);
  const own = ledger.rewards.find(r => r.member === ownerId);
  assert.equal(own.requestId, ownGift.requestId);
  assert.deepEqual(own.stamps, personal.map(o => o.id));
  await write(staff, 'collect', {...ref(own), code:own.code});
  assert.equal((await read(guest)).rewards.length, 1);
  assert.deepEqual((await read(other)).rewards, []);
  await isolated();
}

async function turbine(ctx) {
  const {guest, staff, owner, other, read, write, reject} = ctx;
  const first = {company:'Cape Field', topic:'site', slot:'tue', wind:8, count:8, note:'Review site'};
  const next = {...first, topic:'grid', slot:'fri', wind:11, count:16, note:'Review grid'};
  await reject(guest, 'request', {...first, count:41, requestId:randomUUID()}, 422);
  await reject(guest, 'request', {...first, mw:0, requestId:randomUUID()}, 422);
  const {initial, amended, revised, isolated} = await editOrder(ctx, {
    first, next, task:'schedule', create:'request', orders:'requests', buyer:'creator', status:'new',
  });
  assert.deepEqual(amended.remaining, {...initial.remaining, fri:initial.remaining.fri-1});
  assert.deepEqual([revised.mw, revised.percent, revised.gwh], [192, 50, 756.9]);
  await reject(staff, 'complete', {...ref(revised), reply:'Too early'}, 422);
  const scheduled = await advance(ctx, 'requests', revised, 'schedule', 'scheduled', {reply:'Meet on Friday'});
  assert.equal(scheduled.reply, 'Meet on Friday');
  await reject(guest, 'revise', {...ref(scheduled), ...first}, 422);
  const done = await advance(ctx, 'requests', scheduled, 'complete', 'done', {reply:'Grid route discussed'});
  assert.equal(done.outcome, 'Grid route discussed');
  await reject(guest, 'cancel', ref(done), 422);
  assert.deepEqual((await read(guest)).remaining, initial.remaining);
  await isolated();

  // The public projection must keep the last published revision while a
  // bilingual update is still being edited. Withdrawal removes it entirely.
  const draft = {coast:'west', topic:'grid', photo:'strait', wind:10, count:14,
    titleZh:'海岸規劃', titleEn:'Coast study', bodyZh:'規劃海纜上岸位置。', bodyEn:'Compare landing sites.'};
  const input = {...draft, requestId:randomUUID()};
  await reject(guest, 'createCase', input, 403);
  await reject(staff, 'createCase', {...input, titleEn:'<b>Coast</b>'}, 422);
  const created = await write(staff, 'createCase', input);
  const row = created.cases.find(c => c.draft.titleEn === draft.titleEn);
  assert(row?.pending && !row.live);
  hidden(row, ['creator','requestId']);
  await reject(staff, 'createCase', input, 422);
  await reject(guest, 'publishCase', ref(row), 403);
  assert.deepEqual((await read(guest)).cases, initial.cases);
  const published = one((await write(owner, 'publishCase', ref(row))).cases, row.id);
  assert.deepEqual(one((await read(other)).cases, row.id), {id:row.id, ...draft});
  const amendment = {...draft, titleZh:'西岸規劃', titleEn:'West coast study', count:18};
  await reject(staff, 'saveCase', {...ref(row), ...amendment}, 422);
  await reject(guest, 'saveCase', {...ref(published), ...amendment}, 403);
  const update = await write(staff, 'saveCase', {...ref(published), ...amendment});
  const staged = one(update.cases, row.id);
  assert.deepEqual(staged.draft, amendment);
  assert.deepEqual(one((await read(guest)).cases, row.id), {id:row.id, ...draft});
  const released = one((await write(staff, 'publishCase', ref(staged))).cases, row.id);
  assert.deepEqual(one((await read(guest)).cases, row.id), {id:row.id, ...amendment});
  await reject(guest, 'withdrawCase', ref(released), 403);
  await write(owner, 'withdrawCase', ref(released));
  assert.deepEqual((await read(other)).cases, initial.cases);
}

async function stillroom(ctx) {
  const {guest, staff, owner, ownerId, other, read, write, reject} = ctx;
  const favourite = {film:0, saved:true, revision:null};
  await reject(staff, 'save', favourite, 403);
  const [shelf] = (await write(guest, 'save', favourite)).shelves;
  assert.deepEqual(shelf.films, [0]);
  hidden(shelf, ['buyer']);
  await reject(guest, 'save', favourite, 422);
  assert.deepEqual((await read(other)).shelves, []);
  assert.deepEqual((await read(staff)).shelves, []);
  assert.deepEqual((await read(owner)).shelves, []);
  const {shelves} = await write(owner, 'save', {...favourite, film:1});
  assert.equal(shelves.length, 1);
  assert.equal(shelves[0].buyer, ownerId);
  assert.deepEqual(shelves[0].films, [1]);
  assert.deepEqual((await read(guest)).shelves, [shelf]);
  const first = {show:'A3', type:'standard', qty:1, total:220};
  const next = {show:'A1', type:'student', qty:2, total:320};
  const {initial, amended, order, revised, isolated} =
    await editOrder(ctx, {first, next, task:'verify', status:'booked'});
  assert.equal(amended.available.A3, initial.available.A3);
  assert.equal(amended.available.A1, initial.available.A1 - 2);
  assert.notEqual(revised.code, order.code);
  await reject(guest, 'place', {...first, show:'A2', requestId:randomUUID()}, 422); // Overlaps A1.
  await reject(other, 'place', {...first, show:'A2', qty:3, total:660, requestId:randomUUID()}, 422); // Two left.
  await reject(staff, 'admit', ref(revised), 422);
  await reject(staff, 'verify', {...ref(revised), code:order.code}, 422);
  const checked = await verifyCode(ctx, 'verify', revised, 'orders', 'verified', owner);
  await reject(guest, 'cancel', ref(checked), 422);
  await advance(ctx, 'orders', checked, 'admit', 'admitted');
  const input = {...first, requestId:randomUUID()};
  const desk = await write(owner, 'place', input);
  const own = desk.orders.find(o => o.buyer === ownerId);
  assert.equal(own.requestId, input.requestId);
  const verified = await write(staff, 'verify', {...ref(own), code:own.code});
  assert.equal(one(verified.orders, own.id).status, 'verified');
  assert.deepEqual((await read(owner)).shelves, shelves);
  await isolated();
  const result = await write(guest, 'save', {film:0, saved:false, revision:shelf.revision});
  assert.deepEqual(result.shelves[0].films, []);
  assert.deepEqual((await read(owner)).shelves, shelves);
}

const sites = {forma, ridge, patch, sillage, bonbon, turbine, stillroom};
const requested = [...new Set(process.argv.slice(2))];
const selected = requested.length ? requested : Object.keys(sites);
assert(selected.every(slug => Object.hasOwn(sites, slug)), 'Expected a slug from ' + Object.keys(sites).join(', '));
assert(!process.env.GQ_BASE_URL && process.env.GQ_LIVE !== '1', 'Loopback only. Clear GQ_BASE_URL and GQ_LIVE first.');
const server = createSystemServer({databasePath:':memory:'});
try {
  assert(await server.ready, 'In-memory workspace failed');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const slug of selected) {
    try { await exercise(origin, slug, sites[slug]); }
    catch (error) {
      console.error('FAIL', slug, error);
      process.exitCode = 1;
    }
  }
} finally { server.close(); }
