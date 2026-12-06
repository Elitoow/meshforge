# MeshForge — implementation plan

**Goal:** Provide an experimental, offline-capable browser tool for inspecting and comparing locally selected GLB assets.

**Architecture:** A static page reads local GLB bytes in a standalone parser, calculates bounded geometry and scene metrics, and renders supported triangle primitives with WebGL. Node's built-in test runner covers parser/report code; Playwright drives Chromium for real imports, downloads, subpath navigation, mobile layout, screenshot evidence, and network/error monitoring.

**Constraints:** No private or proprietary assets, no model uploads, no external fetches, no runtime dependencies, a 50 MiB file limit, and a clear distinction between preview checks and complete glTF conformance validation.

**Review focus:** malformed GLB lengths/chunks; accessors, buffer views and strides; node transforms and hierarchy; unsupported primitive modes and extensions; hostile metadata; formula-safe CSV; memory and depth limits; desktop/mobile rendering; subpath paths.

**Implementation sequence:** extend unit tests first; implement safe parser/report behavior; generate synthetic fixtures; implement the inspector, hierarchy, bounds, comparison and exports; then build and validate under Chromium with exportable captures.
