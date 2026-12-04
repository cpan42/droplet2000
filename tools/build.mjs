// Zero-dependency Node bundler: recursively resolves src/ ES modules into single self-contained dist/index.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

const visited = new Set();
const orderedFiles = [];

function collectDeps(filePath) {
  const abs = path.resolve(filePath);
  if (visited.has(abs)) return;
  visited.add(abs);

  const code = fs.readFileSync(abs, 'utf8');
  const importRegex = /^\s*import\s+[\s\S]*?from\s+['"](.+?)['"];?\s*$/gm;
  let m;
  while ((m = importRegex.exec(code)) !== null) {
    const depRel = m[1];
    const depAbs = path.resolve(path.dirname(abs), depRel);
    collectDeps(depAbs);
  }
  orderedFiles.push(abs);
}

collectDeps(path.join(srcDir, 'main.js'));

const bundledChunks = orderedFiles.map((abs) => {
  const rel = path.relative(srcDir, abs);
  let code = fs.readFileSync(abs, 'utf8');
  // Strip ES module import statements
  code = code.replace(/^\s*import\s+[\s\S]*?from\s+['"].+?['"];?\s*$/gm, '');
  // Strip leading export keywords while keeping declarations intact
  code = code.replace(/^\s*export\s+(?=(const|let|var|function|class|async\s+function)\b)/gm, '');
  return `// === ${rel} ===\n${code.trim()}`;
});

const jsBundle = `(function() {\n'use strict';\n\n${bundledChunks.join('\n\n')}\n\n})();`;
// Validate syntax & zero top-level duplicate declaration collisions in bundled IIFE!
new Function(jsBundle);
const css = fs.readFileSync(path.join(srcDir, 'style.css'), 'utf8');
let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');

html = html.replace(
  /<link\s+rel="stylesheet"\s+href="\.\/style\.css"\s*\/>/,
  `<style>\n${css}\n</style>`
);
html = html.replace(
  /<script\s+type="module"\s+src="\.\/main\.js"><\/script>/,
  `<script>\n${jsBundle}\n</script>`
);

fs.mkdirSync(distDir, { recursive: true });
const outPath = path.join(distDir, 'index.html');
fs.writeFileSync(outPath, html, 'utf8');

const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built single-file bundle: ${outPath} (${sizeKb} KB, ${orderedFiles.length} modules)`);

// Self-contained hygiene check
if (/<script[^>]+src=|<link[^>]+href=|https?:\/\//i.test(html)) {
  console.error('ERROR: External asset/link reference detected in dist/index.html!');
  process.exit(1);
}
if (Number(sizeKb) > 300) {
  console.warn(`WARNING: Bundle size ${sizeKb} KB exceeds 300 KB target!`);
}
console.log('Self-contained zero-external-asset verification PASSED!');
