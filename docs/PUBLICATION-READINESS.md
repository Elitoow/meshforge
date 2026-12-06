# Experimental release readiness

MeshForge `v0.1.0-experimental` is prepared as a private local release candidate. The public repository and the planned GitHub Pages site have not been created or deployed.

The candidate provides local GLB file processing, bounded geometry inspection, WebGL preview, side-by-side model comparison, and JSON/CSV report downloads. No imported model is uploaded by the application. The live playground is planned at <https://elitoow.github.io/meshforge/>; it is not live yet.

The local validation rerun recorded 14 passing unit tests, one passing Chromium end-to-end test, a successful static build, and successful static artifact validation covering 11 allowlisted files and four synthetic GLB fixtures. Chromium exercised desktop navigation, the `/meshforge/` subpath, touch drag, valid and invalid file selection, comparison, downloads, mobile width, console errors and unexpected external requests. Detailed local evidence and limitations remain in the separately retained gate report under `reports/` and are omitted from the public repository package.

The parser supports a bounded preview subset of binary glTF 2.0. It is not a Khronos conformance validator; automatic LOD generation and mesh simplification are not implemented. See [`GLB-COMPATIBILITY.md`](GLB-COMPATIBILITY.md).

Original MeshForge work is licensed under MIT by owner authorization. Third-party development dependencies and workflow actions retain their upstream licenses; see [`../THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).
