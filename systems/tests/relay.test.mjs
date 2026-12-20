import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, apply, project, authorize } from '../domains/relay.mjs';
import { statement, monthOf, contactKey, csvCell } from '../public/relay/records.mjs';

const dateAt = date => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(date);
const today = dateAt(new Date());
const tomorrow = dateAt(new Date(Date.now() + 86400000));
const order = { date: today, slot: '13:00', area: 'daan', customer: ' 林太太 ', address: '示範街 7 號', device: 'ac', issue: ' 無冷風 ', urgent: false };
const labor = { kind: 'labor', name: ' 檢測 ', qty: 1, price: 750 };
const part = { kind: 'part', name: '濾網', qty: 2, price: 325 };
const work = { summary: ' 更換濾網，運轉正常 ', items: [labor, part] };
const byStatus = (state, status) => state.jobs.find(job => job.status === status);
const ref = ({ id, tech }) => ({ id, tech });

function reject(state, action, payload, pattern = /.+ \| .+/) {
  const before = structuredClone(state);
  assert.throws(() => apply(state, action, payload), pattern);
  assert.deepEqual(state, before, 'reject before writing');
}

test('Taipei seed can be serialized and all reservations are distinct', () => {
  const state = seed();
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  assert.ok(state.jobs.every(job => job.date === today));
  const booked = state.jobs.filter(job => job.tech).map(job => job.tech + job.date + job.slot);
  assert.equal(booked.length, new Set(booked).size);
  for (const status of ['pending', 'assigned', 'accepted', 'onsite', 'review', 'closed']) {
    assert.ok(byStatus(state, status));
  }
});

test('create → assign → accept → arrive → finish → close preserves the quote and one invoice across loads', () => {
  let state = JSON.parse(JSON.stringify(apply(seed(), 'create', order)));
  const job = state.jobs[0];
  assert.equal(job.customer, '林太太');
  assert.equal(job.issue, '無冷風');
  assert.equal(job.status, 'pending');
  const actor = { tech: 'lin', id: job.id };
  for (const [action, payload] of [
    ['assign', { ...actor, date: tomorrow, slot: '09:00' }], ['accept', actor], ['arrive', actor],
    ['finish', { ...actor, ...work }], ['close', { id: job.id, total: 1400 }],
  ]) {
    state = JSON.parse(JSON.stringify(apply(state, action, payload)));
    reject(state, action, payload);
  }
  const result = state.jobs[0];
  assert.equal(result.total, 1400);
  assert.equal(result.invoice, 'INV-' + job.id);
  assert.equal(result.summary, work.summary.trim());
  assert.equal(result.items[0].name, '檢測');
  assert.equal(result.date, tomorrow);
  assert.deepEqual(result.history.map(event => event.status), ['pending', 'assigned', 'accepted', 'onsite', 'review', 'closed']);
  assert.deepEqual(result.history.slice(0, 2).map(event => event.date), [today, tomorrow]);
  reject(state, 'finish', { ...actor, ...work }, /Already closed/);
});

test('reject invalid fields, malformed commands, old and impossible dates', () => {
  const state = seed();
  for (const patch of [{ customer: ' ' }, { issue: '\n' }, { issue: 'a'.repeat(201) }, { address: null },
    { area: 'constructor' }, { area: ['daan'] }, { device: 'unknown' }, { urgent: 'true' },
    { slot: '10:00' }, { date: '2099-02-29' }, { date: '2099-11-31' }, { date: '2099-13-01' },
    { date: dateAt(new Date(Date.now() - 86400000)) }, { total: 1 }, { status: 'closed' }]) {
    reject(state, 'create', { ...order, ...patch });
  }
  for (const action of ['__reset', 'toString', 'other', null]) reject(state, action, {});
  for (const payload of [null, [], 1, {}, { id: 'x', tech: 'lin' }]) reject(state, 'accept', payload);
});

