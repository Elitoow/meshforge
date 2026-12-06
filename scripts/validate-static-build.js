import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { parseGlb } from '../src/glb.js';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const allowedFiles = new Set([
  'README.md', 'README.pt-BR.md', 'LICENSE', 'SECURITY.md', 'THIRD_PARTY_NOTICES.md',
  'index.html', 'app.js', 'styles.css', 'favicon.svg',
  'docs/ARCHITECTURE.md', 'docs/GLB-COMPATIBILITY.md', 'docs/PROVENANCE.md',
  'src/glb.js', 'src/report.js',
  'captures/01-assembly-inspector.png', 'captures/02-side-by-side-wireframe.png', 'captures/03-mobile-import.png',
  'fixtures/fixture-assembly.glb', 'fixtures/fixture-cube-detailed.glb',
  'fixtures/fixture-cube-lightweight.glb', 'fixtures/fixture-pyramid.glb'
]);

async function walk(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await walk(absolute));
    else if (entry.isFile()) result.push(relative(dist, absolute).split(sep).join('/'));
    else throw new Error(`Unexpected non-file artifact: ${absolute}`);
  }
  return result;
}

const actualFiles = new Set(await walk(dist));
assert.deepEqual([...actualFiles].sort(), [...allowedFiles].sort(), 'static build must match the reviewed public allowlist');
for (const relativePath of allowedFiles) {
  const content = await readFile(join(dist, relativePath));
  assert.ok(content.length > 0, `empty static artifact: ${relativePath}`);
  if (relativePath.endsWith('.glb')) parseGlb(content);
}

const html = await readFile(join(dist, 'index.html'), 'utf8');
assert.match(html, /app\.js/);
assert.match(html, /styles\.css/);
assert.match(html, /favicon\.svg/);
assert.doesNotMatch(html, /https?:\/\//i, 'HTML must not reference remote resources');
console.log(`Static artifact validation passed: ${actualFiles.size} allowlisted files; four synthetic GLB fixtures parsed.`);
