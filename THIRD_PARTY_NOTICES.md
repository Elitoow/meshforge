# Third-party notices

MeshForge original application code, in-file WebGL shaders, fixture generator, synthetic GLB fixtures, tests and documentation are licensed under MIT by owner authorization. This notice does not relicense third-party materials.

## Development dependency

| Component | Version | License | Use | Included in browser runtime? |
|---|---:|---|---|---|
| Playwright | 1.65.2 | Apache-2.0 | Chromium automation tests only | No |
| playwright-core | 1.65.2 | Apache-2.0 | Playwright implementation dependency | No |

Versions are locked in `package-lock.json`. Chromium test binaries are installed for test execution and are not included in the public repository or static app bundle.

## GitHub Actions used by CI and optional Pages workflow

The referenced upstream Actions are MIT-licensed. Workflow references are immutable commit SHAs, each corresponding to the noted upstream tag:

| Action | Tag | Commit SHA | License |
|---|---|---|---|
| [`actions/checkout`](https://github.com/actions/checkout/blob/main/LICENSE) | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` | MIT |
| [`actions/setup-node`](https://github.com/actions/setup-node/blob/main/LICENSE) | v7.1.0 | `949feb2413d6458794dcd2491c4babbbce0c15c1` | MIT |
| [`actions/upload-artifact`](https://github.com/actions/upload-artifact/blob/main/LICENSE) | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` | MIT |
| [`actions/upload-pages-artifact`](https://github.com/actions/upload-pages-artifact/blob/main/LICENSE) | v5.0.0 | `fc324d3547104276b827a68afc52ff2a11cc49c9` | MIT |
| [`actions/deploy-pages`](https://github.com/actions/deploy-pages/blob/main/LICENSE) | v4.0.5 | `d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e` | MIT |

These actions execute only in GitHub-hosted CI. They are not application dependencies and do not receive imported model files from the browser application. Their source and license texts are available in the corresponding repositories under the `actions` GitHub organization.

## Runtime assets

No third-party runtime packages, CDN assets, fonts, images, icons, textures, or datasets are bundled. The application uses standard browser APIs. The app does not fetch external buffers or image URIs from imported GLB metadata.
