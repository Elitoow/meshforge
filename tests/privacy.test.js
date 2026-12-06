import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('application asset references remain local and dependency-free', async () => {
  const files = ['index.html', 'app.js', 'styles.css', 'src/glb.js', 'src/report.js'];
  const contents = await Promise.all(files.map(file => readFile(join(root, file), 'utf8')));
  for (const source of contents) {
    assert.equal(/https?:\/\//i.test(source), false, 'source must not contain remote URLs');
    assert.equal(/(?:src|href)=["']\/\//i.test(source), false, 'asset links must be relative or local');
  }
  assert.match(contents[0], /\.\/styles\.css/);
  assert.match(contents[0], /\.\/app\.js/);
  assert.match(contents[1], /fetch\(`\.\/fixtures\//);
});
