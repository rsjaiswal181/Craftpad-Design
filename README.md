<p align="center">
  <img src="docs/assets/logo-horizontal.png" alt="craftPadDesign Logo" width="420" />
</p>

<p align="center">
  <strong>Design. Create. Collaborate.</strong><br />
  An open-source collaborative UI/UX design platform with an infinite canvas, reusable components, interactive prototyping, and cross-platform desktop support.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.4"><img src="https://img.shields.io/badge/Release-v1.0.4-indigo.svg" alt="Latest Release v1.0.4" /></a>
  <a href="https://github.com/rsjaiswal181/Craftpad-Design/actions/workflows/ci.yml"><img src="https://github.com/rsjaiswal181/Craftpad-Design/actions/workflows/ci.yml/badge.svg" alt="CI Workflow" /></a>
  <a href="https://github.com/rsjaiswal181/Craftpad-Design/actions/workflows/security.yml"><img src="https://github.com/rsjaiswal181/Craftpad-Design/actions/workflows/security.yml/badge.svg" alt="Security Scan" /></a>
</p>

<p align="center">
  <img src="docs/assets/banner.jpg" alt="craftPadDesign — Design. Create. Collaborate." width="760" />
</p>

<p align="center">
  <img src="desktop/assets/icon.png" alt="craftPadDesign App Icon" width="56" />
</p>

---

## Download craftPadDesign

Official desktop installers for **craftPadDesign v1.0.4** are available directly on [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.4):

| Platform | Package | Download |
| :--- | :--- | :--- |
| **macOS** (Apple Silicon & Intel Universal) | `craftPadDesign-macOS.dmg` | **[Download for macOS](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.4/craftPadDesign-macOS.dmg)** |
| **Windows 10 / 11** (64-bit NSIS Installer) | `craftPadDesign-Windows-Setup.exe` | **[Download for Windows](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.4/craftPadDesign-Windows-Setup.exe)** |

---

## 1. Introduction & Product Description

**craftPadDesign** is an open-source, Figma-inspired UI/UX design platform built with React, TypeScript, HTML5 Canvas, Express 5, WebSockets, and Electron. It runs seamlessly either as a **self-hosted web studio** or as a **standalone native desktop application** with an embedded local collaboration server and zero external database setup required.

---

## 2. Feature Overview

- **Infinite Pan/Zoom Canvas (`V` / `H`):** Smooth zooming, space-drag panning, `Shift+Click` multi-selection, marquee box selection, resize handles, inline text editing, and red smart alignment snap guides.
- **Vector & UI Primitives (`F`, `R`, `O`, `L`, `P`, `T`):** Artboard frames with device presets (`iPhone 16`, `Android Compact`, `Tablet Pro 11"`, `Desktop 1440`, `Web 1280`, `Slide 16:9`), rectangles, ellipses, lines, polyline Pen paths, and customizable typography.
- **Auto-Layout & Reusable Components:** Configure `Freeform`, `Horizontal`, or `Vertical` auto-layout frames with item spacing and clipping, turn selections into reusable `❖ Components`, and insert instances from the **Assets** panel.
- **Layers, Pages & CSS Inspect:** Organize multi-page design documents with layer visibility/lock toggles, solid & linear-gradient fills, strokes, drop shadows, dark/light themes, and copy-ready CSS in the **Inspect** tab.
- **Interactive Prototyping (`Present`):** Wire `On Click` or `On Hover` interactions (`Navigate`, `Back`, `Overlay`) with `Instant`, `Dissolve`, and `Slide Left` transitions and test flows in the live Prototype Preview player.
- **Real-Time Collaboration & Comments (`C`):** Multi-user WebSocket `/ws` rooms broadcast live colored cursors, selections, incremental design ops, and canvas comment pins.
- **Cross-Platform Desktop App:** Native Electron multi-tab workspace (`BaseWindow` + sandboxed `WebContentsView`), native `.craftpad` open/save dialogs, `craftpad://` protocol registration, and `⌘K` / `Ctrl+K` Command Palette.

---

## 3. Screenshots

### Design Studio & Infinite Canvas
![craftPadDesign Design Editor](docs/assets/screenshots/design-editor.png)

### Workspace Dashboard & Prototype Preview Player
| Workspace Dashboard | Interactive Prototype Player |
| :---: | :---: |
| ![Workspace Dashboard](docs/assets/screenshots/dashboard.png) | ![Prototype Preview Player](docs/assets/screenshots/prototype-player.png) |

### Layers Panel, Properties Inspector & Live Collaboration
| Layers & Assets | Properties Inspector | Live Collaboration |
| :---: | :---: | :---: |
| ![Layers Panel](docs/assets/screenshots/layers-panel.png) | ![Properties Inspector](docs/assets/screenshots/properties-inspector.png) | ![Live Collaboration](docs/assets/screenshots/collaboration.png) |

---

## 4. Interactive Demo / Prototype Walkthrough

