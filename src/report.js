export function createReport(models, generatedAt = new Date().toISOString()) {
  return {
    tool: 'MeshForge',
    version: '0.1.1-experimental',
    generatedAt,
    processing: 'local browser only',
    models: models.map(model => ({
      fileName: model.fileName,
      stats: model.parsed.stats,
      sceneGraph: model.parsed.sceneGraph,
      meshes: model.parsed.meshRows,
      materials: model.parsed.materials,
      textures: model.parsed.textures,
      diagnostics: model.parsed.diagnostics
    }))
  };
}

function csvCell(value, { untrustedText = false } = {}) {
  let text = String(value ?? '');
  if (untrustedText && /^[\s\u0000-\u001f\uFEFF]*[=+\-@]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(report) {
  const rows = ['file,meshes,vertices,indices,triangles,materials,diagnostics'];
  for (const model of report.models) {
    rows.push([
      csvCell(model.fileName, { untrustedText: true }),
      csvCell(model.stats.meshCount),
      csvCell(model.stats.sceneVertexCount ?? model.stats.vertexCount),
      csvCell(model.stats.sceneIndexCount ?? model.stats.indexCount ?? 0),
      csvCell(model.stats.sceneTriangleCount ?? model.stats.triangleCount),
      csvCell(model.stats.materialCount),
      csvCell(model.diagnostics.length)
    ].join(','));
  }
  return rows.join('\r\n');
}
