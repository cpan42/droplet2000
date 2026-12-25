import assert from 'node:assert/strict';
import { createPlayHistory, playHistoryKey } from '../src/core/playHistory.js';
import { createAcquisition } from '../src/core/acquisition.js';
import { discardExperience, flushMetrics, sendGameplayMetric, timeline } from '../src/core/dailyApi.js';

let day = 20000, optOut = false, writable = true;
const data = new Map(), events = [];
const store = {
  getStorage: k => structuredClone(data.get(k)),
  setStorage(k,v) { if (writable) data.set(k,structuredClone(v)); return writable; },
  removeStorage: k => data.delete(k),
};
const page = () => createPlayHistory(store, () => !optOut, e => events.push(e), () => {}, () => day*86400000);
const first = page();
first.start('fleet');
assert.equal(first.open(0), undefined);
assert.equal(events.length + data.size, 0);
writable = false;
first.set(true);
assert.equal(first.enabled(), false);
writable = true;
first.set(true);
assert.equal(first.open(123), 0);
first.stage('start');
first.start('fleet');
first.stage('active');
first.stage('span');
first.stage('engaged');
const world = { fleetState:{ breakoutBoxes:[{}, {}, {isAuto:true}] } };
first.command(world,'drag','O');
assert.ok(!events.some(e => e.key.includes('triple')));
world.fleetState.breakoutBoxes.push({});
first.command(world,'drag','O');
for (const size of [1,1,2,3]) first.command(world,'skill','H',{size});
first.finish('SSS');
first.start('droplet');
first.stage('multi');
first.finish('D');
assert.deepEqual(events.filter(e => e.key.startsWith('v:')).map(e => [e.key,e.minute]),
  [0,1,2,3,4].map(i => ['v:0:'+i,123]));
assert.deepEqual(events.filter(e => e.key.startsWith('first:')).map(e => e.key),
  ['drag','triple','skill','trio','finish','high','sss','both'].map(g => 'first:'+g+':'+(g==='both'?1:0)));
assert.equal(events.filter(e => e.key.endsWith(':active')).length,1);
assert.equal(events.filter(e => e.key.endsWith(':order')).length,1);
assert.ok(events.every(e => Object.keys(e).join() === 'event,key,minute'));
for (const [diff,band] of [[0,1],[1,2],[1,2],[8,2],[32,2]]) {
  day += diff;
  const p = page();
  assert.equal(p.open(321),band);
  p.start('fleet');
  p.finish('S');
}
for (const [name,expected] of Object.entries({days:'001222',gap:'012245',streak:'001200'}))
  assert.equal(events.filter(e=>e.key.startsWith(name+':')).map(e=>e.key.at(-1)).join(''),expected);
assert.equal(events.filter(e => e.key.startsWith('first:')).length,8);
for (let i=7;i<=30;i++) {
  const p = page();
  assert.equal(p.open(123),i<10?2:i<30?3:4);
  p.start('droplet');
}
const n = events.length;
optOut = true;
first.start('fleet');
first.finish('S');
assert.equal(events.length,n);
optOut = false;
first.set(false);
assert.ok(!data.has(playHistoryKey));

const sent = [];
globalThis.window = { __DROPLET_ONLINE__:true, location:{href:'https://droplet2000.com/'} };
globalThis.document = { referrer:'', documentElement:{hasAttribute:()=>true} };
Object.defineProperty(globalThis,'navigator',{value:{ sendBeacon(_,body){ sent.push(body.text().then(JSON.parse)); return true; } }});
const h = createPlayHistory(store,()=>true,sendGameplayMetric,discardExperience);
h.set(true);
createAcquisition(store,h).open('en',false);
h.set(false);
flushMetrics();
const [batch] = await Promise.all(sent);
assert.ok(!JSON.stringify(batch).includes('experience'));
assert.equal(batch.trace.rows[0].length,6);
timeline.stop();
console.log('PASS local play history, thresholds, UTC bands, milestones, privacy and revocation');
