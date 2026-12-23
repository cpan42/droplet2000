import { flushMetrics } from '../src/core/dailyApi.js';
import assert from 'node:assert/strict';
import { createAcquisition } from '../src/core/acquisition.js';
import { ShipState } from '../src/core/world.js';

const handlers = {}, sent = [];
const listen = (name, cb) => { handlers[name] = cb; };
globalThis.window = { __DROPLET_ONLINE__: true, addEventListener: listen, location: { href:'https://droplet2000.com/' } };
globalThis.document = { referrer: '', hidden: false, addEventListener: listen };
Object.defineProperty(globalThis, 'navigator', { value: {
  sendBeacon(url, blob) { sent.push(blob); return true; },
} });
function begin(side) {
  const acq = createAcquisition({ getStorage: () => false, setStorage: () => true });
  acq.open('zh', false);
  acq.start(side);
  return acq;
}
async function read() {
  flushMetrics();
  const all = await Promise.all(sent.splice(0).map(async blob => JSON.parse(await blob.text())));
  return all.flatMap(b => b.items || [b]).filter(b => b.event === 'depth');
}
const a = begin('droplet');
const d = a.first;
const world = { tick: 120, droplet: { activeBox:{grade:'C'}, currentTargetId:0, queuedBox:{grade:'S'} },
  ships: [{state:ShipState.AHEAD_FOUR,overGDead:true}] };
d.command(world,'tap','Q');
d.command(world,'drag','N');
document.hidden = true;
handlers.visibilitychange();
handlers.pagehide();
const partial = await read();
assert.equal(partial.length,2);
assert.deepEqual(partial.map(e=>e.flags),[['base'],['drag1','strip']]);
assert.equal(partial[1].delta,2);
assert.equal(partial[1].sample,undefined);
document.hidden = false;
handlers.visibilitychange();
world.ships[0].overGDead = false;
world.droplet.queuedBox = null;
world.tick = 600;
for (let i=0;i<5;i++) d.command(world,'drag','B');
d.advance(900);
d.advance(900);
d.advance(1800);
world.tick = 1800;
d.command(world,'skill','S');
d.command(world,'skill','F');
d.advance(3600);
d.advance(7200);
d.advance(10800);
a.finish();
a.start('fleet');
d.command({},'drag','O');
d.advance(900);
const steps = await read();
assert.deepEqual(steps.flatMap(e=>e.flags).sort(),['drag2','drag5','flare','pierce','target']);
assert.deepEqual(steps.map(e=>e.sample.orders),[7,0,2,0,0]);
assert.deepEqual(steps.map(e=>e.sample.gap),[5,20,30,90,150]);
assert.equal(steps[2].sample.minute,9);
assert.equal(steps.reduce((n,e)=>n+e.delta,0),7);
assert(!JSON.stringify(steps).includes('targetShipId'));

const b = begin('fleet');
b.first.advance(900);
const groups = [{isAuto:true}];
const fw = {tick:950, fleetState:{breakoutBoxes:groups}};
for (const kind of ['tap','drag','drag']) {
  groups.push({isAuto:false});
  b.first.command(fw,kind,'O');
}
b.first.command(fw,'tap','O'); // one previous group retired and replaced
b.first.command(fw,'skill','Z');
b.start('droplet');
b.first.advance(1800);
const fleet = await read();
assert.equal(fleet[1].sample.gap,null);
assert.equal(fleet[2].delta,5);
assert.deepEqual(fleet[2].flags,['drag1','pair','drag2','triple','refill','cloud']);
assert.equal(fleet.length,3);
const c = begin('droplet');
c.first.command(world,'tap','Q');
c.first.quit();
c.first.advance(900);
assert.deepEqual((await read()).map(e=>e.delta),[0,1]);
for (const opt of ['doNotTrack','globalPrivacyControl']) {
  navigator[opt] = opt === 'doNotTrack' ? '1' : true;
  begin('droplet').first.advance(900);
  delete navigator[opt];
}
window.__DROPLET_ONLINE__ = false;
begin('fleet').first.advance(900);
assert.deepEqual(await read(),[]);
console.log('PASS command depth: five intervals, partial flush/resume, tactics, first only and opt-outs');
