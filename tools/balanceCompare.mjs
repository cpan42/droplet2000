// Compare both sides against V5.5. Example: node tools/balanceCompare.mjs 32 101
import assert from 'node:assert/strict';
import { runOne } from './ceilingBench.mjs';
import { ENGINE_VER } from '../src/core/world.js';

const [count = 16, start = 1] = process.argv.slice(2).map(Number);
assert.ok([count, start].every(n => Number.isSafeInteger(n) && n > 0));
for (let i = start; i < start + count; i++) {
  const seed = 'AUD-' + String(i).padStart(3, '0');
  for (const mode of ['master', 'skilled', 'casual', 'afk']) {
    for (const side of ['droplet', 'fleet']) {
      for (const engineVer of ['V5.5', ENGINE_VER]) {
        const { escaped, destroyed, overGEscaped, elapsedSec, rank, score } = runOne(seed, side + ':' + mode, { engineVer });
        assert.equal(destroyed + escaped + overGEscaped, 2000);
        console.log(JSON.stringify({ seed, side, mode, engineVer, escaped, destroyed, overGEscaped, elapsedSec, rank, score }));
      }
    }
  }
}
