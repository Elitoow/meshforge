# GLB compatibility and limits

MeshForge accepts binary glTF 2.0 (`.glb`) with embedded buffer data. It reads supported position/index accessors for triangle meshes, material metadata, images/textures metadata and the active scene graph. Selected node matrix/TRS transforms are applied to displayed geometry and scene-space bounds.

The parser checks the GLB header, declared total length, JSON-first/unique chunks, chunk alignment and ranges, JSON root/collection shapes, buffers, buffer views, accessors and selected mesh indices. It is a purpose-built preview parser, not the Khronos glTF Validator or a complete glTF conformance implementation.

Not supported in the preview: standalone `.gltf` files and external buffers; fetching external images; texture decoding/rendering; sparse accessor overrides; animations; skins; morph targets; instancing; extension semantics; point/line primitive rendering. Node matrix/TRS values are used for the active scene; malformed or unsupported metadata produces limited diagnostics. Geometry and metadata statistics should be interpreted within this supported subset.

Resource guardrails: 50 MiB file size; 3,000,000 decoded scalar components per accessor; 6,000,000 aggregate decoded and scene-preview components; 100,000 drawn triangles per model. Models exceeding a drawing cap can show a representative partial preview while metrics remain constrained by parser limits. These limits are not memory guarantees across devices.
