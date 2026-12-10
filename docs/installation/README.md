# Installation Guide

Official desktop releases are published at [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.2.2).

## macOS (Apple Silicon & Intel Universal)

> **Open-Source Signing Note:** This open-source macOS build is distributed without an Apple Developer ID signature and Apple notarization. macOS may display a security warning on first launch. Follow our official installation instructions in **[MACOS-INSTALLATION.md](../MACOS-INSTALLATION.md)** and download only from this repository.

- **DMG Package (`v1.2.2`):** [`craftPadDesign-macOS.dmg`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.dmg)
- **ZIP Archive (`v1.2.2`):** [`craftPadDesign-macOS.zip`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.zip)
- **SHA-256 Checksums:** [`SHA256SUMS-macOS.txt`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/SHA256SUMS-macOS.txt) ([DMG `.sha256`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.dmg.sha256) · [ZIP `.sha256`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-macOS.zip.sha256))
- **Bundle ID:** `com.craftpad.design`
- **Minimum macOS:** `13.0` (Ventura) or newer
- **Architecture:** Universal (`arm64` + `x86_64`)

### Steps
1. Verify the SHA-256 checksum (`shasum -a 256 craftPadDesign-macOS.dmg`) against the release notes.
2. Open `craftPadDesign-macOS.dmg` and drag **craftPadDesign.app** onto **Applications** (or extract `craftPadDesign-macOS.zip` and move **craftPadDesign.app** to **Applications**).
3. Eject the disk image.
4. **First Launch Approval:** See **[docs/MACOS-INSTALLATION.md](../MACOS-INSTALLATION.md)** for full details:
   - **macOS 15 Sequoia+:** Double-click to open → click **Done** → **System Settings → Privacy & Security → Open Anyway**.
   - **macOS 13–14 (when available):** Finder **Control-click `/Applications/craftPadDesign.app` → Open → Open**.
5. **macOS Keychain Note (`v1.0.3+`):** Cookie encryption is disabled on macOS (`EnableCookieEncryption: false`) so first launch opens directly without a Keychain password prompt.

## Windows 10 / 11 (64-bit)

- **Package:** [`craftPadDesign-Windows-Setup.exe`](https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.2.2/craftPadDesign-Windows-Setup.exe)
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
