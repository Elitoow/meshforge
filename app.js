import { parseGlb } from './src/glb.js';
import { createReport, toCsv } from './src/report.js';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_DRAW_TRIANGLES = 100_000;
const state = { models: [], activeId: null, wireframe: false, sideBySide: false, yaw: -0.65, pitch: 0.42, zoom: 1, panX: 0, panY: 0, dragging: null };
const $ = id => document.getElementById(id);
const canvas = $('viewer');
const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
const vertexSource = `attribute vec3 a_position; uniform vec3 u_color; varying vec3 v_color; void main(){gl_Position=vec4(a_position,1.0);v_color=u_color;}`;
const fragmentSource = `precision mediump float; varying vec3 v_color; void main(){gl_FragColor=vec4(v_color,1.0);}`;
let program = null;
let positionBuffer = null;

function shader(type, source) {
  const item = gl.createShader(type); gl.shaderSource(item, source); gl.compileShader(item);
  if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(item) || 'WebGL shader compile failed.');
  return item;
}
function initGL() {
  if (!gl) throw new Error('WebGL is unavailable in this browser.');
  program = gl.createProgram(); gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource)); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Could not initialize the WebGL viewer.');
  positionBuffer = gl.createBuffer(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
}
function current() { return state.models.find(model => model.id === state.activeId) || null; }
function comparedModels() {
  const selected = current();
  if (!selected) return [];
  const other = state.models.find(model => model.id !== selected.id);
  return other ? [selected, other] : [selected];
}
function resize() {
  const rect = canvas.getBoundingClientRect(); const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.floor(rect.width * ratio)); const height = Math.max(1, Math.floor(rect.height * ratio));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  if (gl) gl.viewport(0, 0, width, height);
}
function project(point, bounds, aspect) {
  const center = bounds.min.map((v, i) => (v + bounds.max[i]) / 2);
  const extent = Math.max(...bounds.max.map((v, i) => Math.abs(v - bounds.min[i])), 0.001);
  let [x, y, z] = point.map((v, i) => (v - center[i]) * 2 / extent);
  const cy = Math.cos(state.yaw), sy = Math.sin(state.yaw); [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cp = Math.cos(state.pitch), sp = Math.sin(state.pitch); [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const depth = Math.max(1.3, 3.3 / state.zoom - z);
  const focal = 1.35; return [(x * focal / depth + state.panX) / aspect, y * focal / depth + state.panY, Math.min(0.98, Math.max(-0.98, 1.8 / depth - 0.6))];
}
function colorArray(color) { return color.slice(0, 3).map((value, i) => Math.max(0.12, Math.min(1, value * [0.85, 0.95, 0.85][i]))); }
function draw() {
  if (!gl || !program) return; resize(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const model = current(); if (!model) return;
  gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  const position = gl.getAttribLocation(program, 'a_position'); gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 0, 0);
  const color = gl.getUniformLocation(program, 'u_color');
  const models = state.sideBySide && state.models.length > 1 ? comparedModels() : [model];
  models.forEach((entry, pane) => {
   const paneWidth = state.sideBySide && models.length > 1 ? Math.floor(canvas.width / 2) : canvas.width;
   const xOffset = state.sideBySide && models.length > 1 ? pane * paneWidth : 0;
   const width = pane === 1 ? canvas.width - xOffset : paneWidth;
   gl.viewport(xOffset, 0, width, canvas.height);
   const aspect = width / canvas.height;
   let trianglesRemaining = MAX_DRAW_TRIANGLES;
   for (const item of entry.parsed.primitives) {
    if (item.mode !== 4) continue;
    const triangleCoords = [];
    for (let i = 0; i + 2 < item.indices.length && trianglesRemaining > 0; i += 3, trianglesRemaining--) {
      const tri = item.indices.slice(i, i + 3).map(index => item.positions.slice(index * 3, index * 3 + 3));
      if (state.wireframe) { triangleCoords.push(tri[0], tri[1], tri[1], tri[2], tri[2], tri[0]); }
      else triangleCoords.push(...tri);
    }
    const flattened = triangleCoords.flatMap(point => project(point, entry.parsed.stats.sceneBounds, aspect));
    if (!flattened.length) continue;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(flattened), gl.DYNAMIC_DRAW);
    gl.uniform3fv(color, state.wireframe ? [0.69, 0.87, 0.7] : colorArray(item.color));
    gl.drawArrays(state.wireframe ? gl.LINES : gl.TRIANGLES, 0, flattened.length / 3);
   }
   const { min, max } = entry.parsed.stats.sceneBounds;
   const corners = [[min[0],min[1],min[2]],[max[0],min[1],min[2]],[max[0],max[1],min[2]],[min[0],max[1],min[2]],[min[0],min[1],max[2]],[max[0],min[1],max[2]],[max[0],max[1],max[2]],[min[0],max[1],max[2]]];
   const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
   const boxCoords = edges.flatMap(([a,b]) => [project(corners[a], entry.parsed.stats.sceneBounds, aspect), project(corners[b], entry.parsed.stats.sceneBounds, aspect)]).flat();
   gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(boxCoords), gl.DYNAMIC_DRAW);
   gl.uniform3fv(color, [0.74, 0.78, 0.69]); gl.drawArrays(gl.LINES, 0, boxCoords.length / 3);
  });
  gl.viewport(0, 0, canvas.width, canvas.height);
}
function setText(id, value) { $(id).textContent = value; }
function fmt(value) { return Number(value || 0).toLocaleString('en-US'); }
function active(model) { state.activeId = model.id; render(); }
function render() {
  const model = current(); const empty = $('viewerEmpty'); empty.hidden = Boolean(model); $('assetCount').textContent = state.models.length; $('modelCount').textContent = state.models.length;
  $('compareViewToggle').disabled = state.models.length < 2;
  const comparing = state.sideBySide && state.models.length > 1;
  $('compareLabels').hidden = !comparing;
  if (comparing) { const pair = comparedModels(); setText('compareLeft', pair[0].name); setText('compareRight', pair[1].name); }
  setText('activeModelName', model?.name || 'No model selected');
  $('modelList').innerHTML = state.models.length ? state.models.map(item => `<div class="model-row ${item.id === state.activeId ? 'active' : ''}" data-id="${item.id}"><span class="file-icon">GLB</span><span><b>${escapeHtml(item.name)}</b><small>${fmt(item.parsed.stats.triangleCount)} tris · ${fmt(item.parsed.stats.vertexCount)} verts</small></span><button data-remove="${item.id}" title="Remove model" aria-label="Remove ${escapeHtml(item.name)}">×</button></div>`).join('') : '<p class="empty">Import a model or load a demo to begin.</p>';
  $('modelList').querySelectorAll('.model-row').forEach(row => row.addEventListener('click', event => { if (!event.target.closest('[data-remove]')) active(state.models.find(item => item.id === row.dataset.id)); }));
  $('modelList').querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); state.models = state.models.filter(item => item.id !== button.dataset.remove); if (state.activeId === button.dataset.remove) state.activeId = state.models[0]?.id || null; render(); }));
  if (!model) { clearAnalysis(); draw(); return; }
  setText('meshTotal', fmt(model.parsed.stats.meshCount)); setText('vertexTotal', fmt(model.parsed.stats.sceneVertexCount)); setText('indexTotal', fmt(model.parsed.stats.sceneIndexCount)); setText('triangleTotal', fmt(model.parsed.stats.sceneTriangleCount));
  setText('renderStatus', model.parsed.stats.sceneTriangleCount > MAX_DRAW_TRIANGLES ? `Viewport capped at ${fmt(MAX_DRAW_TRIANGLES)} triangles; counts remain complete` : `${fmt(model.parsed.stats.sceneTriangleCount)} triangles analyzed`);
  const sceneBounds = model.parsed.stats.sceneBounds;
  const dims = sceneBounds.max.map((v, i) => v - sceneBounds.min[i]);
  ['dimX','dimY','dimZ'].forEach((id, i) => setText(id, dims[i].toFixed(3)));
  setText('boundsCaption', `MIN ${sceneBounds.min.map(v => v.toFixed(2)).join(' · ')}  /  MAX ${sceneBounds.max.map(v => v.toFixed(2)).join(' · ')}`);
  setText('meshLabel', `${model.parsed.meshRows.length} ITEMS`); setText('materialLabel', `${model.parsed.materials.length} ITEMS`);
  const countNodes = nodes => nodes.reduce((count, node) => count + 1 + countNodes(node.children), 0);
  setText('hierarchyLabel', `${countNodes(model.parsed.sceneGraph)} NODES`);
  const hierarchy = nodes => nodes.map(node => `<div class="tree-node"><span>◇</span> ${escapeHtml(node.name)}${node.meshIndex === null ? '' : ` <small>· mesh ${node.meshIndex + 1}</small>`}${node.children.length ? `<div class="tree-children">${hierarchy(node.children)}</div>` : ''}</div>`).join('');
  $('hierarchyRows').className = model.parsed.sceneGraph.length ? 'tree-list' : 'tree-list empty-list';
  $('hierarchyRows').innerHTML = hierarchy(model.parsed.sceneGraph) || 'No scene nodes';
  $('meshRows').className = 'data-list'; $('meshRows').innerHTML = model.parsed.meshRows.map(row => `<div class="data-row"><span>${escapeHtml(row.name)} <small>· ${row.primitiveCount} primitive${row.primitiveCount === 1 ? '' : 's'}</small></span><code>${fmt(row.triangleCount)} tri</code></div>`).join('') || 'No mesh data';
  $('materialRows').className = 'data-list'; $('materialRows').innerHTML = model.parsed.materials.map(item => `<div class="data-row"><span><i class="swatch" style="background:${rgb(item.baseColor)}"></i>${escapeHtml(item.name)}</span><code>M ${item.metallic.toFixed(2)} · R ${item.roughness.toFixed(2)}</code></div>`).join('') || 'No materials found';
  setText('textureLabel', `${model.parsed.textures.length} ITEMS`);
  $('textureRows').className = model.parsed.textures.length ? 'data-list' : 'data-list empty-list';
  $('textureRows').innerHTML = model.parsed.textures.map(item => `<div class="data-row"><span>${escapeHtml(item.name)}</span><code>${escapeHtml(item.image || item.uri || 'unresolved image')}</code></div>`).join('') || 'No textures found';
  const errors = model.parsed.diagnostics; setText('diagnosticCount', `${errors.length} ISSUE${errors.length === 1 ? '' : 'S'}`);
  $('diagnostics').className = 'diagnostics'; $('diagnostics').innerHTML = errors.length ? errors.map(item => `<div class="issue ${item.severity}"><code>${escapeHtml(item.code)} · ${item.severity.toUpperCase()}</code>${escapeHtml(item.message)}</div>`).join('') : '<div class="issue ok">GLB structure and drawable geometry checks passed.</div>';
  renderLods(); draw();
}
function clearAnalysis() { for (const id of ['meshTotal','vertexTotal','indexTotal','triangleTotal','dimX','dimY','dimZ']) setText(id, '—'); setText('renderStatus','WebGL ready'); setText('boundsCaption','Bounding box appears after import'); $('meshRows').textContent='No mesh data'; $('hierarchyRows').textContent='No scene nodes'; $('textureRows').textContent='No textures found'; $('materialRows').textContent='No materials found'; $('diagnostics').textContent='No validation run'; setText('diagnosticCount','0 ISSUES'); $('lodRows').textContent='Load two or more models to compare geometry.'; }
function renderLods() {
  const rows = state.models;
  if (rows.length < 2) { $('lodRows').className='lod-list empty-list'; $('lodRows').textContent='Load two or more models to compare geometry.'; return; }
  $('lodRows').className='lod-list'; $('lodRows').innerHTML = '<div class="lod-row"><b>MODEL</b><span>TRIS</span><span>VERTS</span></div>' + rows.map(model => `<div class="lod-row"><b title="${escapeHtml(model.name)}">${escapeHtml(model.name)}</b><span>${fmt(model.parsed.stats.sceneTriangleCount)}</span><span>${fmt(model.parsed.stats.sceneVertexCount)}</span></div>`).join('');
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character])); }
function rgb(color) { return `rgb(${(color[0]*255)|0} ${(color[1]*255)|0} ${(color[2]*255)|0})`; }
async function addFile(file, id = crypto.randomUUID()) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} exceeds the 50 MB browser preview limit.`);
  if (!file.name.toLowerCase().endsWith('.glb')) throw new Error(`${file.name} is not a .glb binary glTF file.`);
  const parsed = parseGlb(await file.arrayBuffer());
  const model = { id, name: file.name.replace(/\.glb$/i,''), fileName:file.name, parsed };
  state.models.push(model); active(model); return model;
}
async function loadDemo(name) {
  try { const response=await fetch(`./fixtures/${encodeURIComponent(name)}`); if(!response.ok) throw new Error('The bundled demo file could not be read.'); const blob=await response.blob(); const file=new File([blob],name,{type:'model/gltf-binary'}); if(!state.models.some(model=>model.fileName===name)) await addFile(file); else active(state.models.find(model=>model.fileName===name)); }
  catch(error) { showError(error.message); }
}
function showError(message) { setText('renderStatus', message); $('diagnostics').className='diagnostics'; $('diagnostics').innerHTML=`<div class="issue error">${escapeHtml(message)}</div>`; setText('diagnosticCount','1 ISSUE'); }
function report() { return createReport(state.models); }
function download(name, type, content) { const url=URL.createObjectURL(new Blob([content],{type})); const link=document.createElement('a'); link.href=url; link.download=name; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); }

$('fileInput').addEventListener('change', async event => { for (const file of event.target.files) { try { await addFile(file); } catch(error) { showError(error.message); } } event.target.value=''; });
document.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>loadDemo(button.dataset.demo)));
$('loadDemo').addEventListener('click',()=>loadDemo('fixture-assembly.glb'));
$('wireframeToggle').addEventListener('change',event=>{state.wireframe=event.target.checked;draw();});
$('compareViewToggle').addEventListener('change',event=>{state.sideBySide=event.target.checked;render();});
$('resetView').addEventListener('click',()=>{state.yaw=-0.65;state.pitch=0.42;state.zoom=1;state.panX=0;state.panY=0;draw();});
$('exportMenu').addEventListener('click',()=> $('exportOptions').classList.toggle('open'));
document.querySelectorAll('[data-export]').forEach(button=>button.addEventListener('click',()=>{const data=report();if(button.dataset.export==='json')download('meshforge-report.json','application/json',JSON.stringify(data,null,2));else download('meshforge-report.csv','text/csv',toCsv(data));$('exportOptions').classList.remove('open');}));
$('themeToggle').addEventListener('click',()=>document.body.classList.toggle('light'));
const dropzone=$('dropzone'); dropzone.addEventListener('dragover',event=>{event.preventDefault();dropzone.classList.add('dragover');}); dropzone.addEventListener('dragleave',()=>dropzone.classList.remove('dragover')); dropzone.addEventListener('drop',event=>{event.preventDefault();dropzone.classList.remove('dragover');for(const file of event.dataTransfer.files)addFile(file).catch(error=>showError(error.message));});
canvas.addEventListener('pointerdown',event=>{canvas.setPointerCapture(event.pointerId);state.dragging={x:event.clientX,y:event.clientY,pan:event.shiftKey||event.button===1};});
canvas.addEventListener('pointermove',event=>{if(!state.dragging)return;const dx=event.clientX-state.dragging.x,dy=event.clientY-state.dragging.y;state.dragging.x=event.clientX;state.dragging.y=event.clientY;if(state.dragging.pan){state.panX+=dx/canvas.clientWidth*2;state.panY-=dy/canvas.clientHeight*2;}else{state.yaw+=dx*.008;state.pitch=Math.max(-1.45,Math.min(1.45,state.pitch+dy*.008));}draw();});
canvas.addEventListener('pointerup',()=>state.dragging=null);canvas.addEventListener('pointercancel',()=>state.dragging=null);canvas.addEventListener('contextmenu',event=>event.preventDefault());canvas.addEventListener('wheel',event=>{event.preventDefault();state.zoom=Math.max(.25,Math.min(6,state.zoom*(event.deltaY<0?1.1:.9)));draw();},{passive:false});
window.addEventListener('resize',draw);
try { initGL(); setText('renderStatus','WebGL ready'); } catch(error) { showError(error.message); }
render();

