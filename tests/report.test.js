import test from 'node:test';
import assert from 'node:assert/strict';
import { createReport, toCsv } from '../src/report.js';

const models = [{
  fileName: 'mesh, "north".glb',
  parsed: { stats: { meshCount: 1, vertexCount: 8, indexCount: 36, triangleCount: 12, sceneVertexCount: 8, sceneIndexCount: 36, sceneTriangleCount: 12, materialCount: 1, bounds: { min: [-1,-1,-1], max: [1,1,1] } }, sceneGraph: [], meshRows: [], materials: [], textures: [], diagnostics: [] }
}];

test('creates a report from parsed model results without fabricated measurements', () => {
  const report = createReport(models, '2026-01-01T00:00:00.000Z');
  assert.equal(report.version, '0.1.1-experimental');
  assert.equal(report.models[0].stats.triangleCount, 12);
  assert.equal(report.models[0].fileName, 'mesh, "north".glb');
  assert.equal(report.models[0].stats.bounds.max[1], 1);
});

test('exports quoted CSV rows from the report values', () => {
  const csv = toCsv(createReport(models, '2026-01-01T00:00:00.000Z'));
  assert.match(csv, /"mesh, ""north""\.glb","1","8","36","12","1","0"/);
});

test('neutralizes spreadsheet formulas after leading whitespace in CSV cells', () => {
  const report = createReport([{ ...models[0], fileName: '  =HYPERLINK("https://example.test")' }], '2026-01-01T00:00:00.000Z');
  const csv = toCsv(report);
  assert.match(csv, /"'  =HYPERLINK/);
});