test('reserves a full slot even after closure, allows a different day or technician', () => {
  const state = seed();
  const { id } = byStatus(state, 'pending');
  const request = { id, tech: 'lin', slot: '09:00', date: today };
  reject(state, 'assign', request, /booked/);
  reject(state, 'assign', { ...request, tech: '__proto__' });
  reject(state, 'assign', { ...request, slot: '11:30' });
  reject(state, 'assign', { ...request, date: 'bogus' });
  apply(state, 'assign', { ...request, tech: 'huang' });
  apply(state, 'assign', { ...request, id: byStatus(state, 'pending').id, date: tomorrow });
  reject(state, 'assign', { ...request, id: byStatus(state, 'pending').id, date: tomorrow }, /booked/);
});

test('cannot skip stages, impersonate another technician, or work two sites at once', () => {
  const state = seed();
  const actor = ref(byStatus(state, 'assigned'));
  reject(state, 'arrive', actor);
  reject(state, 'accept', { ...actor, tech: actor.tech === 'chen' ? 'lin' : 'chen' });
  reject(state, 'finish', { ...actor, ...work });
  reject(state, 'close', { id: actor.id, total: 0 });
  const current = byStatus(state, 'onsite');
  const second = state.jobs.find(job => job.tech === current.tech && job.status === 'accepted');
  reject(state, 'arrive', ref(second), /on-site/);
  apply(state, 'finish', { ...ref(current), ...work });
  apply(state, 'arrive', ref(second));
  assert.equal(second.status, 'onsite');
});

test('strict report schema, item limits, integer prices and server totals', () => {
  const state = seed();
  const actor = ref(byStatus(state, 'onsite'));
  const report = { ...actor, ...work };
  for (const patch of [{ summary: ' ' }, { summary: 'a'.repeat(501) }, { total: 0 }, { items: [] }, { items: {} },
    { items: Array(13).fill(labor) }, { items: [part, null] }, { tech: 'lin' }]) {
    reject(state, 'finish', { ...report, ...patch });
  }
  for (const patch of [{ kind: 'x' }, { name: ' ' }, { price: '600' }, { price: 0 }, { qty: 0 },
    { qty: -1 }, { qty: 1.1 }, { price: 1.2 }, { price: NaN }, { qty: 100 }, { price: 100000 }, { subtotal: 7 }]) {
    reject(state, 'finish', { ...report, items: [part, { ...labor, ...patch }] });
  }
  const items = Array(12).fill({ ...part, qty: 99, price: 99999 });
  apply(state, 'finish', { ...report, items });
  const { total } = state.jobs.find(job => job.id === actor.id);
  assert.equal(total, 12 * 99 * 99999);
  for (const invalid of [String(total), 0, total + 1, null]) reject(state, 'close', { id: actor.id, total: invalid });
  apply(state, 'close', { id: actor.id, total });
});

const owner = { role:'owner', id:'lead' };
const staff = { role:'staff', id:'staff1' };
// A 16 x 16 black canvas encoded by Chrome, no original file metadata.
const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAQABADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJUAB//Z';

test('actor default, role allowlists, server enforcement and bounded staff projection', () => {
  const state = seed();
  state.reconciled = { private:true };
  state.jobs[0].internal = 'sensitive';
  state.jobs[0].history[0].by = 'private-id';
  assert.deepEqual(project(state), state);
  assert.deepEqual(project(state,owner), state);
  for (const action of ['create','assign','accept','arrive','finish']) {
    assert.equal(authorize(state,action,{},staff),true);
  }
  for (const action of ['close','reconcile','__reset','export','constructor','other',null]) {
    assert.equal(authorize(state,action,{},staff),false);
    assert.throws(()=>apply(state,action,{},staff),/not permitted/);
  }
  for (const actor of [{role:'guest',id:'g'}, {role:'admin'}, {}, null]) {
    assert.deepEqual(project(state,actor),{});
    assert.equal(authorize(state,'finish',{},actor),false);
    assert.throws(()=>apply(state,'create',order,actor),/not permitted/);
  }
  const result = project(state,staff);
  assert.equal(result.jobs.length,state.jobs.length);
  assert.doesNotMatch(JSON.stringify(result), /"(items|total|invoice|price|reconciled|internal|by)"|private-id/);
  result.jobs[0].history[0].at = 0;
  assert.notEqual(result.jobs[0].history[0].at,state.jobs[0].history[0].at);
});

