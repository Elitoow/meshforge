import test from 'node:test';
import assert from 'node:assert/strict';
import { createReport, toCsv } from '../src/report.js';

function csvFor(fileName, triangleCount = 12) {
  const model = {
    fileName,
    parsed: {
      stats: { meshCount: 1, vertexCount: 8, triangleCount, materialCount: 1 },
      meshRows: [], materials: [], diagnostics: []
    }
  };
  return toCsv(createReport([model], '2026-01-01T00:00:00.000Z'));
}

test('neutralizes all spreadsheet formula prefixes in untrusted filenames', () => {
  for (const prefix of ['=', '+', '-', '@']) {
    const value = `${prefix}SUM(A1:A2).glb`;
    assert.ok(csvFor(value).includes(`"'${value}"`));
  }
});

test('neutralizes formula prefixes after Unicode whitespace and controls', () => {
  for (const prefix of [' =', '\t=', '\r=', '\n=', '\u0000@', '\uFEFF=']) {
    const value = `${prefix}1+1.glb`;
    assert.ok(csvFor(value).includes(`"'${value}"`));
  }
});

test('CSV quoting preserves Unicode, separators, quotes, and line breaks', () => {
  const name = 'módulo, "Δ"\r\nlinha.glb';
  assert.ok(csvFor(name).includes('"módulo, ""Δ""\r\nlinha.glb"'));
});

test('legitimate negative numeric metrics remain numeric', () => {
  const csv = csvFor('safe.glb', -12);
  assert.match(csv, /"safe\.glb","1","8","0","-12","1","0"/);
});
