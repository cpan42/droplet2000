// Exercise the title control with a minimal DOM, in-memory storage and a controlled network.
import assert from 'node:assert/strict';
import { createTranslator } from '../src/core/i18n.js';

const events = {};
const storage = new Map();
const elements = {};
const classList = { remove() {}, toggle() {} };
function listen(event, fn) { events[event] = fn; }
globalThis.document = {
  addEventListener: listen,
  getElementById(id) {
    return elements[id] ??= {
      classList, parentElement: { classList }, addEventListener: listen,
      setAttribute(key, value) { this[key] = value; },
    };
  },
};
globalThis.window = {
  localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, val) => storage.set(key, val) },
  addEventListener: listen,
};
let intersect;
globalThis.IntersectionObserver = class {
  constructor(fn) { intersect = visible => fn([{ isIntersecting: visible }]); }
  observe() {}
};
let poll;
globalThis.setInterval = (fn, ms) => { assert.equal(ms, 15000); poll = fn; };
globalThis.clearInterval = () => { poll = null; };

const calls = [];
let reply;
globalThis.fetch = async (url, options) => {
  assert.equal(url, '/api/likes');
  calls.push(options.body && JSON.parse(options.body));
  return reply;
};
const { initSiteLike } = await import('../src/ui/siteLike.js');
const t = createTranslator('zh');
initSiteLike(t)();
assert.deepEqual(elements, {}); // Offline builds don't touch the DOM or start polling.
window.__DROPLET_ONLINE__ = true;
const render = initSiteLike(t);
const button = elements['btn-site-like'];
const count = elements['site-like-count'];
const note = elements['site-like-note'];
reply = Response.json({ total: 8 });
intersect(true);
await new Promise(resolve => setImmediate(resolve));
assert.equal(count.textContent, '8');
assert.equal(storage.size, 0);
document.hidden = true;
events.visibilitychange();
assert.equal(poll, null);
document.hidden = false;
reply = Response.json({ total: 9 });
events.visibilitychange();
await new Promise(resolve => setImmediate(resolve));
assert.equal(count.textContent, '9');
assert.equal(typeof poll, 'function');
intersect(false);
assert.equal(poll, null);

reply = new Response(null, { status: 503 });
await Promise.all([events.click(), events.click()]);
assert.equal(calls.length, 3);
assert.equal(button.disabled, false);
assert.equal(count.textContent, '9');
assert.equal(note.textContent, t.t('siteLikeError'));

reply = Response.json({ total: 10, added: false }); // The first response was lost after the write.
await events.click();
assert.equal(calls[2].token, calls[3].token);
assert.equal(button.disabled, true);
assert.equal(count.textContent, '10');
assert.equal(note.textContent, t.t('siteLikeThanks'));
t.setLang('en');
render();
assert.equal(note.textContent, 'Thanks for the like! Enjoy the game.');
initSiteLike(t);
assert.equal(button.disabled, true);
await events.click();
assert.equal(calls.length, 4);
storage.clear();
initSiteLike(t);
assert.equal(button.disabled, false);
storage.set('dd_site_like_v1', '11');
events.storage({ key: 'dd_site_like_v1' });
assert.equal(button.disabled, true);
assert.equal(count.textContent, '11');
console.log('PASS site like UI: offline, visibility, retry, double-click, bilingual thanks, permanent lock');
