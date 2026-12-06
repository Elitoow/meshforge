import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.md': 'text/markdown' };

test('Chromium imports, renders, compares and exports GLBs under a project subpath', async t => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const route = decodeURIComponent(url.pathname);
      if (!route.startsWith('/meshforge/')) { response.writeHead(404).end(); return; }
      const relative = route.slice('/meshforge/'.length) || 'index.html';
      const path = resolve(root, relative);
      if (path !== root && !path.startsWith(root + sep)) { response.writeHead(403).end(); return; }
      const bytes = await readFile(path);
      response.writeHead(200, { 'content-type': `${mime[extname(path)] || 'application/octet-stream'}; charset=utf-8` }).end(bytes);
    } catch { response.writeHead(404).end('Not found'); }
  });
  await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}/meshforge/`;
  const externalRequests = [];
  const errors = [];
  const temporary = await mkdtemp(join(tmpdir(), 'meshforge-browser-'));
  await mkdir(join(root, 'captures'), { recursive: true });
  const context = await browser.newContext({ acceptDownloads: true, hasTouch: true, viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:')) externalRequests.push(request.url()); });
  t.after(async () => { await context.close(); await browser.close(); await new Promise(resolveClose => server.close(resolveClose)); await rm(temporary, { recursive: true, force: true }); });

  await page.goto(base, { waitUntil: 'networkidle' });
  assert.match(await page.title(), /MeshForge/);
  await page.getByRole('button', { name: /Assembly Study/ }).click();
  await page.getByText('Synthetic assembly').waitFor();
  assert.equal(await page.locator('#meshTotal').textContent(), '2');
  assert.equal(await page.locator('#vertexTotal').textContent(), '11');
  assert.equal(await page.locator('#indexTotal').textContent(), '42');
  assert.equal(await page.locator('#triangleTotal').textContent(), '14');
  assert.equal(await page.locator('#materialRows .data-row').count(), 2);
  assert.match(await page.locator('#boundsCaption').textContent(), /MIN -2\.40/);
  await page.screenshot({ path: join(root, 'captures', '01-assembly-inspector.png'), fullPage: true });

  await page.getByRole('button', { name: /Survey Marker · Detailed/ }).click();
  await page.getByRole('button', { name: /Survey Marker · Lightweight/ }).click();
  await page.locator('#compareViewToggle').check({ force: true });
  assert.equal(await page.locator('#compareLabels').isVisible(), true);
  await page.locator('#wireframeToggle').check({ force: true });
  await page.screenshot({ path: join(root, 'captures', '02-side-by-side-wireframe.png'), fullPage: true });

  await page.locator('#exportMenu').click();
  const jsonDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const jsonDownload = await jsonDownloadPromise;
  const jsonPath = join(temporary, jsonDownload.suggestedFilename());
  await jsonDownload.saveAs(jsonPath);
  const report = JSON.parse(await readFile(jsonPath, 'utf8'));
  assert.equal(report.models.length, 3);
  assert.equal(report.models[0].stats.sceneTriangleCount, 14);
  assert.equal(report.models[0].sceneGraph[0].name, 'Synthetic assembly');
  assert.equal(report.models[0].materials.length, 2);
  assert.equal(report.models[0].textures.length, 0);

  await page.locator('#exportMenu').click();
  const csvDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const csvDownload = await csvDownloadPromise;
  const csvPath = join(temporary, csvDownload.suggestedFilename());
  await csvDownload.saveAs(csvPath);
  assert.match(await readFile(csvPath, 'utf8'), /fixture-assembly\.glb|fixture-assembly/);

  await page.reload({ waitUntil: 'networkidle' });
  const source = await readFile(join(root, 'fixtures', 'fixture-assembly.glb'));
  await page.locator('#fileInput').setInputFiles(join(root, 'fixtures', 'fixture-assembly.glb'));
  await page.waitForFunction(() => document.querySelector('#triangleTotal').textContent === '14');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: join(root, 'captures', '03-mobile-import.png'), fullPage: true });
  assert.ok(await page.locator('#viewer').isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));

  const canvas = page.locator('#viewer');
  const canvasBox = await canvas.boundingBox();
  let touchMoves = 0;
  await page.evaluate(() => { window.__meshforgeTouchMoves = 0; document.querySelector('#viewer').addEventListener('pointermove', event => { if (event.pointerType === 'touch') window.__meshforgeTouchMoves++; }); });
  const touch = await context.newCDPSession(page);
  const tx = canvasBox.x + canvasBox.width * 0.45, ty = canvasBox.y + canvasBox.height * 0.45;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx + 26, y: ty + 14, id: 1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  touchMoves = await page.evaluate(() => window.__meshforgeTouchMoves);
  assert.ok(touchMoves > 0, 'touch drag should reach the WebGL canvas');
  await touch.detach();

  const input = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
  const sourceView = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const sourceJsonLength = sourceView.getUint32(12, true);
  const document = JSON.parse(new TextDecoder().decode(input.subarray(20, 20 + sourceJsonLength)).trim());
  document.nodes[0].name = '<img src=x onerror="window.__meshforgeXss=1">';
  const json = new TextEncoder().encode(JSON.stringify(document));
  const jsonPadded = new Uint8Array((json.length + 3) & ~3).fill(0x20); jsonPadded.set(json);
  const sourceBinHeader = 20 + sourceJsonLength;
  const binLength = sourceView.getUint32(sourceBinHeader, true);
  const hostileBytes = new ArrayBuffer(12 + 8 + jsonPadded.length + 8 + binLength);
  const hostileView = new DataView(hostileBytes);
  hostileView.setUint32(0, 0x46546c67, true); hostileView.setUint32(4, 2, true); hostileView.setUint32(8, hostileBytes.byteLength, true);
  hostileView.setUint32(12, jsonPadded.length, true); hostileView.setUint32(16, 0x4e4f534a, true); new Uint8Array(hostileBytes, 20, jsonPadded.length).set(jsonPadded);
  const targetBin = 20 + jsonPadded.length; hostileView.setUint32(targetBin, binLength, true); hostileView.setUint32(targetBin + 4, 0x004e4942, true);
  new Uint8Array(hostileBytes, targetBin + 8).set(input.subarray(sourceBinHeader + 8, sourceBinHeader + 8 + binLength));
  await page.locator('#fileInput').setInputFiles({ name: 'hostile-meta.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(hostileBytes) });
  await page.waitForFunction(() => document.querySelector('#assetCount').textContent === '2');
  assert.equal(await page.locator('#hierarchyRows img').count(), 0);
  assert.equal(await page.evaluate(() => window.__meshforgeXss || null), null);
  assert.equal(await page.locator('#triangleTotal').textContent(), '14');
  await page.locator('#fileInput').setInputFiles({ name: '=HYPERLINK("https://invalid.example").glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(source) });
  await page.waitForFunction(() => document.querySelector('#assetCount').textContent === '3');
  await page.locator('#exportMenu').click();
  const guardedCsvPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const guardedCsv = await guardedCsvPromise;
  const guardedCsvPath = join(temporary, 'formula-guard.csv');
  await guardedCsv.saveAs(guardedCsvPath);
  assert.match(await readFile(guardedCsvPath, 'utf8'), /"'=HYPERLINK\(""https:\/\/invalid\.example/);
  await page.locator('#fileInput').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('not a GLB') });
  await page.waitForFunction(() => document.querySelector('#renderStatus').textContent.includes('is not a .glb'));
  await page.locator('#fileInput').setInputFiles({ name: 'truncated.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from([0, 1, 2, 3]) });
  await page.waitForFunction(() => document.querySelector('#renderStatus').textContent.includes('GLB header is incomplete'));
  assert.deepEqual(externalRequests, []);
  assert.deepEqual(errors, []);
});
