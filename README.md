# Craftpad-Design

**craftPadDesign** — *Design. Create. Collaborate.*

A collaborative UI/UX design platform and macOS desktop application inspired by Figma and informed by static reverse-engineering analysis of Figma Desktop using **REA**.

## Architecture

- **`shared/` (`@craftpad/shared`)**: Core document model, deterministic collaborative operations (`applyOperation`), frame presets, and starter design templates.
- **`server/` (`@craftpad/server`)**: Express 5 REST API + WebSocket (`ws`) collaboration hub with atomic file-backed project persistence, live cursor presence, and `.craftpad` import/export.
- **`client/` (`@craftpad/client`)**: React + TypeScript + HTML5 Canvas studio featuring infinite pan/zoom, vector/shape/pen/text tools, smart alignment snap guides, auto-layout frames, reusable components & instances, interactive prototyping flows + modal preview player, CSS inspect panel, SVG/PNG/`.craftpad` export, and light/dark theme tokens.
- **`desktop/` (`@craftpad/desktop`)**: Electron desktop shell featuring a multi-tab `WebContentsView` architecture, strict `contextIsolation` + `sandbox` preloads (`craftPadShell`, `craftPadDesktopTabs`), native macOS menus, `.craftpad` file association, `craftpad://` protocol registration, and an embedded local collaboration server.

## Quick Start

```bash
npm install
npm test
npm run build
```

### Run Browser Mode

```bash
# Terminal 1 (API & WebSocket collaboration server on :4310)
npm run dev:server

# Terminal 2 (Vite studio frontend on :5173)
npm run dev:client
```

### Run & Package Desktop App

```bash
# Launch Electron desktop app
npm run desktop

# Package macOS .app bundle into desktop/release/
npm run package:mac
```
