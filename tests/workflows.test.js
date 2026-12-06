import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = name => readFile(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
const artifactName = 'meshforge-pages-${{ github.run_id }}-${{ github.run_attempt }}';

test('CI runs checks and all referenced Actions use verified full SHAs', async () => {
  const ci = await read('ci.yml');
  assert.match(ci, /push:/);
  assert.match(ci, /pull_request:/);
  assert.match(ci, /permissions:\s+contents:\s+read/);
  assert.match(ci, /npm test/);
  assert.match(ci, /npm run build/);
  assert.match(ci, /npm run validate:build/);
  assert.match(ci, /npm run test:browser/);
  const refs = [...ci.matchAll(/uses:\s*([^\s]+)/g)].map(match => match[1]);
  assert.ok(refs.length >= 2);
  assert.ok(refs.every(ref => /@[0-9a-f]{40}$/.test(ref)), refs.join('\n'));
});

test('Pages deploy is manual with matching per-attempt artifacts and minimum permissions', async () => {
  const pages = await read('pages.yml');
  assert.match(pages, /workflow_dispatch:/);
  assert.doesNotMatch(pages, /^\s+(push|pull_request):/m);
  assert.match(pages, /contents:\s+read/);
  assert.match(pages, /pages:\s+write/);
  assert.match(pages, /id-token:\s+write/);
  assert.ok(pages.includes(`          name: ${artifactName}`));
  assert.ok(pages.includes(`          artifact_name: ${artifactName}`));
  const refs = [...pages.matchAll(/uses:\s*([^\s]+)/g)].map(match => match[1]);
  assert.ok(refs.every(ref => /@[0-9a-f]{40}$/.test(ref)), refs.join('\n'));
});

test('static assets remain relative and all linked material is copied to the build', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const build = await readFile(new URL('../scripts/build-static.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /(?:src|href)=["']\//i);
  assert.match(html, /href="\.\/styles\.css"/);
  assert.match(html, /href="\.\/favicon\.svg"/);
  assert.match(app, /fetch\(`\.\/fixtures\//);
  for (const path of ['favicon.svg', 'docs', 'captures']) assert.ok(build.includes(`'${path}'`));
});
