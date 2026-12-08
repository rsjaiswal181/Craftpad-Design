<p align="center">
  <img src="docs/assets/banner.jpg" alt="craftPadDesign — Design. Create. Collaborate." width="760" />
</p>

# Craftpad-Design (`craftPadDesign`)

**Design. Create. Collaborate.**

craftPadDesign is a collaborative UI/UX design platform and cross-platform desktop application for creating interfaces, mobile layouts, vector graphics, reusable components, and interactive prototypes in real time.

---

## Download craftPadDesign

Official installers for **craftPadDesign v1.0.3** are published on the [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.3) page:

- **Download for macOS (Apple Silicon & Intel Universal):** [craftPadDesign-macOS.dmg](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.3/craftPadDesign-macOS.dmg)
- **Download for Windows (64-bit Installer):** [craftPadDesign-Windows-Setup.exe](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.3/craftPadDesign-Windows-Setup.exe)

### Installation Notes
- **macOS (`craftPadDesign-macOS.dmg`):** Open the DMG and drag **craftPadDesign** into **Applications**. Because this release is unsigned (not notarized with an Apple Developer ID), right-click **craftPadDesign.app → Open** on first launch.
- **Windows (`craftPadDesign-Windows-Setup.exe`):** Run the NSIS installer to install to `Program Files\craftPadDesign` with Desktop and Start Menu shortcuts and uninstaller support. If Windows SmartScreen warns about an unsigned binary, choose **More info → Run anyway**.

---

## Features & Architecture

- **`shared/` (`@craftpad/shared`)**: Document graph (`frame`, `rect`, `ellipse`, `line`, `text`, `path`, `group`, `component`, `instance`), deterministic collaboration ops (`applyOperation`), device presets, and starter templates.
- **`server/` (`@craftpad/server`)**: Express 5 REST API + WebSocket (`ws`) collaboration hub with atomic file-backed project persistence, live cursor presence, and `.craftpad` import/export.
- **`client/` (`@craftpad/client`)**: React + TypeScript + HTML5 Canvas studio with branded Sign-In screen, Workspace Dashboard, infinite pan/zoom canvas, smart alignment snap guides, auto-layout frames, reusable components, interactive Prototype Player, CSS inspect panel, SVG/PNG/`.craftpad` export, and light/dark theme tokens.
- **`desktop/` (`@craftpad/desktop`)**: Electron desktop shell with multi-tab `WebContentsView` navigation, strict `contextIsolation` + `sandbox` preloads, native menus, `.craftpad` file associations, `craftpad://` protocol, and embedded local collaboration server.

---

## Documentation

- **[Step-by-Step User Guide (macOS, Windows, Linux & Browser)](USER_GUIDE.md)** — installation, first launch, canvas tools, components, prototyping, real-time collaboration, exports, and shortcuts.

---

## Local Development & Packaging

```bash
npm install
npm test
npm run build
```

### Browser Mode

```bash
npm run dev:server   # API + WebSocket collaboration server (127.0.0.1:4310)
npm run dev:client   # Vite studio frontend (localhost:5173)
```

### Desktop Mode & Installers

```bash
npm run desktop      # Launch Electron desktop app
npm run package:mac  # Build Universal macOS DMG (desktop/release/craftPadDesign-macOS.dmg)
npm run package:win  # Build Windows NSIS installer (desktop/release/craftPadDesign-Windows-Setup.exe)
```
