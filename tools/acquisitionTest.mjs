import { flushMetrics } from '../src/core/dailyApi.js';
import assert from 'node:assert/strict';
import { externalSite, referralSource } from '../src/core/attribution.js';
import { createAcquisition } from '../src/core/acquisition.js';

const origin = 'https://droplet2000.com/';
const resolve = ref => referralSource(new URL(origin).hostname, ref);
for (const ref of ['', 'broken', 'https://www.droplet2000.com/r/private', 'android-app://other']) {
  assert.equal(resolve(ref), 'direct');
}
assert.equal(resolve('https://reddit.com.attacker.example/'), 'external');
assert.equal(resolve('https://www.google.com/search?q=secrets'), 'search');
assert.equal(resolve('https://m.v2ex.com/t/123'), 'v2ex');

assert.equal(resolve('https://news.ycombinator.com/item?id=123'), 'hn');
assert.equal(resolve('https://news.ycombinator.com.example.org/'), 'external');
assert.equal(resolve('https://www.ycombinator.com/'), 'external');

for (const ref of [
  'https://youtube.com/', 'https://www.youtube.com/watch?v=video',
  'https://m.youtube.com/redirect?q=private', 'https://youtu.be/video',
  'https://www.youtube-nocookie.com/embed/video',
]) assert.equal(resolve(ref), 'youtube');
for (const host of ['notyoutube.com', 'youtube.com.example.org', 'youtu.be.example.org']) {
  assert.equal(resolve('https://' + host + '/'), 'external');
}

for (const host of ['x.com','www.x.com','twitter.com','mobile.twitter.com','t.co','sub.t.co','X.COM.']) {
  assert.equal(resolve('https://' + host + '/status/123?private=value'), 'x');
}
for (const host of ['notx.com','x.com.example.org','fxtwitter.com','twitter.com.example.org','not.co','t.co.example.org']) {
  assert.equal(resolve('https://' + host + '/'), 'external');
}
assert.equal(resolve('https://xhslink.com/path'), 'xhs');
assert.equal(resolve('https://b23.tv/video'), 'bilibili');
assert.equal(resolve('https://www.bilibili.com/'), 'bilibili');

const sent = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {
  sendBeacon(url, blob) { assert.equal(url, '/api/metrics'); sent.push(blob); return true; },
} });
globalThis.document = { referrer: '', visibilityState: 'visible' };
globalThis.window = {
  __DROPLET_ONLINE__: true, location: { href: origin },
  history: { state: 7, replaceState(state, _, href) { assert.equal(state, 7); window.location.href = href; } },
};
window.location.href = origin + '?source=xhs&UTM_SOURCE=github&utm_source=reddit&utm_id=abc#seed=FOO&side=fleet';
const visit = createAcquisition();
assert.equal(window.location.href, origin + '#seed=FOO&side=fleet');
visit.open('zh', false);
visit.open('zh', false);
flushMetrics();
assert.equal(sent.length, 1);
assert.equal(JSON.parse(await sent[0].text()).visit.source, 'direct');
assert.equal(visit.start().order, 1);
assert.equal(visit.finish().source, 'direct');
assert.equal(visit.finish(), undefined);
assert.equal(visit.start().order, 2);
assert.equal(visit.start().order, 3);
visit.share();
visit.share();
flushMetrics();
assert.equal(sent.length, 2);

document.referrer = 'https://www.reddit.com/private';
window.location.href = origin + '?utm_source=BILIBILI&utm_campaign=launch&utm_content=video01&seed=FOO#daily';
const referred = createAcquisition();
assert.equal(window.location.href, origin + '?seed=FOO#daily');
referred.open('en', true);
assert.equal(referred.start().source, 'reddit');
assert.equal(referred.start().order, 2);
assert.equal(referred.finish(), undefined); // restarting before the first finish
flushMetrics();
const referral = JSON.parse(await sent[2].text()).visit;
assert.deepEqual(referral, { source: 'reddit', minute: referred.current().minute, lang: 'en', mobile: true });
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
flushMetrics();
assert.equal(sent.length, 3);
referred.share();
flushMetrics();
assert.equal(sent.length, 4);
assert.equal(JSON.parse(await sent.at(-1).text()).event, 'share_success');

document.referrer = 'https://t.co/private';
window.location.href = origin + '?source=reddit&utm_source=reddit';
const fromX = createAcquisition();
fromX.open('en', false);
flushMetrics();
assert.deepEqual(JSON.parse(await sent.at(-1).text()).visit,
  { source:'x', minute:fromX.current().minute, lang:'en', mobile:false });
document.referrer = '';
window.location.href = origin + '?source=x&utm_source=x';
const untagged = createAcquisition();
untagged.open('en', false);
flushMetrics();
assert.equal(untagged.current().source, 'direct');
assert.equal(window.location.href, origin);