A pre-recorded walkthrough video URL has not been published yet. You can launch the live **Interactive Prototype Preview** locally right after opening either seeded starter template (**CraftPad Studio Website** or **NovaPay Mobile UI**) — see the [User Guide — Prototype Preview Player](docs/user-guide/README.md#4-prototype-preview-player).

---

## 5. Technology Stack

- **Frontend:** React 19, TypeScript 5, HTML5 2D Canvas, Vite 6, Lucide Icons (`lucide-react`)
- **Backend & Collaboration:** Node.js 20+, Express 5, `ws` WebSocket server, HMAC-SHA256 cookie + CSRF auth, atomic JSON persistence
- **Desktop Shell & Installers:** Electron (`BaseWindow` + `WebContentsView`), `@electron/packager`, `@electron/fuses`, `hdiutil`/`codesign` (macOS), NSIS (Windows)
- **Testing & Quality:** Vitest, strict `tsc --noEmit` across all 4 workspaces, repository security/link linter (`scripts/lint.mjs`), GitHub Actions CI + CodeQL

---

## 6. Architecture Overview

```text
Craftpad-Design/
├── shared/    # @craftpad/shared  — Document graph, deterministic ops, presets & schema validation
├── server/    # @craftpad/server  — Express 5 REST API, /ws collaboration hub & ProjectStore
├── client/    # @craftpad/client  — React + Canvas studio, exports & prototype player
├── desktop/   # @craftpad/desktop — Electron multi-tab shell, native file dialogs & packagers
├── scripts/   # Repository security, syntax & markdown link checks
└── docs/      # Getting started, installation, tools, API, security & cloud-readiness docs
```

Read the full breakdown in [docs/architecture/README.md](docs/architecture/README.md) and [docs/api/README.md](docs/api/README.md).

---

## 7. Installation & Setup

### Desktop Application Installation

- **macOS (`craftPadDesign-macOS.dmg`):** Download and drag `craftPadDesign.app` into **Applications**. On first launch of an unsigned build, right-click **`craftPadDesign.app` → Open → Open** (v1.0.3 disables cookie encryption on macOS so there is no Keychain password prompt).
- **Windows (`craftPadDesign-Windows-Setup.exe`):** Run the NSIS installer (`C:\Program Files\craftPadDesign`), approve **More info → Run anyway** on SmartScreen for unsigned community builds, and launch from Desktop or Start Menu.
- **Linux / Source Setup:** See [docs/installation/README.md](docs/installation/README.md).

### Local Development Setup

```bash
git clone https://github.com/rsjaiswal181/Craftpad-Design.git
cd Craftpad-Design
npm install
```

Run checks and production builds:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Start Browser mode (two terminals):

```bash
npm run dev:server   # API + WebSocket collaboration hub at http://127.0.0.1:4310
npm run dev:client   # Vite studio frontend at http://localhost:5173
```

Start Desktop mode & package native installers:

```bash
npm run desktop      # Launch Electron app directly from local build
npm run package:mac  # Build Universal macOS DMG (desktop/release/craftPadDesign-macOS.dmg)
npm run package:win  # Build Windows NSIS EXE (desktop/release/craftPadDesign-Windows-Setup.exe)
```

---

## 8. Keyboard Shortcuts

| Action | macOS | Windows / Linux |
| :--- | :--- | :--- |
| Move / Frame / Rect / Ellipse / Line / Pen / Text / Comment / Hand | `V` / `F` / `R` / `O` / `L` / `P` / `T` / `C` / `H` | `V` / `F` / `R` / `O` / `L` / `P` / `T` / `C` / `H` |
| Command Palette | `⌘ + K` | `Ctrl + K` |
| Undo / Redo | `⌘ + Z` / `⌘ + Shift + Z` | `Ctrl + Z` / `Ctrl + Shift + Z` |
| Duplicate Selected | `⌘ + D` | `Ctrl + D` |
| Delete Selected | `Backspace` / `Delete` | `Backspace` / `Delete` |
| Zoom to Fit / Zoom In-Out / Pan | `Shift + 1` / `⌘ + Scroll` / `Space + Drag` | `Shift + 1` / `Ctrl + Scroll` / `Space + Drag` |
| New / Open `.craftpad` / Close Desktop Tab | `⌘ + T` / `⌘ + O` / `⌘ + W` | `Ctrl + T` / `Ctrl + O` / `Ctrl + W` |

Full table: [docs/keyboard-shortcuts/README.md](docs/keyboard-shortcuts/README.md).

---

## 9. Supported Export Formats

- **`.craftpad` (JSON):** Full portable design document including pages, nodes, reusable components, comments, and prototype interactions.
- **`.svg`:** Vector SVG export for the active page including linear gradients, strokes, rounded rects, ellipses, paths, lines, and escaped text.
- **`.png`:** High-resolution PNG snapshot dynamically sized to page content bounding box.
- **`.pdf`:** Portable multi-object `%PDF-1.4` page export (`Export Document Page -> PDF`).
- **CSS Snippets:** Generated node CSS tokens copyable directly from the **Inspect** tab.

---

## 10. Documentation & Roadmap

- **[Documentation Home](docs/README.md)** | **[User Guide](docs/user-guide/README.md)** | **[Design Tools](docs/design-tools/README.md)** | **[API Reference](docs/api/README.md)** | **[Troubleshooting](docs/troubleshooting/README.md)**
- **[Release Audit & Roadmap (`v1.0.1`–`v1.0.4+`)](docs/deployment/release-audit-and-roadmap.md):** Planned milestones include signed/notarized installers, Linux `.AppImage`/`.deb` packages, Bezier vector handles, and CRDT sync.
- **[Cloud Readiness Review](docs/deployment/cloud-readiness.md):** Multi-tenant SaaS target architecture covering OIDC auth, PostgreSQL persistence, S3/GCS assets, workspace RBAC, Redis/CRDT scaling, backups, and monitoring.

---

## 11. Contributing, Security, License & Support

- **Contributing:** Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening issues or pull requests.
- **Security Policy:** See [SECURITY.md](SECURITY.md) and [docs/security/README.md](docs/security/README.md) for security controls, automated CI scans, honest limitations, and private vulnerability reporting.
- **License & Notices:** Licensed under the **[MIT License](LICENSE)** (`Copyright (c) 2026 Ram Sagar Jaiswal (rsjaiswal181)`). Third-party attributions are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Support:** Visit [SUPPORT.md](SUPPORT.md) or open an issue on [GitHub Issues](https://github.com/rsjaiswal181/Craftpad-Design/issues).
