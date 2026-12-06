const COMPONENTS = { 5120: [1, 'getInt8'], 5121: [1, 'getUint8'], 5122: [2, 'getInt16'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] };
const TYPE_WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;
const MAGIC = 0x46546c67;
const MAX_ACCESSOR_COMPONENTS = 3_000_000;
const MAX_TOTAL_ACCESSOR_COMPONENTS = 6_000_000;
const MAX_SCENE_COMPONENTS = 6_000_000;

function diagnostic(list, severity, code, message) {
  list.push({ severity, code, message });
}

function boundsOf(positions) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis];
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  return positions.length ? { min, max } : { min: [0, 0, 0], max: [0, 0, 0] };
}

function multiply4(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
}

function nodeMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16 && node.matrix.every(Number.isFinite)) return node.matrix;
  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * sx, (2 * (xy + wz)) * sx, (2 * (xz - wy)) * sx, 0,
    (2 * (xy - wz)) * sy, (1 - 2 * (xx + zz)) * sy, (2 * (yz + wx)) * sy, 0,
    (2 * (xz + wy)) * sz, (2 * (yz - wx)) * sz, (1 - 2 * (xx + yy)) * sz, 0,
    tx, ty, tz, 1
  ];
}

function transformPositions(positions, matrix) {
  const transformed = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    transformed.push(
      matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14]
    );
  }
  return transformed;
}

function applyScene(document, geometry, diagnostics) {
  const nodes = document.nodes || [];
  const scenes = document.scenes || [];
  const activeSceneIndex = document.scene ?? 0;
  const activeScene = Number.isSafeInteger(activeSceneIndex) && activeSceneIndex >= 0 ? scenes[activeSceneIndex] : null;
  if (scenes.length && !activeScene) diagnostic(diagnostics, 'error', 'SCENE_MISSING', 'The selected scene does not exist.');
  let roots;
  if (activeScene?.nodes !== undefined) {
    if (!Array.isArray(activeScene.nodes)) {
      diagnostic(diagnostics, 'error', 'SCENE_NODES_INVALID', 'The active scene nodes field must be an array.');
      roots = [];
    } else roots = activeScene.nodes;
  } else roots = nodes.map((_, index) => index).filter(index => !nodes.some(node => node.children?.includes(index)));
  const instances = [];
  let sceneComponents = 0;
  let sceneLimitReported = false;
  function visit(index, parentMatrix, path) {
    const node = nodes[index];
    if (!node) {
      diagnostic(diagnostics, 'error', 'NODE_MISSING', `Scene references missing node ${index}.`);
      return null;
    }
    if (path.size > 512) {
      diagnostic(diagnostics, 'error', 'NODE_DEPTH_LIMIT', `Scene hierarchy exceeds the preview depth limit at node ${index}.`);
      return null;
    }
    if (path.has(index)) {
      diagnostic(diagnostics, 'error', 'NODE_CYCLE', `Scene node cycle detected at node ${index}.`);
      return null;
    }
    const transformKeys = ['translation', 'rotation', 'scale'];
    let transformValid = true;
    if (node.matrix !== undefined) {
      if (!Array.isArray(node.matrix) || node.matrix.length !== 16 || !node.matrix.every(Number.isFinite)) {
        diagnostic(diagnostics, 'error', 'NODE_TRANSFORM_INVALID', `Node ${index} has an invalid matrix transform.`);
        transformValid = false;
      }
      if (transformKeys.some(key => node[key] !== undefined)) {
        diagnostic(diagnostics, 'error', 'NODE_TRANSFORM_CONFLICT', `Node ${index} combines matrix and TRS transforms.`);
        transformValid = false;
      }
    } else {
      for (const [key, length] of [['translation', 3], ['rotation', 4], ['scale', 3]]) {
        if (node[key] !== undefined && (!Array.isArray(node[key]) || node[key].length !== length || !node[key].every(Number.isFinite))) {
          diagnostic(diagnostics, 'error', 'NODE_TRANSFORM_INVALID', `Node ${index} has an invalid ${key} transform.`);
          transformValid = false;
        }
      }
    }
    if (!transformValid) return null;
    const world = multiply4(parentMatrix, nodeMatrix(node));
    const nodeResult = { index, name: node.name || `Node ${index + 1}`, meshIndex: Number.isInteger(node.mesh) ? node.mesh : null, children: [] };
    if (node.mesh !== undefined && !Number.isSafeInteger(node.mesh)) diagnostic(diagnostics, 'error', 'NODE_MESH_INVALID', `Node ${index} has an invalid mesh index.`);
    if (Number.isInteger(node.mesh)) {
      const items = geometry[node.mesh];
      if (!items) diagnostic(diagnostics, 'error', 'NODE_MESH_MISSING', `Node ${index} references missing mesh ${node.mesh}.`);
      for (const item of items || []) {
        if (sceneComponents + item.positions.length > MAX_SCENE_COMPONENTS) {
          if (!sceneLimitReported) diagnostic(diagnostics, 'warning', 'SCENE_GEOMETRY_LIMIT', `Visible scene geometry exceeds the ${MAX_SCENE_COMPONENTS.toLocaleString()} component preview limit; remaining mesh instances are omitted.`);
          sceneLimitReported = true;
          break;
        }
        sceneComponents += item.positions.length;
        instances.push({ ...item, nodeIndex: index, nodeName: nodeResult.name, positions: transformPositions(item.positions, world) });
      }
    }
    const nextPath = new Set(path); nextPath.add(index);
    let children = node.children ?? [];
    if (!Array.isArray(children) || children.some(child => !Number.isSafeInteger(child) || child < 0)) {
      diagnostic(diagnostics, 'error', 'NODE_CHILDREN_INVALID', `Node ${index} has invalid child node references.`);
      children = [];
    }
    nodeResult.children = children.map(child => visit(child, world, nextPath)).filter(Boolean);
    return nodeResult;
  }
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const tree = roots.map(index => visit(index, identity, new Set())).filter(Boolean);
  return { tree, instances };
}