for (const host of ['localhost','private.lan','printer.local','example.internal','::1','127.0.0.1',
  'github.com','news.ycombinator.com','www.x.com','stats.droplet2000.com','foo.org/path','a.co.uk:80',
  'sub.-site.com','co.uk','secret@a.org','x'.repeat(40)+'.com']) assert.equal(externalSite(host), undefined, host);
assert.equal(externalSite('www.abc.com.au'), 'abc.com.au');
assert.equal(externalSite('x'.repeat(39)+'.com').length, 43);
document.referrer = 'https://tenant.private.SCI-FI.co.uk:8888/secret?token=secret';
const other = createAcquisition({ getStorage:()=>false, setStorage:()=>true });
other.open('en', false);
other.start('fleet');
other.first.action();
other.finish();
other.start('droplet');
flushMetrics();
assert.equal(other.current().source, 'external');
assert.equal(other.current().site, undefined);
const packet = await sent.at(-1).text();
assert.doesNotMatch(packet, /tenant|private|8888|secret/);
assert.deepEqual(JSON.parse(packet).items.filter(i=>i.site).map(i=>[i.stage,i.site]),
  ['home','start','engaged'].map(stage=>[stage,'sci-fi.co.uk']));
const before = sent.length;
for (const flag of ['doNotTrack', 'globalPrivacyControl']) {
  navigator[flag] = flag === 'doNotTrack' ? '1' : true;
  window.location.href = origin + 'r/abc123?Source=xhs&utm_source=xhs&sourceId=keep';
  const optedOut = createAcquisition();
  optedOut.open('en', false);
  assert.equal(optedOut.start(), undefined);
  assert.equal(window.location.href, origin + 'r/abc123?sourceId=keep');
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
flushMetrics();
assert.equal(sent.length, before);
console.log('PASS acquisition: direct, referrals, legacy tag cleanup, conversions, privacy and offline');

const events = [];
let flag;
const store = {
  getStorage() { return flag; },
  setStorage(key, value) { flag = value; return true; },
};
navigator.sendBeacon = (_, blob) => { events.push(blob); return true; };
const stages = async () => {
  flushMetrics();
  const batch = await Promise.all(events.splice(0).map(async blob => JSON.parse(await blob.text())));
  return batch.flatMap(e => e.items || [e]).filter(e => e.event === 'first_match');
};
function firstVisit(storage = store) {
  const acq = createAcquisition(storage);
  acq.open('zh', true);
  return acq;
}
firstVisit().start('fleet');
assert.equal(events.length, 0);
window.__DROPLET_ONLINE__ = true;
navigator.globalPrivacyControl = true;
firstVisit().start('fleet');
assert.equal(events.length, 0);
assert.equal(flag, undefined);
delete navigator.globalPrivacyControl;
const normal = firstVisit();
normal.start('fleet');
for (let i = 0; i < 2; i++) {
  normal.first.action();
  normal.first.box(1220);
  normal.first.tap();
  normal.first.skill();
  normal.first.advance(1800);
  normal.first.advance(3600);
}
normal.finish();
normal.first.report();
normal.first.report();
normal.first.watch();
normal.first.watch();
normal.first.shareAttempt();
normal.first.shareAttempt()();
normal.start('droplet');
normal.first.advance(3600);
normal.finish();
const first = await stages();
assert.deepEqual(first.map(e => e.stage), ['home','start','active','box','under30','tap','skill','thirty','minute','finish','engaged','report','watch','share','copied','again']);
assert(first.every(e => e.cohort === 'new' && e.visit.minute === first[0].visit.minute));
assert(first.slice(1).every(e => e.side === 'fleet'));
const retry = firstVisit();
retry.start('droplet');
retry.start('droplet');
retry.first.box(100);
retry.finish();
const repeats = await stages();
assert.deepEqual(repeats.map(e => e.stage), ['home','start','restart']);
assert(repeats.every(e => e.cohort === 'returning'));
const unavailable = firstVisit({ getStorage() {}, setStorage: () => false });
unavailable.start('droplet');
unavailable.first.quit();
unavailable.start('fleet');
unavailable.finish();
const quit = await stages();
assert.deepEqual(quit.map(e => e.stage), ['home','start','quit']);
assert(quit.every(e => e.cohort === 'unknown'));
console.log('PASS first-match lifecycle: progress, retry, quit, return, one-off copies, privacy and blocked storage');

// A visible page can keep playing after an idle first match or early restart.
// Successful orders count once per level, and never span a restart.
const issue = (page, tick) => {
  page.first.command({ tick }, 'skill', 'Q');
  page.first.action();
};
const page = firstVisit();
page.start('fleet');
issue(page, 1500);
issue(page, 3299);
assert.deepEqual((await stages()).map(e => e.stage), ['home','start','active']);
issue(page, 3300);
issue(page, 3600);
page.finish();
page.start('droplet');
issue(page, 0);
page.start('droplet');
issue(page, 60);
const qualified = await stages();
assert.deepEqual(qualified.map(e => e.stage), ['span','finish','engaged','overlap','again','multi']);
assert(qualified.every(e => e.side === 'fleet'));
const switched = firstVisit();
switched.start('droplet');
switched.start('fleet');
issue(switched, 3000);
switched.start('fleet');
issue(switched, 1);
assert.deepEqual((await stages()).map(e => e.stage), ['home','start','restart','late','span','multi']);
const short = firstVisit();
short.start('droplet');
issue(short, 30);
short.finish();
short.start('fleet');
issue(short, 150);
assert.deepEqual((await stages()).map(e => e.stage), ['home','start','active','finish','engaged','again','multi']);
console.log('PASS page engagement: sustained orders, active finish overlap and multiple commanded matches');

// Tagged links preserve the original referral and never attach a label to the session.
for (const [query, label] of [
  ['source=YouTube&utm_source=x', 'youtube'], ['Source=itch.io', 'itch'], ['source=x','x'],
  ['source=bilibili','bilibili'], ['source=reddit','reddit'], ['source=github','github'],
  ['utm_source=youtube'], ['source=constructor'], ['source=x&SOURCE=reddit'], ['source=private%2Fid'],
]) {
  document.referrer = label === 'youtube' ? 'https://github.com/test' : '';
  window.location.href = origin + '?' + query + '&seed=FOO#daily';
  const tagged = firstVisit();
  assert.equal(window.location.href, origin + '?seed=FOO#daily');
  assert.equal(tagged.current().source, document.referrer ? 'github' : 'direct');
  assert.equal(tagged.current().promotion, undefined);
  tagged.start('fleet');
  tagged.first.action();
  tagged.finish();
  tagged.start('droplet');
  const milestones = await stages();
  assert.deepEqual(milestones.map(e => e.stage), ['home','start','active','finish','engaged','again']);
  assert.ok(milestones.every(e => e.promotion === label));
  firstVisit();
  assert.equal((await stages())[0].promotion, undefined);
}
console.log('PASS promotion allowlist, ambiguous keys, independent referrals, reload and seed links');

// Visibility and resume must move one visit, even if both mobile lifecycle events fire.
const { observeVisit } = await import('../src/core/journey.js');
let ms = 0;
const handlers = {};
window.addEventListener = document.addEventListener = (name, fn) => { handlers[name] = fn; };
Object.defineProperty(globalThis, 'performance', { value: { now: () => ms }, configurable: true });
let stored;
const measurement = observeVisit({ getStorage: () => stored, setStorage: (_, value) => { stored = value; return true; } });
ms = 11000;
document.hidden = true;
handlers.visibilitychange();
handlers.pagehide();
ms += 500000;
document.hidden = false;
handlers.pageshow();
handlers.visibilitychange();
measurement.play();
measurement.play();
ms += 170000;
handlers.pagehide();
const clock = Date.now;
for (const days of [1,1,2,7,7]) {
  Date.now = () => stored.start * 60000 + days * 86400000;
  measurement.play();
}
Date.now = clock;
flushMetrics();
const all = (await Promise.all(events.map(async e => JSON.parse(await e.text())))).flatMap(e => e.items || [e]);
const stays = all.filter(e => e.event === 'dwell');
assert.deepEqual(stays.map(e => [e.last,e.next]), [[undefined,'browse:2'],['browse:2','play:2'],['play:2','play:10']]);
assert.deepEqual(all.filter(e => e.event === 'retention').map(e => e.day), [0,1,7]);
assert.equal(all.filter(e => e.key === 'visible').length, 1);
console.log('PASS visibility checkpoints, page restoration and UTC D1/D7 returns');

events.length = 0;
document.hidden = true;
const deferred = observeVisit({});
deferred.signal('shared:land');
deferred.ready();
flushMetrics();
assert.equal(events.length, 0);
document.hidden = false;
handlers.visibilitychange();
handlers.pagehide();
flushMetrics();
const observed = (await Promise.all(events.map(async e => JSON.parse(await e.text())))).flatMap(e => e.items || [e]);
assert.deepEqual(observed.filter(e=>e.key).map(e=>e.key), ['visible','shared:land','boot:slow']);
window.__DROPLET_NO_METRICS__ = true;
deferred.signal('fault:script');
flushMetrics();
assert.equal(events.length, 1, 'visible and dwell events share one envelope');
console.log('PASS background launch and QA exclusion');
