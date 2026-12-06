# GLB compatibility matrix

Reference: [Khronos glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html). MeshForge implements only the explicitly listed preview behaviors below.

| Feature | Support | Behavior |
|---|---|---|
| GLB 2.0 header and chunks | Partial validation | Checks magic, version, declared size, chunk boundaries and JSON presence. Not a complete conformance check. |
| Embedded BIN buffer | Supported for preview | Reads buffer 0 only; declared length and buffer-view bounds are checked. |
| External buffers / `.gltf` | Unsupported | Not fetched. External buffer declarations produce a diagnostic. |
| Accessor offsets and byte stride | Supported for preview | Reads common scalar component types and VEC/MAT widths; caps scalar allocation at 3 million. |
| Sparse accessors | Unsupported | Sparse override is not applied; a warning is produced. |
| Scene nodes and transforms | Supported for preview | Active scene roots, child hierarchy, matrix or TRS transforms, and world-space bounds. Hierarchy depth capped at 512. |
| Multiple mesh instances | Supported for preview | Mesh geometry is instantiated for visible nodes and counted in scene statistics. |
| Triangle-list indices | Supported for preview | Checks range and triangle index divisibility. |
| Other primitive modes | Not rendered | Kept in inspection counts as applicable and reported; the viewport skips them. |
| Materials | Partial inspection | Name, base color, metallic and roughness; no physically based renderer. |
| Textures and images | Metadata only | Names and source URI may be shown; external images are never requested and pixels are not decoded. |
| Required extensions | Unsupported unless core preview still applies | Emits a warning listing required extensions; no extension implementation is claimed. |
| Animations, skinning, morph targets | Unsupported | Not evaluated or rendered. |
| Khronos validator equivalence | Not supported | This is an experimental preview parser, not the official validator or a full conformance validator. |
