// Validate public links and localization without network requests.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { I18N } from '../src/core/i18n.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const list = folder => readdirSync(resolve(root, folder), { recursive: true });
const placeholders = text => [...new Set(text.match(/\{\w+\}/g))].sort();

function compare(zh, en, path) {
  if (typeof zh === 'string') {
    assert.ok(zh.trim() && typeof en === 'string' && en.trim(), 'Empty translation at ' + path);
    assert.deepEqual(placeholders(en), placeholders(zh), 'Placeholder mismatch at ' + path);
    return;
  }
  assert.ok(zh && en && typeof zh === 'object' && typeof en === 'object' &&
    Array.isArray(zh) === Array.isArray(en), 'Inconsistent translation type at ' + path);
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort(), 'Different keys at ' + path);
  for (const key of Object.keys(zh)) compare(zh[key], en[key], path + '.' + key);
}
compare(I18N.zh, I18N.en, 'I18N');

for (const file of list('src').filter(name => name.endsWith('.js'))) {
  const code = readFileSync(resolve(root, 'src', file), 'utf8');
  for (const [, key] of code.matchAll(/\.t\(\s*['"]([\w.]+)['"]\s*[,)]/g)) {
    assert.ok(Object.hasOwn(I18N.zh, key), file + ': unknown translation ' + key);
  }
}

const pages = ['README.md', 'README.zh-CN.md', 'CONTRIBUTING.md', 'CHANGELOG.md']
  .filter(name => existsSync(resolve(root, name)));
for (const file of list('docs').filter(name => name.endsWith('.md'))) pages.push('docs/' + file);
let checked = 0;
for (const page of pages) {
  const file = resolve(root, page);
  const text = readFileSync(file, 'utf8').replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '');
  for (const [, link] of text.matchAll(/\]\(([^\s)]+)/g)) {
    const path = link.split(/[?#]/)[0];
    if (!path || /^(?:[\w+.-]+:|\/\/)/.test(path)) continue;
    assert.ok(existsSync(resolve(dirname(file), decodeURIComponent(path))), page + ': missing ' + link);
    checked++;
  }
}
console.log('PASS translation keys and placeholders, ' + checked + ' relative links in ' + pages.length + ' documents');