export function parseGlb(input) {
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (bytes.byteLength < 20) throw new Error('GLB header is incomplete. Choose a binary glTF 2.0 (.glb) file.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== MAGIC) throw new Error('GLB magic is invalid. Choose a binary glTF 2.0 (.glb) file.');
  const version = view.getUint32(4, true);
  if (version !== 2) throw new Error(`Only GLB version 2 is supported (found ${version}).`);
  const declaredLength = view.getUint32(8, true);
  if (declaredLength !== bytes.byteLength) throw new Error(`GLB length mismatch: header says ${declaredLength} bytes, file has ${bytes.byteLength}.`);

  let offset = 12;
  let jsonBytes = null;
  let binary = new Uint8Array();
  let binSeen = false;
  let chunkIndex = 0;
  while (offset < declaredLength) {
    if (offset + 8 > declaredLength) throw new Error('GLB chunk header is truncated.');
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length;
    if (length % 4 !== 0) throw new Error('GLB chunk lengths must be a multiple of four bytes.');
    if (end > declaredLength) throw new Error('GLB chunk exceeds the declared file length.');
    if (chunkIndex === 0 && type !== JSON_CHUNK) throw new Error('The GLB JSON chunk must be first.');
    if (type === JSON_CHUNK) {
      if (jsonBytes !== null) throw new Error('GLB contains a duplicate JSON chunk.');
      jsonBytes = bytes.subarray(start, end);
    } else if (type === BIN_CHUNK) {
      if (binSeen) throw new Error('GLB contains a duplicate BIN chunk.');
      binSeen = true;
      binary = bytes.subarray(start, end);
    }
    offset = end;
    chunkIndex++;
  }
  if (!jsonBytes) throw new Error('GLB has no JSON chunk.');
  let document;
  try {
    document = JSON.parse(new TextDecoder().decode(jsonBytes).replace(/[\u0000\u0020]+$/g, ''));
  } catch {
    throw new Error('GLB JSON chunk is not valid JSON.');
  }

  if (!document || typeof document !== 'object' || Array.isArray(document)) throw new Error('GLB JSON root must be an object.');
  const arrayFields = ['buffers', 'bufferViews', 'accessors', 'meshes', 'materials', 'nodes', 'scenes', 'images', 'textures', 'extensionsRequired'];
  for (const field of arrayFields) {
    if (document[field] !== undefined && !Array.isArray(document[field])) throw new Error(`GLB JSON field ${field} must be an array.`);
    if (Array.isArray(document[field]) && field !== 'extensionsRequired' && document[field].some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
      throw new Error(`GLB JSON field ${field} must contain objects.`);
    }
  }
  if (Array.isArray(document.extensionsRequired) && document.extensionsRequired.some(item => typeof item !== 'string')) throw new Error('GLB JSON field extensionsRequired must contain strings.');

  const diagnostics = [];
  let totalAccessorComponents = 0;
  if (document.asset?.version !== '2.0') diagnostic(diagnostics, 'error', 'GLTF_VERSION', 'The document does not declare glTF 2.0.');
  if (!Array.isArray(document.meshes) || document.meshes.length === 0) diagnostic(diagnostics, 'warning', 'NO_MESHES', 'No mesh primitives were found.');
  if ((document.buffers || []).some(buffer => buffer.uri)) diagnostic(diagnostics, 'warning', 'EXTERNAL_BUFFER', 'External buffers are not loaded by the single-file GLB viewer.');
  if ((document.images || []).some(image => image.uri)) diagnostic(diagnostics, 'warning', 'EXTERNAL_IMAGE', 'External image references are displayed as metadata only and are never fetched.');
  if ((document.extensionsRequired || []).length) diagnostic(diagnostics, 'warning', 'REQUIRED_EXTENSIONS', `Required glTF extensions are not interpreted by this preview: ${document.extensionsRequired.join(', ')}.`);
  for (const [index, buffer] of (document.buffers || []).entries()) {
    if (!Number.isSafeInteger(buffer.byteLength) || buffer.byteLength < 0) {
      diagnostic(diagnostics, 'error', 'BUFFER_INVALID', `Buffer ${index} has an invalid byteLength.`);
      continue;
    }
    if (index === 0 && buffer.byteLength > binary.byteLength) {
      diagnostic(diagnostics, 'error', 'BUFFER_OUT_OF_BOUNDS', `Buffer 0 declares ${buffer.byteLength} bytes but the BIN chunk contains ${binary.byteLength}.`);
    }
  }
  const bufferViews = document.bufferViews || [];
  for (const [index, item] of bufferViews.entries()) {
    const start = item.byteOffset === undefined ? 0 : item.byteOffset;
    if (!Number.isSafeInteger(item.buffer) || item.buffer < 0 || !Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(item.byteLength) || item.byteLength < 0 || !Number.isSafeInteger(start + item.byteLength) || (item.byteStride !== undefined && (!Number.isSafeInteger(item.byteStride) || item.byteStride < 4 || item.byteStride > 252 || item.byteStride % 4 !== 0))) {
      diagnostic(diagnostics, 'error', 'BUFFER_VIEW_INVALID', `Buffer view ${index} has invalid buffer, byteOffset, or byteLength values.`);
      continue;
    }
    if (item.buffer !== 0 || start + item.byteLength > binary.byteLength) {
      diagnostic(diagnostics, 'error', 'BUFFER_VIEW_OUT_OF_BOUNDS', `Buffer view ${index} is outside the embedded BIN chunk.`);
    }
  }

  function readAccessor(index) {
    const accessor = document.accessors?.[index];
    if (!accessor) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_MISSING', `Accessor ${index} does not exist.`);
      return [];
    }
    const component = COMPONENTS[accessor.componentType];
    const width = TYPE_WIDTH[accessor.type];
    if (!component || !width || !Number.isSafeInteger(accessor.count) || accessor.count < 0) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_UNSUPPORTED', `Accessor ${index} uses an unsupported component type, shape, or count.`);
      return [];
    }
    if (accessor.count * width > MAX_ACCESSOR_COMPONENTS) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_LIMIT', `Accessor ${index} exceeds the preview budget of ${MAX_ACCESSOR_COMPONENTS.toLocaleString()} scalar values.`);
      return [];
    }
    if (totalAccessorComponents + accessor.count * width > MAX_TOTAL_ACCESSOR_COMPONENTS) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_TOTAL_LIMIT', `Decoded accessors exceed the total preview budget of ${MAX_TOTAL_ACCESSOR_COMPONENTS.toLocaleString()} scalar values.`);
      return [];
    }
    totalAccessorComponents += accessor.count * width;
    if (accessor.sparse) diagnostic(diagnostics, 'warning', 'SPARSE_ACCESSOR', `Accessor ${index} is sparse; sparse overrides are not applied in this preview.`);
    const viewIndex = accessor.bufferView;
    if (viewIndex === undefined) return new Array(accessor.count * width).fill(0);
    const bufferView = bufferViews[viewIndex];
    if (!bufferView || bufferView.buffer !== 0) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_OUT_OF_BOUNDS', `Accessor ${index} references an invalid buffer view.`);
      return [];
    }
    if ((bufferView.byteOffset || 0) + bufferView.byteLength > binary.byteLength) {
      diagnostic(diagnostics, 'error', 'BUFFER_VIEW_OUT_OF_BOUNDS', `Accessor ${index} references a buffer view beyond the embedded BIN chunk.`);
      return [];
    }
    const elementBytes = component[0] * width;
    const explicitStride = bufferView.byteStride !== undefined;
    const stride = explicitStride ? bufferView.byteStride : elementBytes;
    const relative = accessor.byteOffset === undefined ? 0 : accessor.byteOffset;
    if (!Number.isSafeInteger(relative) || relative < 0 || !Number.isSafeInteger(stride) || stride < elementBytes || stride > 252 || (explicitStride && stride % 4 !== 0)) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_LAYOUT_INVALID', `Accessor ${index} has invalid byteOffset or byteStride values.`);
      return [];
    }
    const requiredEnd = relative + (accessor.count ? (accessor.count - 1) * stride + elementBytes : 0);
    if (requiredEnd > bufferView.byteLength) {
      diagnostic(diagnostics, 'error', 'ACCESSOR_OUT_OF_BOUNDS', `Accessor ${index} exceeds buffer view ${viewIndex}.`);
      return [];
    }
    const absolute = (bufferView.byteOffset || 0) + relative;
    const data = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
    const values = [];
    for (let row = 0; row < accessor.count; row++) {
      for (let col = 0; col < width; col++) {
        const at = absolute + row * stride + col * component[0];
        let value = data[component[1]](at, true);
        if (accessor.normalized && accessor.componentType !== 5126) {
          const signed = accessor.componentType === 5120 || accessor.componentType === 5122;
          const max = accessor.componentType === 5120 ? 127 : accessor.componentType === 5121 ? 255 : accessor.componentType === 5122 ? 32767 : accessor.componentType === 5123 ? 65535 : 4294967295;
          value = signed ? Math.max(value / max, -1) : value / max;
        }
        values.push(value);
      }
    }
    return values;
  }

  const primitives = [];
  const geometry = [];
  let vertexCount = 0;
  let triangleCount = 0;
  const meshRows = [];
  for (const [meshIndex, mesh] of (document.meshes || []).entries()) {
    geometry[meshIndex] = [];
    let meshVertices = 0;
    let meshTriangles = 0;
    if (!Array.isArray(mesh.primitives)) {
      diagnostic(diagnostics, 'error', 'MESH_PRIMITIVES_INVALID', `Mesh ${meshIndex} primitives must be an array.`);
      meshRows.push({ index: meshIndex, name: mesh.name || `Mesh ${meshIndex + 1}`, vertexCount: 0, triangleCount: 0, primitiveCount: 0 });
      continue;
    }
    for (const [primitiveIndex, primitive] of mesh.primitives.entries()) {
      if (!primitive || typeof primitive !== 'object' || Array.isArray(primitive)) {
        diagnostic(diagnostics, 'error', 'PRIMITIVE_INVALID', `Mesh ${meshIndex}, primitive ${primitiveIndex} must be an object.`);
        continue;
      }
      const positionIndex = primitive.attributes?.POSITION;
      if (!Number.isInteger(positionIndex)) {
        diagnostic(diagnostics, 'error', 'POSITION_MISSING', `Mesh ${meshIndex}, primitive ${primitiveIndex} has no POSITION accessor.`);
        continue;
      }
      const positionAccessor = document.accessors?.[positionIndex];
      if (positionAccessor?.type !== 'VEC3') diagnostic(diagnostics, 'error', 'POSITION_SHAPE', `Mesh ${meshIndex}, primitive ${primitiveIndex} POSITION must use VEC3.`);
      const positions = readAccessor(positionIndex);
      if (positions.some(value => !Number.isFinite(value))) diagnostic(diagnostics, 'error', 'NON_FINITE_POSITION', `Mesh ${meshIndex}, primitive ${primitiveIndex} contains a non-finite vertex.`);
      const indices = Number.isInteger(primitive.indices) ? readAccessor(primitive.indices).map(Number) : Array.from({ length: positions.length / 3 }, (_, i) => i);
      const mode = primitive.mode ?? 4;
      if (mode !== 4) diagnostic(diagnostics, 'warning', 'PRIMITIVE_MODE', `Mesh ${meshIndex}, primitive ${primitiveIndex} uses primitive mode ${mode}; only TRIANGLES are drawn in this preview.`);
      const validIndices = indices.every(value => Number.isInteger(value) && value >= 0 && value < positions.length / 3);
      if (!validIndices) diagnostic(diagnostics, 'error', 'INDEX_OUT_OF_RANGE', `Mesh ${meshIndex}, primitive ${primitiveIndex} has an index outside its POSITION accessor.`);
      if (mode === 4 && indices.length % 3 !== 0) diagnostic(diagnostics, 'error', 'TRIANGLE_INDEX_COUNT', `Mesh ${meshIndex}, primitive ${primitiveIndex} has a triangle index count not divisible by three.`);
      const triangles = mode === 4 ? Math.floor(indices.length / 3) : 0;
      const material = document.materials?.[primitive.material] || null;
      const color = material?.pbrMetallicRoughness?.baseColorFactor || [0.54, 0.69, 0.55, 1];
      const bounds = boundsOf(positions);
      const item = { meshIndex, primitiveIndex, name: mesh.name || `Mesh ${meshIndex + 1}`, positions, indices, color, bounds, mode };
      primitives.push(item);
      geometry[meshIndex].push(item);
      meshVertices += positions.length / 3;
      meshTriangles += triangles;
    }
    vertexCount += meshVertices;
    triangleCount += meshTriangles;
    meshRows.push({ index: meshIndex, name: mesh.name || `Mesh ${meshIndex + 1}`, vertexCount: meshVertices, triangleCount: meshTriangles, primitiveCount: mesh.primitives?.length || 0 });
  }
  const allPositions = primitives.flatMap(item => item.positions);
  const bounds = boundsOf(allPositions);
  const scene = applyScene(document, geometry, diagnostics);
  const visiblePrimitives = scene.tree.length ? scene.instances : primitives;
  const sceneBounds = boundsOf(visiblePrimitives.flatMap(item => item.positions));
  const indexCount = primitives.reduce((sum, item) => sum + item.indices.length, 0);
  const sceneIndexCount = visiblePrimitives.reduce((sum, item) => sum + item.indices.length, 0);
  const sceneVertexCount = visiblePrimitives.reduce((sum, item) => sum + item.positions.length / 3, 0);
  const sceneTriangleCount = visiblePrimitives.reduce((sum, item) => sum + (item.mode === 4 ? item.indices.length / 3 | 0 : 0), 0);
  const stats = { meshCount: document.meshes?.length || 0, primitiveCount: primitives.length, vertexCount, triangleCount, indexCount, scenePrimitiveCount: visiblePrimitives.length, sceneVertexCount, sceneTriangleCount, sceneIndexCount, materialCount: document.materials?.length || 0, bounds, sceneBounds };
  const materials = (document.materials || []).map((material, index) => {
    const pbr = material.pbrMetallicRoughness || {};
    const color = Array.isArray(pbr.baseColorFactor) && pbr.baseColorFactor.length === 4 && pbr.baseColorFactor.every(Number.isFinite) ? pbr.baseColorFactor : [1, 1, 1, 1];
    const metallic = Number.isFinite(pbr.metallicFactor) ? pbr.metallicFactor : 1;
    const roughness = Number.isFinite(pbr.roughnessFactor) ? pbr.roughnessFactor : 1;
    return { index, name: material.name || `Material ${index + 1}`, baseColor: color, metallic, roughness };
  });
  const textures = (document.textures || []).map((texture, index) => ({ index, name: texture.name || `Texture ${index + 1}`, image: Number.isInteger(texture.source) ? document.images?.[texture.source]?.name || `Image ${texture.source + 1}` : null, uri: Number.isInteger(texture.source) ? document.images?.[texture.source]?.uri || null : null }));
  return { document, diagnostics, stats, primitives: visiblePrimitives, meshRows, materials, textures, sceneGraph: scene.tree };
}
