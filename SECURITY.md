# Security and data handling

MeshForge runs the GLB parser in the browser and does not upload imported files. It has no analytics, remote runtime dependency, or automatic fetching of model-referenced URIs. Demo fixtures are local. The browser test checks external requests and HTTP failures while using the built app.

## Input limits and parser checks

- File picker/drag and drop reject files above 50 MiB before reading them into memory.
- GLB v2 header and declared file size are checked; chunk headers, ordering, uniqueness, four-byte chunk alignment and boundaries are checked.
- JSON must have an object root and expected top-level collection types.
- Buffer and buffer-view numeric ranges and accessor bounds are checked.
- Per-accessor decoding is capped at 3,000,000 scalar components; aggregate accessor decoding and transformed scene preview are capped at 6,000,000 components.
- External buffer/image references are diagnostics only. The app does not fetch them.
- User-controlled names and metadata are rendered as text/escaped markup; CSV formula prefixes in filenames are neutralized separately from CSV quote escaping.

These limits reduce accidental or malformed-input resource use; they are not a proof against every denial-of-service, parser ambiguity, browser bug or specification edge case. No hostile corpus fuzzing or exhaustive memory profiling is claimed. Do not rely on this tool as a security boundary for untrusted files.
