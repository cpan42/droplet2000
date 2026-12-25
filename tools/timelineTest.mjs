import assert from 'node:assert/strict';
import { timeline, flushMetrics, sendGameplayMetric } from '../src/core/dailyApi.js';

const sent = [];
globalThis.window = { __DROPLET_ONLINE__: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
  sendBeacon(path, blob) {
    assert.equal(path, '/api/metrics');
    assert.ok(blob.size <= 4096);
    sent.push(blob.text().then(JSON.parse));
    return true;
  },
}});
const visit = { source:'youtube', lang:'en', mobile:false, minute:123, token:'private' };
timeline.start('droplet', 'custom');
timeline.record('drag', 4);
flushMetrics();
assert.equal(sent.length, 0);
for (const key of ['globalPrivacyControl','doNotTrack']) {
  navigator[key] = key === 'doNotTrack' ? '1' : true;
  assert.equal(timeline.enable(visit), false);
  delete navigator[key];
}
window.__DROPLET_ONLINE__ = false;
assert.equal(timeline.enable(visit), false);
window.__DROPLET_ONLINE__ = true;
assert.equal(timeline.enable(visit), true);
timeline.start('droplet', 'custom');
for (let i = 0; i < 100; i++) timeline.record('drag', i);
timeline.record('restart', 101);
timeline.start('fleet', 'daily');
timeline.record('Z', 980);
timeline.record('finish', 11200, 'S', 10901, 70, 1930);
timeline.record('report');
for (let i = 0; i < 4; i++) sendGameplayMetric({ event:'journey', key:'visible' });
flushMetrics();
const batches = await Promise.all(sent.splice(0));
assert.equal(batches.length, 5);
assert.equal(batches.at(-1).items.length, 4);
assert.ok(!JSON.stringify(batches).includes('private'));
const rows = [];
const sid = batches[0].trace.sid;
for (const {trace} of batches) {
  assert.equal(trace.sid, sid);
  assert.equal(trace.seq, rows.length + 1);
  rows.push(...trace.rows);
}
assert.equal(rows.length, 107);
assert.notEqual(rows[1][1], rows[103][1]);
assert.equal(rows[102][1], rows[1][1]);
assert.equal(rows[106][1], rows[103][1]);
timeline.stop();
timeline.enable(visit);
flushMetrics();
assert.notEqual((await sent.pop()).trace.sid, sid);
timeline.start('droplet','custom');
timeline.stop();
flushMetrics();
assert.equal(sent.length, 0);
timeline.enable(visit);
navigator.globalPrivacyControl = true;
flushMetrics();
delete navigator.globalPrivacyControl;
flushMetrics();
assert.equal(sent.length, 0);
console.log('PASS timeline: regional activation, UUID rotation, 107 events in 5 requests, withdrawal and privacy');

// Real orders use committed grades and selected ship counts, excluding auto groups.
window.__DROPLET_BUILD__ = '1234abcd';
timeline.enable(visit, 'returning');
timeline.start('droplet','custom');
const world = { tick:10, droplet:{activeBox:{grade:'A',remainingCount:4},queuedBox:{grade:'S',count:9}},
  fleetState:{breakoutBoxes:[{isAuto:true},{shipIds:[1]},{shipIds:[2,3],grade:'T'}]} };
timeline.selection(world,'drag','B');
timeline.selection(world,'drag','N');
timeline.record('quit',10);
timeline.start('fleet','custom');
timeline.selection(world,'drag','O');
timeline.selection(world,'tap','O');
timeline.record('fps',100,1);
timeline.record('downscale',200,1,3);
timeline.record('hidden');
timeline.record('visible');
flushMetrics();
const extended=(await sent.pop()).trace.rows;
assert.deepEqual(extended[0].slice(4),['returning','1234abcd']);
assert.deepEqual(extended.filter(r=>['drag','tap'].includes(r[2])).map(r=>r.slice(4)),
  [['A',4,0],['S',9,0],['T',2,2],['T',2,2]]);
assert.ok(extended.slice(-4).every(r=>r[1]===extended[5][1]));
timeline.stop();

// Normal page load, including a hidden tab, with and without the edge marker.
const { createAcquisition } = await import('../src/core/acquisition.js');
window.location = { href: 'https://droplet2000.com/' };
let reveal;
globalThis.document = { visibilityState:'visible', referrer:'https://youtu.be/abc',
  addEventListener: (_, cb) => { reveal = cb; } };
createAcquisition().open('en', false);
flushMetrics();
assert.ok(!(await sent.pop()).trace);
document.documentElement = { hasAttribute: name => name === 'data-timeline' };
document.visibilityState = 'hidden';
createAcquisition().open('en', false);
flushMetrics();
assert.equal(sent.length, 0);
document.visibilityState = 'visible';
reveal();
flushMetrics();
const page = await sent.pop();
assert.equal(page.trace.source, 'youtube');
assert.equal(page.trace.rows[0][2], 'visit');
assert.equal(page.event, 'title_view');
timeline.stop();
console.log('PASS edge marker, delayed first visibility and aggregate fallback');

