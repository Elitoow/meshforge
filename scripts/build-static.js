import { cp, mkdir, rm, copyFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const output = join(root, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const file of ['index.html', 'app.js', 'styles.css', 'README.md', 'README.pt-BR.md']) {
  await copyFile(join(root, file), join(output, file));
}
for (const directory of ['src', 'fixtures']) {
  await cp(join(root, directory), join(output, directory), { recursive: true });
}
console.log(`Static GitHub Pages bundle written to ${output}`);
