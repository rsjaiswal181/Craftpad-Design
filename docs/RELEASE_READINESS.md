# craftPadDesign — Release Readiness & Verification Report

## 1. Platform & Verification Matrix

| Verification Criterion | macOS (`craftPadDesign-macOS.dmg`) | Windows (`craftPadDesign-Windows-Setup.exe`) | Browser Studio (`@craftpad/client` + `@craftpad/server`) |
| :--- | :--- | :--- | :--- |
| **Source build (`npm run build`)** | **PASS** | **PASS** | **PASS** (`vite build` + `tsc`) |
| **CI build & Electron E2E** | **PASS** (`ci.yml` `macos-latest` Electron E2E) | **PASS** (`ci.yml` `windows-latest` Electron E2E) | **PASS** (`ubuntu-latest` Vitest + Playwright Chromium) |
| **Code signing & notarization** | **Ad-hoc signed / NOT notarized** (`spctl` Gatekeeper prompt on external Macs until Apple Developer ID cert + notarization configured) | **Unsigned (`NotSigned`)** (SmartScreen warning on consumer Windows PCs until EV/OV Authenticode cert configured) | **N/A** (TLS termination recommended in production proxy) |
| **Installation & Uninstallation** | **PASS** — Universal DMG verified via `hdiutil verify`, installed into `/Applications/craftPadDesign.app`, `codesign --verify --deep --strict` passed; self-contained app bundle removal clean | **PASS (CI silent `/S` only)** on `windows-latest` (`release.yml`); interactive NSIS GUI wizard & Windows VM uninstall remain **NOT_TESTED** (no local Windows VM installed) | **PASS** (`npx`/Docker/Node local or hosted deployment) |
| **File association (`.craftpad` & `craftpad://`)** | **PASS** — `Info.plist` UTI + Playwright `_electron` verified `open-file`, `open-url`, and `isDefaultProtocolClient('craftpad')` | **NOT_TESTED interactively** (NSIS registry entries configured in `desktop/scripts/package-win.mjs`; protocol handler verified under CI Electron E2E) | **N/A** |
| **Native file opening** | **PASS** — Verified in Playwright Electron E2E (`open-file` opens new tab + renders content cleanly) and local macOS app | **NOT_TESTED interactively** via native Explorer double-click on Windows VM | **PASS** (Dashboard `.craftpad` JSON import + validation) |
| **Project save & reopen** | **PASS** — Local desktop + atomic `ProjectStore` JSON recovery across restarts verified | **PASS (Electron E2E CI)** against embedded server | **PASS** (`TEST 7`, `TEST 10`, `REG-04` / `REG-05` + backend API assertions) |
| **Export verification (PNG / SVG / PDF / `.craftpad`)** | **PASS** — Verified via embedded studio exports | **NOT_TESTED interactively** on Windows GUI | **PASS** (`\x89PNG` with `IHDR` bounds, `<svg` + `<path C>`, `%PDF-1.4` + `%%EOF`, `.craftpad` JSON) |

## 2. CI / Workflow Modernization
- Upgraded GitHub Actions dependencies in `.github/workflows/ci.yml`, `.github/workflows/security.yml`, and `.github/workflows/release.yml` from Node 20 actions (`@v3`/`@v4`) to Node 24 native actions:
  - `actions/checkout@v7`
  - `actions/setup-node@v7` (`node-version: '24'`)
  - `actions/upload-artifact@v7`
  - `actions/download-artifact@v8`
  - `github/codeql-action/init@v4`, `autobuild@v4`, `analyze@v4`
- Preserved `macos-latest` and `windows-latest` Electron E2E matrix jobs and Playwright artifact uploads.

## 3. Login Banner Fix & `v1.0.4` macOS DMG Verification
- **Login & Dashboard Banner Fix:** Replaced `object-fit: cover` inside a mismatched portrait grid cell (`LoginScreen.tsx`, `WorkspaceHub.tsx`, `tokens.css`) with `.login-card`, `.login-showcase`, `.login-banner-frame` (`aspect-ratio: 1024 / 682`, `object-fit: contain`) so `/brand/banner.jpg` renders uncropped (`ratioDiff < 0.001`) at desktop and resized Electron window widths.
- **Published GitHub Release `v1.0.4` Universal DMG (`craftPadDesign-macOS.dmg`):** Downloaded directly (`228,322,692` bytes, Electron `v45.6.1` `arm64 + x86_64`), SHA256 `b99c1b2457c289cd36abd3411847c2766cdde6c76f77a9ba4dd14d5b95e5b6a7`, `hdiutil verify` CRC32 `$BE0816AB` (`VALID`). Also built locally (`199,846,761` bytes, CRC32 `$0E372816` `VALID`), installed into `/Applications/craftPadDesign.app`, verified `codesign --verify --deep --strict` (`spctl --assess` reports `rejected` due to ad-hoc unsigned build), launched cleanly (`127.0.0.1:53282` HTTP 200), and verified login screen + studio transition.
- **Published GitHub Release `v1.0.4` Windows Installer (`craftPadDesign-Windows-Setup.exe`):** `162,379,530` bytes, `HTTP 200` download verified + silent install/launch verified in `release.yml` (`windows-latest`); interactive Windows VM GUI wizard remains `NOT_TESTED` locally.
- **Public Download Links (`v1.0.4`):**
  - macOS DMG: `https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.4/craftPadDesign-macOS.dmg`
  - Windows EXE: `https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.4/craftPadDesign-Windows-Setup.exe`

## 4. Go / No-Go Decision (`v1.1.0`)
- **Source & Unsigned Community Beta (`v1.1.0`):** **GO** — All **43** automated checks (**18/18** unit, **10/10** integration, **15/15** Playwright Browser + Electron E2E), lint (`129` files), typecheck, production build, and `npm audit --audit-level=high` (`0` vulnerabilities) pass.
- **Commercial / Consumer Signed Distribution:** **NO-GO until code-signing secrets (Apple Developer ID + notarization; Windows Authenticode) and interactive Windows VM GUI verification are completed.**
