import assert from 'node:assert/strict';
import { createWorld } from '../src/core/world.js';
import { BattleRenderer } from '../src/render/renderer.js';
import { Camera2D } from '../src/render/camera.js';
import { FXSystem } from '../src/render/fx.js';
import { createFrameQuality } from '../src/render/frameQuality.js';

function run(native = 2) {
  const reports = [], changes = [];
  let time = 0, cap = native;
  const quality = createFrameQuality(false, r => reports.push(r), c => changes.push(cap = c));
  const pixels = () => 1100000 * Math.min(native, cap) ** 2;
  quality.sample(time, pixels(), native);
  function advance(delta, n) {
    for (let i = 0; i < n; i++) quality.sample(time += delta, pixels(), native);
  }
  return { quality, reports, changes, advance, finish: () => quality.flush(pixels()) };
}

for (const [dt, goal, bin] of [[16, 2, 4], [20, 2, 3], [21, 1.5, 3], [25, 1.25, 2], [32, 1, 2], [40, 1, 1], [60, 1, 0]]) {
  const t = run();
  const n = Math.ceil(3000 / dt);
  t.advance(dt, n - 1);
  assert.deepEqual(t.changes, []);
  t.advance(dt, 1);
  assert.deepEqual(t.changes, goal === 2 ? [] : [goal]);
  assert.equal(t.reports[0].fps, bin);
  assert.equal(t.reports[0].mp, 3);
  assert.equal(t.reports[0].slow, dt > 34 ? n : 0);
  assert.equal(t.reports[0].frames, n);
}

const t = run();
t.advance(40, 75);
t.advance(16, 188 * 5);
assert.deepEqual(t.changes, [1]);
t.advance(16, 188);
assert.deepEqual(t.changes, [1, 1.25]);
assert.equal(t.reports.filter(r => r.event === 'quality')[1].mp, 1);
assert.equal(t.reports[1].minute, undefined);
t.advance(40, 75);
t.advance(16, 188 * 10);
assert.deepEqual(t.changes, [1, 1.25, 1]);
assert.equal(t.reports.filter(r => r.event === 'quality').length, 4);
assert.deepEqual(t.reports.filter(r => r.event === 'journey').map(r => r.key),
  ['perf:d:drop:1:4', 'perf:d:drop:1:4']);
for (const interruption of ['pause','resize','native']) {
  const p = run(interruption === 'native' ? 1 : 2);
  p.advance(40,75);
  if (interruption === 'pause') p.quality.sample();
  if (interruption === 'resize') p.quality.reset();
  p.advance(16,200);
  assert.ok(!p.reports.some(r => r.event === 'journey'));
}
t.advance(16, 90);
assert.deepEqual(t.finish(), { fps: 1, mobile: false, minute: t.reports[0].minute });
assert.equal(t.reports.filter(r => r.event === 'quality').length, 5);

const small = run(1);
small.advance(50, 120);
assert.deepEqual(small.changes, []);
const interrupted = run();
interrupted.advance(40, 40);
interrupted.quality.reset();
interrupted.advance(16, 90);
interrupted.quality.sample();
interrupted.advance(900, 1);
interrupted.advance(16, 100);
assert.equal(interrupted.reports[0].slow, 0);
assert.deepEqual(interrupted.changes, []);
assert.equal(run().finish(), undefined);
console.log('Adaptive resolution and performance samples passed');

// Check work per frame without relying on wall-clock timings on CI machines.
// Construct before installing the canvas stub to skip ship sprite generation.
const renderer = new BattleRenderer();
const world = createWorld({ seed: 'REG-GLOW', playerSide: 'droplet' });
const camera = new Camera2D();
const fx = new FXSystem();
const stack = [], tiles = [], draws = [];
const ctx = new Proxy({
  globalAlpha: 1, imageSmoothingEnabled: true,
  save() { stack.push([this.globalAlpha, this.imageSmoothingEnabled]); },
  restore() { [this.globalAlpha, this.imageSmoothingEnabled] = stack.pop(); },
  createRadialGradient() { return { addColorStop() {} }; },
  createLinearGradient() { return { addColorStop() {} }; },
  measureText() { return { width: 10 }; },
  drawImage(tile, x, y, width) { draws.push([tile, this.globalAlpha, width]); },
}, { get: (obj, key) => obj[key] ?? (() => {}) });
function renderFrame() {
  draws.length = 0;
  renderer.render(ctx, world, camera, fx, {}, { t: key => key });
  assert.equal(stack.length, 0);
  assert.equal(ctx.imageSmoothingEnabled, true);
  assert.equal(ctx.globalAlpha, 1);
}
globalThis.document = { createElement() {
  const tile = { getContext: () => ctx };
  tiles.push(tile);
  return tile;
} };
try {
  camera.resize(1200, 750);
  camera.resetForWorld(world);
  world.debrisClouds = Array.from({ length: 160 }, (_, i) => Object.freeze({
    x: i, y: i, r: 100, age: i / 4, alpha: 0.7, ignitedTimer: i === 0 ? 0.5 : 0,
  }));
  renderFrame();
  assert.equal(draws.length, 162);
  assert.equal(tiles.length, 12);
  assert.ok(tiles.reduce((area, c) => area + c.width * c.height, 0) <= 458752);
  assert.notEqual(draws[1][0], draws[2][0]);
  assert.equal(draws[1][1], 0.5);
  assert.ok(Math.abs(draws[1][2] - 220) < 1e-6);
  assert.deepEqual(draws[2].slice(1), [0.7, 200]);
  const cloud = draws[1][0];
  renderFrame();
  assert.equal(tiles.length, 12);
  camera.resize(390, 844);
  renderFrame();
  assert.equal(tiles.length, 14);
  assert.equal(draws[1][0], cloud);
  renderFrame();
  assert.equal(tiles.length, 14);
} finally {
  delete globalThis.document;
}
console.log('Bounded gradient cache, ignition and resize passed');
