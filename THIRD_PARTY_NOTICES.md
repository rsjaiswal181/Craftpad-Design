<!-- SPDX-License-Identifier: MIT -->

# Third-Party Notices & Attributions

`craftPadDesign` source code is licensed under the **MIT License** (see [LICENSE](LICENSE)). This project incorporates open-source packages and runtime components whose original copyright notices and license terms remain in effect.

## Direct Runtime & Studio Dependencies

| Package | Role | License |
| :--- | :--- | :--- |
| `react`, `react-dom` | UI rendering framework | MIT |
| `express` | HTTP REST & static asset server | MIT |
| `cors` | Cross-origin resource sharing middleware | MIT |
| `ws` | WebSocket real-time collaboration hub | MIT |
| `lucide-react` | Vector UI icons (`Copyright (c) Lucide Contributors`) | ISC |

## Desktop Shell & Build Tooling

| Package | Role | License |
| :--- | :--- | :--- |
| `electron` | Cross-platform desktop shell (bundles Chromium, Node.js, V8) | MIT (+ Chromium / V8 notices) |
| `@electron/fuses` | Electron binary security fuse configuration | MIT |
| `@electron/packager` | macOS & Windows application packager | BSD-2-Clause |
| `@electron/osx-sign` | macOS code signing utility | BSD-2-Clause |
| `@electron/windows-sign` | Windows code signing utility | BSD-2-Clause |
| `typescript` | Static type checking and compilation | Apache-2.0 |
| `vite`, `@vitejs/plugin-react` | Frontend bundler and dev server | MIT |
| `vitest` | Unit and integration test runner | MIT |
| `tsx` | TypeScript dev runner for server | MIT |

## Transitive License Inventory (`package-lock.json`)

An automated audit of all resolved dependencies in `package-lock.json` identifies the following SPDX license families:

- **MIT** (263 packages)
- **ISC** (15 packages, including `lucide-react`)
- **BlueOak-1.0.0** (7 packages: `@isaacs/nonrecursive-glob-match`, `glob`, `graceful-fs`, `lru-cache`, `minimatch`, `minipass`, `path-scurry`)
- **Apache-2.0** (5 packages: `@malept/cross-spawn-promise`, `baseline-browser-mapping`, `expect-type`, `sumchecker`, `typescript`)
- **BSD-2-Clause** (3 packages: `@electron/osx-sign`, `@electron/packager`, `@electron/windows-sign`)
- **BSD-3-Clause** (2 packages: `qs`, `source-map-js`)
- **CC-BY-4.0** (1 package: `caniuse-lite`)

## Fonts, Icons & Brand Assets

- **Typography:** `client/src/styles/tokens.css` specifies system UI fallbacks (`Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`) and does not redistribute third-party proprietary font binaries.
- **UI Icons:** Toolbar, sidebar, and inspector icons are provided by `lucide-react` under the **ISC License**.
- **Electron / Chromium:** Packaged desktop installers (`.dmg`, `.exe`) include Electron's `LICENSES.chromium.html` and `LICENSE` files inside the application bundle.
- **craftPadDesign Brand Assets:** `desktop/assets/icon.*`, `client/public/brand/*`, `docs/assets/logo-horizontal.png`, and `docs/assets/banner.jpg` belong to the craftPadDesign project (`Copyright (c) 2026 Ram Sagar Jaiswal (rsjaiswal181)`).
