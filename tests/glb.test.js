import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseGlb } from '../src/glb.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

function makeTriangleGlb({ shortIndexView = false, hugeAccessor = false, translation = null, parentTranslation = null, mode = 4, scale = null, rotation = null, matrix = null } = {}) {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const indices = new Uint16Array([0, 1, 2]);
  const bin = new Uint8Array(positions.byteLength + indices.byteLength);
  bin.set(new Uint8Array(positions.buffer), 0);
  bin.set(new Uint8Array(indices.buffer), positions.byteLength);
  const transform = { ...(translation ? { translation } : {}), ...(scale ? { scale } : {}), ...(rotation ? { rotation } : {}), ...(matrix ? { matrix } : {}) };
  const doc = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: bin.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: shortIndexView ? 2 : indices.byteLength }
    ],
    accessors: [
      hugeAccessor ? { componentType: 5126, count: 2000001, type: 'VEC3' } : { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 1, componentType: 5123, count: 3, type: 'SCALAR' }
    ],
    meshes: [{ name: 'Triangle', primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode }] }],
    nodes: parentTranslation
      ? [{ name: 'Parent', translation: parentTranslation, children: [1] }, { name: 'Root Node', mesh: 0, ...transform }]
      : [{ name: 'Root Node', mesh: 0, ...transform }],
    scenes: [{ nodes: [0] }],
    scene: 0
  };
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const jsonPadded = new Uint8Array((json.length + 3) & ~3).fill(0x20);
  jsonPadded.set(json);
  const binPadded = new Uint8Array((bin.byteLength + 3) & ~3);
  binPadded.set(bin);
  const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonPadded.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, jsonPadded.length).set(jsonPadded);
  const binHeader = 20 + jsonPadded.length;
  view.setUint32(binHeader, binPadded.length, true);
  view.setUint32(binHeader + 4, 0x004e4942, true);
  new Uint8Array(out, binHeader + 8).set(binPadded);
  return out;
}

test('reads real GLB geometry statistics and computed bounds', () => {
  const result = parseGlb(makeTriangleGlb());
  assert.equal(result.stats.meshCount, 1);
  assert.equal(result.stats.vertexCount, 3);
  assert.equal(result.stats.triangleCount, 1);
  assert.deepEqual(result.stats.bounds.min, [0, 0, 0]);
  assert.deepEqual(result.stats.bounds.max, [1, 1, 0]);
  assert.equal(result.stats.indexCount, 3);
  assert.deepEqual(result.sceneGraph[0].children, []);
  assert.deepEqual(result.stats.sceneBounds.max, [1, 1, 0]);
  assert.equal(result.diagnostics.filter(x => x.severity === 'error').length, 0);
});

test('applies scene node translations to visible geometry and world bounds', () => {
  const result = parseGlb(makeTriangleGlb({ translation: [4, -2, 3] }));
  assert.deepEqual(result.stats.sceneBounds.min, [4, -2, 3]);
  assert.deepEqual(result.stats.sceneBounds.max, [5, -1, 3]);
  assert.deepEqual(result.primitives[0].positions.slice(0, 3), [4, -2, 3]);
  assert.equal(result.sceneGraph[0].name, 'Root Node');
});

test('applies node scale, quaternion rotation, and matrix transforms to world bounds', () => {
  const scaled = parseGlb(makeTriangleGlb({ scale: [2, 3, 4] }));
  assert.deepEqual(scaled.stats.sceneBounds.min, [0, 0, 0]);
  assert.deepEqual(scaled.stats.sceneBounds.max, [2, 3, 0]);

  const halfTurn = Math.SQRT1_2;
  const rotated = parseGlb(makeTriangleGlb({ rotation: [0, 0, halfTurn, halfTurn] }));
  rotated.stats.sceneBounds.min.forEach((value, index) => assert.ok(Math.abs(value - [-1, 0, 0][index]) < 1e-12));
  rotated.stats.sceneBounds.max.forEach((value, index) => assert.ok(Math.abs(value - [0, 1, 0][index]) < 1e-12));

  const matrix = [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 5, 6, 7, 1];
  const matrixResult = parseGlb(makeTriangleGlb({ matrix }));
  assert.deepEqual(matrixResult.stats.sceneBounds.min, [5, 6, 7]);
  assert.deepEqual(matrixResult.stats.sceneBounds.max, [7, 9, 7]);
});
test('composes parent and child node translations in the scene hierarchy', () => {
  const result = parseGlb(makeTriangleGlb({ translation: [4, -2, 3], parentTranslation: [1, 3, -1] }));
  assert.deepEqual(result.stats.sceneBounds.min, [5, 1, 2]);
  assert.deepEqual(result.stats.sceneBounds.max, [6, 2, 2]);
  assert.equal(result.sceneGraph[0].children[0].name, 'Root Node');
});

