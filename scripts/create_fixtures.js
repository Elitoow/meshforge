import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

const output = join(import.meta.dirname, '..', 'fixtures');
await mkdir(output, { recursive: true });
for (const obsolete of ['fixture-cube-lod0.glb', 'fixture-cube-lod1.glb']) await rm(join(output, obsolete), { force: true });
const cubePositions = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
const cubeIndices = [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
const octaPositions = [0,1.25,0, 0,-1.25,0, 1,0,0, 0,0,1, -1,0,0, 0,0,-1];
const octaIndices = [0,2,3,0,3,4,0,4,5,0,5,2,1,3,2,1,4,3,1,5,4,1,2,5];
const pyramidPositions = [-1,-.8,-1, 1,-.8,-1, 1,-.8,1, -1,-.8,1, 0,1.4,0];
const pyramidIndices = [0,2,1,0,3,2,0,1,4,1,2,4,2,3,4,3,0,4];

async function save(name, positions, indices, meshName, color) {
  const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
  const indexBytes = new Uint8Array(new Uint16Array(indices).buffer);
  const bin = new Uint8Array(positionBytes.length + indexBytes.length);
  bin.set(positionBytes); bin.set(indexBytes, positionBytes.length);
  const json = { asset:{version:'2.0',generator:'MeshForge synthetic fixture generator'}, scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0}], meshes:[{name:meshName,primitives:[{attributes:{POSITION:0},indices:1,material:0}]}], materials:[{name:'Coated alloy · synthetic',pbrMetallicRoughness:{baseColorFactor:color,metallicFactor:.38,roughnessFactor:.62}}], buffers:[{byteLength:bin.length}], bufferViews:[{buffer:0,byteOffset:0,byteLength:positionBytes.length,target:34962},{buffer:0,byteOffset:positionBytes.length,byteLength:indexBytes.length,target:34963}], accessors:[{bufferView:0,componentType:5126,count:positions.length/3,type:'VEC3'},{bufferView:1,componentType:5123,count:indices.length,type:'SCALAR'}] };
  const text=new TextEncoder().encode(JSON.stringify(json)); const padded=new Uint8Array((text.length+3)&~3).fill(0x20);padded.set(text);
  const total=12+8+padded.length+8+bin.length; const glb=new ArrayBuffer(total); const view=new DataView(glb);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,padded.length,true);view.setUint32(16,0x4e4f534a,true);new Uint8Array(glb,20,padded.length).set(padded);
  const header=20+padded.length;view.setUint32(header,bin.length,true);view.setUint32(header+4,0x004e4942,true);new Uint8Array(glb,header+8).set(bin);await writeFile(join(output,name),new Uint8Array(glb));
}
await save('fixture-cube-detailed.glb',cubePositions,cubeIndices,'Survey Marker · Detailed',[.42,.69,.5,1]);
await save('fixture-cube-lightweight.glb',octaPositions,octaIndices,'Survey Marker · Lightweight',[.42,.69,.5,1]);
await save('fixture-pyramid.glb',pyramidPositions,pyramidIndices,'Signal Beacon',[.72,.55,.31,1]);
await (async function saveAssembly() {
  const geometries = [{ positions: pyramidPositions, indices: pyramidIndices }, { positions: octaPositions, indices: octaIndices }];
  const chunks = geometries.map(item => ({ positions: new Uint8Array(new Float32Array(item.positions).buffer), indices: new Uint8Array(new Uint16Array(item.indices).buffer) }));
  let offset = 0; const bufferViews = []; const accessors = []; const binaryParts = [];
  for (const chunk of chunks) {
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: chunk.positions.length, target: 34962 }); accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: chunk.positions.length / 12, type: 'VEC3' }); offset += chunk.positions.length;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: chunk.indices.length, target: 34963 }); accessors.push({ bufferView: bufferViews.length - 1, componentType: 5123, count: chunk.indices.length / 2, type: 'SCALAR' }); offset += chunk.indices.length;
    binaryParts.push(chunk.positions, chunk.indices);
  }
  const binary = new Uint8Array(offset); let cursor = 0; for (const part of binaryParts) { binary.set(part, cursor); cursor += part.length; }
  const document = { asset: { version: '2.0', generator: 'MeshForge synthetic fixture generator' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'Synthetic assembly', children: [1, 2] }, { name: 'Signal Beacon', mesh: 0, translation: [-1.4, 0, 0] }, { name: 'Survey Marker', mesh: 1, translation: [1.4, 0, 0] }], meshes: [{ name: 'Beacon mesh', primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }, { name: 'Marker mesh', primitives: [{ attributes: { POSITION: 2 }, indices: 3, material: 1 }] }], materials: [{ name: 'Copper ceramic', pbrMetallicRoughness: { baseColorFactor: [.72, .55, .31, 1], metallicFactor: .2, roughnessFactor: .62 } }, { name: 'Survey green', pbrMetallicRoughness: { baseColorFactor: [.42, .69, .5, 1], metallicFactor: .38, roughnessFactor: .62 } }], buffers: [{ byteLength: binary.length }], bufferViews, accessors };
  const json = new TextEncoder().encode(JSON.stringify(document)); const padded = new Uint8Array((json.length + 3) & ~3).fill(0x20); padded.set(json);
  const total = 12 + 8 + padded.length + 8 + binary.length; const glb = new ArrayBuffer(total); const view = new DataView(glb);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, total, true); view.setUint32(12, padded.length, true); view.setUint32(16, 0x4e4f534a, true); new Uint8Array(glb, 20, padded.length).set(padded);
  const header = 20 + padded.length; view.setUint32(header, binary.length, true); view.setUint32(header + 4, 0x004e4942, true); new Uint8Array(glb, header + 8).set(binary); await writeFile(join(output, 'fixture-assembly.glb'), new Uint8Array(glb));
})();
console.log('Created four original synthetic GLB fixtures in fixtures/.');
