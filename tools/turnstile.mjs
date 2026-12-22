// Operator-only switch. No HTTP mutation route or widget credentials required.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [action, target, ...extra] = process.argv.slice(2);
if (!['on', 'off', 'status'].includes(action) || !['--local', '--remote'].includes(target) || extra.length) {
  throw new Error('Usage: node tools/turnstile.mjs on|off|status --local|--remote');
}
const local = target === '--local';
const read = action === 'status';
const value = action === 'on' ? 'true' : 'false';
const sql = read
  ? "SELECT value FROM runtime_settings WHERE key = 'turnstile_enabled'"
  : `INSERT INTO runtime_settings (key, value) VALUES ('turnstile_enabled', '${value}')
     ON CONFLICT(key) DO UPDATE SET value = excluded.value RETURNING value`;
const cli = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const output = execFileSync(process.execPath, [cli, 'd1', 'execute', 'droplet2000-db', target,
  '--config', local ? 'wrangler.local.jsonc' : 'wrangler.jsonc', '--json', '--command', sql],
  { cwd: new URL('../', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
const [result] = JSON.parse(output);
const stored = result?.results?.[0]?.value;
if (!result?.success || !['true', 'false'].includes(stored) || (!read && stored !== value)) {
  throw new Error('Could not confirm the Turnstile setting. Check D1 migration 0012.');
}
console.log(`Daily Arena Turnstile (${local ? 'local' : 'production'}): ${stored === 'true' ? 'ON' : 'OFF'}`);
