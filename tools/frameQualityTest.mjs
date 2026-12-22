import assert from 'node:assert/strict';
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