test('keeps external image references as metadata and never loads them', () => {
  const source = makeTriangleGlb();
  const bytes = new Uint8Array(source);
  const view = new DataView(source);
  const jsonLength = view.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)).trim());
  doc.images = [{ uri: 'https://invalid.example/image.png' }];
  doc.textures = [{ source: 0 }];
  const json = new TextEncoder().encode(JSON.stringify(doc));
  const jsonPadded = new Uint8Array((json.length + 3) & ~3).fill(0x20); jsonPadded.set(json);
  const binOffset = 20 + jsonLength;
  const binLength = view.getUint32(binOffset, true);
  const total = 12 + 8 + jsonPadded.length + 8 + binLength;
  const out = new ArrayBuffer(total); const outView = new DataView(out);
  outView.setUint32(0, 0x46546c67, true); outView.setUint32(4, 2, true); outView.setUint32(8, total, true);
  outView.setUint32(12, jsonPadded.length, true); outView.setUint32(16, 0x4e4f534a, true); new Uint8Array(out, 20, jsonPadded.length).set(jsonPadded);
  const nextBin = 20 + jsonPadded.length; outView.setUint32(nextBin, binLength, true); outView.setUint32(nextBin + 4, 0x004e4942, true);
  new Uint8Array(out, nextBin + 8).set(bytes.subarray(binOffset + 8, binOffset + 8 + binLength));
  const result = parseGlb(out);
  assert.equal(result.textures[0].uri, 'https://invalid.example/image.png');
  assert.equal(result.diagnostics.some(item => item.code === 'EXTERNAL_IMAGE'), true);
});

test('synthetic assembly fixture exercises nested transforms and multiple materials', async () => {
  const input = await readFile(join(root, 'fixtures', 'fixture-assembly.glb'));
  const result = parseGlb(input);
  assert.equal(result.stats.meshCount, 2);
  assert.equal(result.materials.length, 2);
  assert.equal(result.sceneGraph[0].children.length, 2);
  assert.deepEqual(result.stats.sceneBounds.min, [-2.4, -1.25, -1]);
  result.stats.sceneBounds.max.forEach((value, index) => assert.ok(Math.abs(value - [2.4, 1.4, 1][index]) < 1e-6));
  assert.equal(result.stats.sceneTriangleCount, 14);
});

test('rejects a non GLB file with an actionable error', () => {
  assert.throws(() => parseGlb(new ArrayBuffer(16)), /GLB magic|GLB header/i);
});

test('rejects inconsistent declared GLB lengths and truncated chunks', () => {
  const mismatch = makeTriangleGlb();
  new DataView(mismatch).setUint32(8, mismatch.byteLength - 4, true);
  assert.throws(() => parseGlb(mismatch), /length mismatch/i);
  const truncated = makeTriangleGlb();
  new DataView(truncated).setUint32(12, 0xfffffff0, true);
  assert.throws(() => parseGlb(truncated), /chunk exceeds/i);
});

test('reports accessors that exceed their binary buffer view', () => {
  const result = parseGlb(makeTriangleGlb({ shortIndexView: true }));
  assert.equal(result.diagnostics.some(x => x.code === 'ACCESSOR_OUT_OF_BOUNDS' && x.severity === 'error'), true);
});

test('does not count or draw non-triangle primitive modes as triangle geometry', () => {
  const result = parseGlb(makeTriangleGlb({ mode: 1 }));
  assert.equal(result.stats.triangleCount, 0);
  assert.equal(result.stats.sceneTriangleCount, 0);
  assert.equal(result.primitives[0].mode, 1);
  assert.equal(result.diagnostics.some(item => item.code === 'PRIMITIVE_MODE' && item.severity === 'warning'), true);
});

test('rejects accessor declarations that exceed the bounded preview budget', () => {
  const result = parseGlb(makeTriangleGlb({ hugeAccessor: true }));
  assert.equal(result.diagnostics.some(x => x.code === 'ACCESSOR_LIMIT' && x.severity === 'error'), true);
});
