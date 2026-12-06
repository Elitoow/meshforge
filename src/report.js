export function createReport(models, generatedAt = new Date().toISOString()) {
  return {
    tool: 'MeshForge',
    version: '0.1.0-experimental',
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

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(report) {
  const rows = ['file,meshes,vertices,indices,triangles,materials,diagnostics'];
  for (const model of report.models) {
    rows.push([
      model.fileName,
      model.stats.meshCount,
      model.stats.sceneVertexCount ?? model.stats.vertexCount,
      model.stats.sceneIndexCount ?? model.stats.indexCount ?? 0,
      model.stats.sceneTriangleCount ?? model.stats.triangleCount,
      model.stats.materialCount,
      model.diagnostics.length
    ].map(csvCell).join(','));
  }
  return rows.join('\r\n');
}