test('staff can complete a photographed job, but only owner can verify and bill it', () => {
  const state = seed();
  const job = byStatus(state,'onsite');
  apply(state,'finish',{...ref(job),...work,photo},staff);
  assert.equal(job.photo,photo);
  assert.equal(project(state,staff).jobs.find(j=>j.id===job.id).photo,photo);
  const close = { id:job.id, total:1400 };
  assert.throws(()=>apply(state,'close',close,staff), /not permitted/);
  apply(state,'close',close,owner);
  reject(state,'finish',{...ref(job),...work,photo});
  assert.equal(project(state,staff).jobs.find(j=>j.id===job.id).invoice,undefined);
  assert.equal(job.invoice,'INV-'+job.id);
});

test('photo format, decoded byte and cumulative quotas reject before changing state', () => {
  const state = seed();
  const job = byStatus(state,'onsite');
  const badFrame = Buffer.from(photo.split(',')[1],'base64');
  badFrame.writeUInt16BE(4096,badFrame.indexOf(Buffer.from([255,192]))+5);
  const encode = b => 'data:image/jpeg;base64,'+b.toString('base64');
  for (const value of [undefined,42,[],null,'','https://example.invalid/x.jpg',photo+'\n',
    'data:image/svg+xml,<svg/>',encode(badFrame),photo.slice(0,-12)+'/9k=',encode(Buffer.alloc(36*1024)),
    encode(Buffer.from([255,216,255,217])),photo.replace('jpeg','png')]) {
    reject(state,'finish',{...ref(job),...work,photo:value}, /JPEG/);
  }
  state.jobs[0].photo = 'x'.repeat(640*1024);
  reject(state,'finish',{...ref(job),...work,photo}, /storage/);
  apply(state,'finish',{...ref(job),...work},staff);
});

test('monthly reconciliation uses Taipei close time, rejects stale snapshots and reopens on added invoices', () => {
  const state = seed();
  const final = byStatus(state,'closed');
  const jan = '2025-01';
  final.history.at(-1).at = Date.parse('2024-12-31T16:00:00Z');
  assert.equal(monthOf(final),jan);
  assert.equal(statement(state,jan).total,final.total);
  const pending = byStatus(state,'review');
  apply(state,'close',{id:pending.id,total:pending.total},owner);
  const month = monthOf(pending);
  const { count, total } = statement(state,month);
  const payload = { month,count,total };
  for (const patch of [{month:'2025-13'},{month:'__proto__'},{month:'9999-01'},{month:'2020-12',count:0,total:0},
    {count:count+1},{total:String(total)},{total:total-1},{by:'forged'}]) {
    reject(state,'reconcile',{...payload,...patch});
  }
  assert.throws(()=>apply(state,'reconcile',payload,staff),/not permitted/);
  apply(state,'reconcile',payload,owner);
  assert.equal(statement(state,month).verified,true);
  assert.equal(state.reconciled[month].by,owner.id);
  reject(state,'reconcile',payload,/already reconciled/);
  const current = byStatus(state,'onsite');
  apply(state,'finish',{...ref(current),...work},staff);
  apply(state,'close',{id:current.id,total:current.total},owner);
  assert.equal(statement(state,month).verified,false);
  reject(state,'reconcile',payload);
  apply(state,'reconcile',{month,count:count+1,total:total+1400},owner);
  const updated = statement(JSON.parse(JSON.stringify(state)),month);
  assert.equal(updated.verified,true);
  assert.equal(updated.labor+updated.parts,total+1400);
  assert.equal(project(state,staff).reconciled,undefined);
});

test('repeat visit preserves bilingual location identity, distinct sites stay separate and CSV escapes formulas', () => {
  const state = seed();
  const job = byStatus(state,'closed');
  const next = { ...order,customer:job.customer[1],area:job.area,address:job.address[1],repeatOf:job.id };
  reject(state,'create',{...next,address:'elsewhere'});
  reject(state,'create',{...next,repeatOf:'unknown'});
  apply(state,'create',next,staff);
  assert.equal(contactKey(state.jobs[0]),contactKey(job));
  assert.notEqual(contactKey(job),contactKey({...job,address:'other'}));
  assert.equal(csvCell('=1+2'),'"\'=1+2"');
  assert.equal(csvCell('A,"B"'),'"A,""B"""');
});
