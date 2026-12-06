# Architecture

MeshForge is a static browser application. `index.html` contains the UI, `app.js` owns local file selection, state, WebGL drawing and exports, and `src/glb.js` parses the bounded GLB preview subset. `src/report.js` serializes calculated data. There is no application backend or runtime dependency.

The viewer renders triangle-list primitives with a small WebGL shader. The parser reads the embedded BIN chunk, decodes accessors with byte offsets/strides, walks the active scene graph, composes node TRS or matrix transforms, and calculates scene-space bounds and counts. External buffers/images are metadata only and are never fetched. Parsing and rendering run on the main thread.

`npm run build` copies application files, linked documentation, actual captures, and synthetic fixtures to `dist/`. All runtime paths are relative, so the bundle works at the project Pages subpath. `npm test` runs unit tests; `npm run test:browser` uses Playwright with Chromium for reproducible browser flow, download, responsive and privacy checks.

## Resource boundaries

- 50 MiB maximum per imported file.
- 3,000,000 maximum decoded accessor scalar values per accessor.
- 6,000,000 maximum decoded accessor scalar values per file.
- 6,000,000 maximum transformed scene position components retained in the preview.
- 100,000 triangles per displayed viewport; scene statistics count retained instances, and instances omitted by the 6,000,000-component cap are diagnosed.
- 512 levels maximum scene graph preview depth.
- No code, macro, URI, buffer, image, shader or extension payload from an imported file is executed.
- Malformed outer structure is rejected; unsupported or invalid scene/accessor values are diagnosed or omitted. This is a partial inspector, not a full conformance validator.
