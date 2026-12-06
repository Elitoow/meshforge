import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGlb } from '../src/glb.js';

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

function makeDocumentGlb(document, { duplicateJson = false, duplicateBin = false, binBeforeJson = false, invalidChunkLength = false } = {}) {
  const json = new TextEncoder().encode(JSON.stringify(document));
  const jsonPadded = new Uint8Array((json.length + 3) & ~3).fill(0x20);
  jsonPadded.set(json);
  const chunks = [];
  const jsonPart = { type: JSON_CHUNK, data: jsonPadded };
  const binPart = { type: BIN_CHUNK, data: new Uint8Array() };
  if (binBeforeJson) chunks.push(binPart, jsonPart);
  else chunks.push(jsonPart);
  if (duplicateJson) chunks.push(jsonPart);
  if (duplicateBin) chunks.push(binPart, binPart);
  const total = 12 + chunks.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const output = new ArrayBuffer(total);
  const view = new DataView(output);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  let offset = 12;
  for (const [index, chunk] of chunks.entries()) {
    const length = chunk.data.byteLength + (invalidChunkLength && index === 0 ? 1 : 0);
    view.setUint32(offset, length, true);
    view.setUint32(offset + 4, chunk.type, true);
    new Uint8Array(output, offset + 8, chunk.data.byteLength).set(chunk.data);
    offset += 8 + chunk.data.byteLength;
  }
  return output;
}

test('rejects a GLB JSON root that is not an object', () => {
  assert.throws(() => parseGlb(makeDocumentGlb([])), /JSON root.*object/i);
});

test('rejects duplicate JSON chunks', () => {
  assert.throws(() => parseGlb(makeDocumentGlb({ asset: { version: '2.0' } }, { duplicateJson: true })), /duplicate JSON/i);
});

test('rejects duplicate BIN chunks, including empty chunks', () => {
  assert.throws(() => parseGlb(makeDocumentGlb({ asset: { version: '2.0' } }, { duplicateBin: true })), /duplicate BIN/i);
});

test('requires the JSON chunk first and rejects unaligned chunk lengths', () => {
  assert.throws(() => parseGlb(makeDocumentGlb({ asset: { version: '2.0' } }, { binBeforeJson: true })), /JSON chunk must be first/i);
  assert.throws(() => parseGlb(makeDocumentGlb({ asset: { version: '2.0' } }, { invalidChunkLength: true })), /multiple of four/i);
});

test('diagnoses malformed buffer view numeric fields', () => {
  const result = parseGlb(makeDocumentGlb({ asset: { version: '2.0' }, buffers: [{ byteLength: 0 }], bufferViews: [{ buffer: 0, byteLength: null }] }));
  assert.ok(result.diagnostics.some(item => item.code === 'BUFFER_VIEW_INVALID' && item.severity === 'error'));
});

test('rejects non-array geometry collections with an actionable error', () => {
  assert.throws(() => parseGlb(makeDocumentGlb({ asset: { version: '2.0' }, meshes: {} })), /meshes.*array/i);
});

test('diagnoses malformed node transforms and child lists without crashing', () => {
  const transform = parseGlb(makeDocumentGlb({ asset: { version: '2.0' }, meshes: [{ primitives: [] }], nodes: [{ mesh: 0, rotation: [0, 0, 1] }], scenes: [{ nodes: [0] }] }));
  assert.ok(transform.diagnostics.some(item => item.code === 'NODE_TRANSFORM_INVALID' && item.severity === 'error'));

  const children = parseGlb(makeDocumentGlb({ asset: { version: '2.0' }, nodes: [{ children: {} }], scenes: [{ nodes: [0] }] }));
  assert.ok(children.diagnostics.some(item => item.code === 'NODE_CHILDREN_INVALID' && item.severity === 'error'));
});

test('diagnoses invalid buffer-view strides', () => {
  const result = parseGlb(makeDocumentGlb({ asset: { version: '2.0' }, buffers: [{ byteLength: 0 }], bufferViews: [{ buffer: 0, byteLength: 0, byteStride: 3 }] }));
  assert.ok(result.diagnostics.some(item => item.code === 'BUFFER_VIEW_INVALID' && item.severity === 'error'));
});
test('external buffer and image URIs are diagnosed without fetching', () => {
  const result = parseGlb(makeDocumentGlb({
    asset: { version: '2.0' }, buffers: [{ uri: 'https://invalid.example/model.bin', byteLength: 0 }],
    images: [{ uri: 'https://invalid.example/image.png' }]
  }));
  assert.ok(result.diagnostics.some(item => item.code === 'EXTERNAL_BUFFER'));
  assert.ok(result.diagnostics.some(item => item.code === 'EXTERNAL_IMAGE'));
});
