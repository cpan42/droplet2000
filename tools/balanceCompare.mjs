// Compare both sides against V5.7. Example: node tools/balanceCompare.mjs 32 101
import assert from 'node:assert/strict';
import { runOne } from './ceilingBench.mjs';
import { ENGINE_VER, ShipState } from '../src/core/world.js';

const [count = 16, start = 1] = process.argv.slice(2).map(Number);
assert.ok([count, start].every(n => Number.isSafeInteger(n) && n > 0));
for (let i = start; i < start + count; i++) {
  const seed = 'AUD-' + String(i).padStart(3, '0');
  for (const mode of ['master', 'skilled', 'casual', 'afk']) {
    for (const side of ['droplet', 'fleet']) {
      for (const engineVer of ['V5.7', ENGINE_VER]) {
        // Count reversals over 90 degrees on consecutive simulation ticks
        // with the same live Ahead Four target. Exclude Snap and hitstop.
        let tick = -1, previous, heading, reversals = 0;
        function observe(world) {
          if (world.tick === tick) return;
          tick = world.tick;
          const d = world.droplet;
          const ship = world.ships[d.currentTargetId];
          const target = ship?.state === ShipState.AHEAD_FOUR && !d.snapDash?.active ? ship : null;
          if (target && target === previous && Math.cos(d.angle - heading) < 0) reversals++;
          previous = target;
          heading = d.angle;
        }
        const { escaped, destroyed, overGEscaped, elapsedSec, rank, score } = runOne(seed, side + ':' + mode, { engineVer, observe });
        assert.equal(destroyed + escaped + overGEscaped, 2000);
        console.log(JSON.stringify({ seed, side, mode, engineVer, escaped, destroyed, overGEscaped, elapsedSec, rank, score, reversals }));
      }
    }
  }
}
