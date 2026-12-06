# Security policy

MeshForge processes imported GLB data locally in the browser. It does not upload files, fetch URIs found in a model, execute imported scripts, or collect telemetry.

## Current safeguards

- 50 MiB per-file cap, 3,000,000 scalar values per accessor and 6,000,000 decoded values per file.
- 6,000,000 retained transformed scene components and 100,000 rendered triangles per viewport; the draw cap does not reduce calculated statistics.
- Buffer, buffer-view, accessor and triangle-index bounds checks.
- Scene nesting depth limit of 512.
- Imported names and diagnostic text are escaped before insertion into the UI.
- CSV cells beginning with formula characters, including after leading whitespace/control characters, are prefixed to prevent spreadsheet formula execution.
- Runtime asset references are relative; local launcher binds to `127.0.0.1`.
- SQL, server filesystem routing, remote accounts and telemetry are not used.

The parser is experimental and is not a security boundary or full glTF validator. Do not open untrusted files if the browser or operating system is compromised. Report a reproducible security issue to the repository owner after the project repository is approved; no public issue tracker exists yet.
