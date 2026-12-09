# Installation Guide

Official desktop releases are published at [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.1.0).

## macOS (Apple Silicon & Intel Universal)

- **Package:** [`craftPadDesign-macOS.dmg`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.1.0/craftPadDesign-macOS.dmg)
- **Bundle ID:** `com.craftpad.design`
- **Architecture:** Universal (`arm64` + `x86_64`)

### Steps
1. Open `craftPadDesign-macOS.dmg`.
2. Drag **craftPadDesign.app** onto the **Applications** shortcut inside the DMG window.
3. Eject the disk image.
4. **First Launch (Unsigned Build Note):** Because this release is ad-hoc signed rather than notarized with an Apple Developer ID, right-click **`/Applications/craftPadDesign.app` → Open → Open** (or approve in **System Settings → Privacy & Security**).
5. **macOS Keychain Note (`v1.0.3+`):** Cookie encryption is disabled on macOS (`EnableCookieEncryption: false`) so first launch opens directly without a Keychain password prompt.

## Windows 10 / 11 (64-bit)

- **Package:** [`craftPadDesign-Windows-Setup.exe`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.1.0/craftPadDesign-Windows-Setup.exe)
- **Installer Type:** NSIS setup with Desktop shortcut, Start Menu shortcut, `.craftpad` / `craftpad://` associations, and uninstaller.

### Steps
1. Run `craftPadDesign-Windows-Setup.exe`.
2. If Windows SmartScreen displays a warning for an unsigned binary, choose **More info → Run anyway**.
3. Follow the installer wizard (default path: `C:\Program Files\craftPadDesign`).
4. Launch **craftPadDesign** from the Desktop or Start Menu.
5. **Uninstall:** Open **Windows Settings → Apps → Installed apps → craftPadDesign → Uninstall**, or run the Start Menu uninstaller shortcut.

## Linux (Run from Source)

Pre-built Linux binaries are not currently attached to GitHub Releases. Run natively from source with **Node.js 20+**:

```bash
git clone https://github.com/rsjaiswal181/Craftpad-Design.git
cd Craftpad-Design
npm install
npm run build
npm run desktop
```

Or run as a local browser studio:

```bash
npm run dev:server
npm run dev:client
```
