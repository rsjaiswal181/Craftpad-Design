<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-horizontal-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-horizontal.png" />
    <img src="docs/assets/logo-horizontal.png" alt="craftPadDesign Logo" width="460" />
  </picture>
</p>

<p align="center">
  <strong>Design. Create. Collaborate.</strong><br />
  An open-source collaborative UI/UX design platform with an infinite canvas, reusable components, interactive prototyping, and cross-platform desktop support.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
  <a href="https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.2.1"><img src="https://img.shields.io/badge/Release-v1.2.1-indigo.svg" alt="Latest Release v1.2.1" /></a>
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

Official desktop installers for **craftPadDesign v1.2.1** are published on [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.2.1):

| Platform | Package | Download |
| :--- | :--- | :--- |
| **macOS** (Apple Silicon & Intel Universal) | `craftPadDesign-macOS.dmg` | **[Download for macOS (v1.2.1)](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.1/craftPadDesign-macOS.dmg)** |
| **Windows 10 / 11** (64-bit NSIS Installer) | `craftPadDesign-Windows-Setup.exe` | **[Download for Windows (v1.2.1)](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.1/craftPadDesign-Windows-Setup.exe)** |

---

## 1. Introduction & Product Description

**craftPadDesign** is an open-source, Figma-inspired UI/UX design platform built with React, TypeScript, HTML5 Canvas, Express 5, WebSockets, and Electron. It runs seamlessly either as a **self-hosted web studio** or as a **standalone native desktop application** with an embedded local collaboration server and zero external database setup required.

---

## 2. Feature Overview

- **Infinite Pan/Zoom Canvas (`V` / `H`):** Smooth zooming, space-drag panning, `Shift+Click` multi-selection, marquee box selection, multi-select bounding box, resize handles, inline text editing, interactive Canvas Minimap, and smart alignment snap guides.
- **Figma Migration & Clipboard Bridge:** Import designs directly via Figma REST API v1 (`ImportModal`), SVG DOM vector parser, PNG/JPG/PDF, `figma-plugin/` (`.craftpad.json`), or paste SVG/Figma HTML payloads directly onto the canvas with a persisted Import Quality Report.
- **Developer Mode (`Shift+D`), 15-Target Codegen & Code Connect:** Read-only engineering inspection lock, visual Box Model, hover distance calipers, Focus View, `px`/`rem`/`%` units, Component Playground, Code Connect mappings, and real-time code generation for React, Next.js, Tailwind, HTML/CSS, JS, Vue, Nuxt, Angular, Svelte, React Native, Flutter, SwiftUI, and Jetpack Compose + ZIP Handoff Packages.
- **Model Context Protocol (`@craftpad/mcp`):** Independent `stdio` + Bearer-auth Streamable HTTP MCP server letting AI assistants (Claude Desktop, Claude Code, Cursor, VS Code) inspect projects, tokens, and components and generate production code safely.
- **Vector & UI Primitives (`F`, `Shift+X`, `R`, `O`, `L`, `P`, `T`):** Section containers, artboard frames with device presets, rectangles, ellipses, lines, Bezier Pen paths, Boolean operations, and customizable typography.
- **Auto-Layout & Design System:** Configure Horizontal/Vertical/Grid auto-layout with wrapping and responsive constraints, extended variables (`color`, `spacing`, `radius`, `shadow`, `typography`) with aliases and Light/Dark modes, and reusable components/variants.
- **Interactive Prototyping, Collab & Desktop Shell:** Prototype interactions (`On Click`, `On Hover`, `On Drag`, `On Key`), Smart Animate, WebSocket `/ws` live cursors/comments, Electron multi-tab desktop app, and `⌘K` / `Ctrl+K` Command Palette.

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
├── shared/         # @craftpad/shared  — Document graph, deterministic ops, codegen IR & Figma/SVG parsers
├── server/         # @craftpad/server  — Express 5 REST API, /ws collab hub, ProjectStore & Figma API proxy
├── client/         # @craftpad/client  — React + Canvas studio, Dev Mode, Codegen UI & Handoff exports
├── desktop/        # @craftpad/desktop — Electron multi-tab shell, native file dialogs & packagers
├── packages/
│   └── craftpad-mcp/ # @craftpad/mcp   — Independent stdio + Streamable HTTP MCP server for AI assistants
├── figma-plugin/   # CraftPad Bridge   — Standalone Figma plugin exporting .craftpad.json bundles
├── scripts/        # Repository security, syntax & markdown link checks
└── docs/           # Architecture, Figma import, Dev Mode, MCP setup, Code Connect & QA guides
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

- **[Documentation Home](docs/README.md)** | **[Figma Import Guide](docs/FIGMA_IMPORT_GUIDE.md)** | **[Clipboard Compatibility](docs/CLIPBOARD_COMPATIBILITY.md)** | **[Dev Mode Guide](docs/DEV_MODE_GUIDE.md)**
- **[Design-to-Code Guide](docs/DESIGN_TO_CODE_GUIDE.md)** | **[Code Connect Guide](docs/CODE_CONNECT_GUIDE.md)** | **[MCP Setup Guide](docs/MCP_SETUP_GUIDE.md)** | **[MCP Tool Reference](docs/MCP_TOOL_REFERENCE.md)**
- **[v1.2 Acceptance Criteria](docs/V1_2_ACCEPTANCE_CRITERIA.md)** | **[v1.2 Release Readiness](docs/V1_2_RELEASE_READINESS.md)** | **[Cloud Readiness Review](docs/deployment/cloud-readiness.md)**

---

## 11. Contributing, Security, License & Support

- **Contributing:** Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening issues or pull requests.
- **Security Policy:** See [SECURITY.md](SECURITY.md) and [docs/security/README.md](docs/security/README.md) for security controls, automated CI scans, honest limitations, and private vulnerability reporting.
- **License & Notices:** Licensed under the **[MIT License](LICENSE)** (`Copyright (c) 2026 Ram Sagar Jaiswal (rsjaiswal181)`). Third-party attributions are documented in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Support:** Visit [SUPPORT.md](SUPPORT.md) or open an issue on [GitHub Issues](https://github.com/rsjaiswal181/Craftpad-Design/issues).
