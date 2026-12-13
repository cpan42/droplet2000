import assert from 'node:assert/strict';
import { resolveChannel } from '../src/core/attribution.js';
import { createAcquisition } from '../src/core/acquisition.js';

const origin = 'https://droplet2000.com/';
const resolve = (query, ref) => resolveChannel(new URL(origin + query), ref);
const direct = { source: 'direct', method: 'none' };
for (const ref of ['', 'broken', 'https://www.droplet2000.com/r/private', 'android-app://other']) {
  assert.deepEqual(resolve('', ref), direct);
}
assert.equal(resolve('', 'https://reddit.com.attacker.example/').source, 'external');
assert.equal(resolve('', 'https://www.google.com/search?q=secrets').source, 'search');
assert.equal(resolve('?utm_source=constructor', 'https://m.v2ex.com/t/123').source, 'v2ex');
assert.deepEqual(resolve('?utm_source=xhs&utm_content=private&utm_campaign=secret'), {
  source: 'xhs', method: 'utm', campaign: '', content: '',
});

const sent = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
  sendBeacon(url, blob) { assert.equal(url, '/api/metrics'); sent.push(blob); return true; },
} });
globalThis.document = { referrer: '', visibilityState: 'visible' };
globalThis.window = {
  __DROPLET_ONLINE__: true, location: { href: origin },
  history: { state: 7, replaceState(state, _, href) { assert.equal(state, 7); window.location.href = href; } },
};
const visit = createAcquisition();
visit.open('zh', false);
visit.open('zh', false);
assert.equal(sent.length, 1);
assert.equal(JSON.parse(await sent[0].text()).visit.source, 'direct');
assert.equal(visit.start().order, 1);
assert.equal(visit.finish().source, 'direct');
assert.equal(visit.finish(), undefined);
assert.equal(visit.start().order, 2);
assert.equal(visit.start().order, 3);
visit.share();
visit.share();
assert.equal(sent.length, 2);

document.referrer = 'https://www.reddit.com/private';
window.location.href = origin + '?utm_source=BILIBILI&utm_campaign=launch&utm_content=video01&seed=FOO#daily';
const tagged = createAcquisition();
assert.equal(window.location.href, origin + '?seed=FOO#daily');
tagged.open('en', true);
assert.equal(tagged.start().source, 'bilibili');
assert.equal(tagged.start().content, 'video01');
assert.equal(tagged.finish(), undefined); // restarting before the first finish
assert.ok(!(await sent[2].text()).includes('private'));
// Saving a PNG always downloads the file, even when native sharing is available.
const { platform } = await import('../src/core/platform.js');
const canvas = { toBlob(cb) { cb(new Blob(['png'])); } };
const downloads = [];
document.createElement = () => ({ click() { downloads.push(this.download); }, remove() {} });
document.body = { appendChild() {} };
let shareCalls = 0;
navigator.canShare = () => true;
navigator.share = async () => { shareCalls++; };
assert.equal(await platform.shareOrDownloadImage(canvas, 'test.png', ''), true);
assert.equal(await platform.shareOrDownloadImage({ toBlob(cb) { cb(null); } }, 'failed.png', ''), false);
assert.deepEqual(downloads, ['test.png']);
assert.equal(shareCalls, 0);
assert.equal(sent.length, 3);
tagged.share();
assert.equal(sent.length, 4);
assert.equal(JSON.parse(await sent.at(-1).text()).event, 'share_success');

const before = sent.length;
for (const flag of ['doNotTrack', 'globalPrivacyControl']) {
  navigator[flag] = flag === 'doNotTrack' ? '1' : true;
  window.location.href = origin + '?utm_source=xhs';
  const optedOut = createAcquisition();
  optedOut.open('en', false);
  assert.equal(optedOut.start(), undefined);
  assert.equal(window.location.href, origin);
  delete navigator[flag];
}
document.visibilityState = 'hidden';
let reveal;
document.addEventListener = (type, cb) => { assert.equal(type, 'visibilitychange'); reveal = cb; };
const background = createAcquisition();
background.open('en', false);
assert.equal(background.current(), undefined);
document.visibilityState = 'visible';
navigator.sendBeacon = () => { throw new Error('telemetry unavailable'); };
reveal();
assert.equal(background.start().order, 1);
window.__DROPLET_ONLINE__ = false;
createAcquisition().open('zh', false);
assert.equal(sent.length, before);
console.log('PASS acquisition: direct, referrals, tags, cleanup, conversions, privacy and offline');