// A mixed one-second burst is compact, even when different keys alternate.
const clock = globalThis.performance;
let ms = 0;
globalThis.performance = { now: () => ms };
try {
  timeline.enable(visit);
  timeline.start('fleet', 'custom');
  const fail = (code, source, reason = 'guideCooldown') =>
    timeline.skillFailed(Math.floor(ms * .06), code, reason, source);
  for (ms = 0; ms < 1000; ms += 100) {
    fail('H', 'keyboard');
    fail('Z', 'repeat');
    fail('R', 'pointer', 'guideEnergy');
  }
  fail('H', 'keyboard');
  fail('H', 'repeat');
  fail('H', 'repeat', 'guideEnergy');
  timeline.record('H', 60, 'repeat');
  fail('H', 'repeat');
  flushMetrics();
  const first = (await sent.pop()).trace;
  assert.deepEqual(first.rows.slice(2,5).map(r => r.slice(4)), [
    ['H','guideCooldown','keyboard',[10,1023]],
    ['Z','guideCooldown','repeat',[10,1023]],
    ['R','guideEnergy','pointer',[10,1023]],
  ]);
  assert.equal(first.rows.length, 10);
  assert.deepEqual(first.rows[8].slice(2), ['H',60,'repeat']);
  assert.deepEqual(first.rows[9].slice(6), ['repeat',[1,1]]);
  fail('H', 'repeat');
  ms += 300;
  fail('H', 'repeat');
  timeline.record('restart', 78);
  timeline.start('fleet', 'custom');
  for (let i = 0; i < 256; i++) fail('H', 'repeat');
  flushMetrics();
  const second = (await sent.pop()).trace;
  assert.equal(second.seq, 11);
  assert.deepEqual(second.rows[0][7], [2,9]);
  assert.notEqual(second.rows[0][1], second.rows[3][1]);
  assert.deepEqual(second.rows.slice(3).map(r => r[7]), [[255,1],[1,1]]);
  fail('H', 'repeat');
  navigator.doNotTrack = '1';
  flushMetrics();
  assert.equal(sent.length,0);
  delete navigator.doNotTrack;
} finally {
  timeline.stop();
  globalThis.performance = clock;
}
console.log('PASS skill input sources, failure grouping, boundaries, counts and privacy');

// The compatibility path must rotate both IDs without weakening randomness.
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
const getRandomValues = crypto.getRandomValues.bind(crypto);
const useCrypto = value => Object.defineProperty(globalThis, 'crypto', { value, configurable:true });
const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
try {
  for (const randomUUID of [undefined, () => { throw Error(); }, () => 'invalid']) {
    useCrypto({ randomUUID, getRandomValues });
    createAcquisition().open('en',false);
    timeline.start('droplet','custom');
    timeline.start('fleet','daily');
    flushMetrics();
    const first = await sent.pop();
    assert.equal(first.detail,'fallback');
    const ids = [first.trace.sid, ...first.trace.rows.slice(1).map(r => r[1])];
    assert.equal(new Set(ids).size,3);
    assert.ok(ids.every(id => v4.test(id)));
  }
  useCrypto({});
  timeline.start('fleet','daily');
  flushMetrics();
  assert.equal((await sent.pop()).key,'session:match_id');
  createAcquisition().open('en',false);
  flushMetrics();
  const failed = await sent.pop();
  assert.equal(failed.detail,'unavailable');
  assert.ok(!failed.trace);
  document.documentElement = null;
  createAcquisition().open('en',false);
  flushMetrics();
  assert.equal((await sent.pop()).detail,'unmarked');
} finally {
  Object.defineProperty(globalThis,'crypto',originalCrypto);
}
// An oversized burst keeps the first row with its title and conserves sequence.
document.documentElement = { hasAttribute: () => true };
createAcquisition().open('en',false);
timeline.start('fleet','custom');
for (let i=0; i<20; i++) timeline.record('drag',i,'A',20,1);
for (let i=0; i<7; i++) sendGameplayMetric({event:'journey',key:'visible',padding:'x'.repeat(370)});
flushMetrics();
const burst = await Promise.all(sent.splice(0));
assert.equal(burst[0].event,'title_view');
assert.equal(burst[0].detail,'native');
assert.equal(burst[0].trace.rows.length,1);
assert.equal(burst.at(-1).trace.seq,2);
assert.equal(burst.at(-1).trace.rows.length,21);
assert.equal(burst.filter(b => b.trace).length,2);
console.log('PASS secure UUID compatibility, fail closed, opening coverage and split envelopes');
