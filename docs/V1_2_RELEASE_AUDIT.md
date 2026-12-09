# craftPadDesign v1.2.0 — Production Release & Installer Audit

- **Repository:** `https://github.com/rsjaiswal181/Craftpad-Design`
- **Audited Release Tag:** `v1.2.0`
- **Audited `main` Commit (pre-audit-docs):** `9d25c0602cc0ff047648f45d8e7b978ebbf58169`

## 1. GitHub Actions & Release Workflow Results

| Workflow / Job | Status | Reference |
| :--- | :--- | :--- |
| CI (`main`) — Lint, Typecheck, Unit, Integration & Browser E2E | **PASS** | Run [`48287328600`](https://github.com/rsjaiswal181/Craftpad-Design/actions/runs/48287328600) |
| Security Scan (`main`) — Secrets, Lint, CodeQL v4 & Audit | **PASS** | Run [`48287328419`](https://github.com/rsjaiswal181/Craftpad-Design/actions/runs/48287328419) |
| Release `v1.2.0` (`Build & Test`) | **PASS** | Run [`48287334134`](https://github.com/rsjaiswal181/Craftpad-Design/actions/runs/48287334134) |
| Release `v1.2.0` (`Build macOS DMG`) | **PASS** | Attached verified DMG to `v1.2.0` |
| Release `v1.2.0` (`Build Windows Installer (.exe)`) | **PASS** | Built NSIS `.exe` & silent-installed + launched in CI `windows-latest` |
| Release `v1.2.0` (`Publish GitHub Release`) | **PASS** | [`releases/tag/v1.2.0`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.2.0) |

## 2. Package Version & Dependency Audit

| Manifest | Version | Notes |
| :--- | :--- | :--- |
| [package.json](../package.json) | `1.2.0` | Root orchestrator |
| [desktop/package.json](../desktop/package.json) | `1.2.0` | Electron packager config |
| [packages/craftpad-mcp/package.json](../packages/craftpad-mcp/package.json) | `1.2.0` | `zod` upgraded to `^4.6.7` (`GHSA-mrhx-c7xc-m3w5` remediated) |
| [figma-plugin/package.json](../figma-plugin/package.json) | `1.2.0` | Standalone bridge plugin |
| `shared`, `server`, `client` | `1.0.0` | Internal workspace libraries referenced via `"*"` (**PARTIAL**: bump internal versions to `1.2.0` in `v1.2.1` for uniformity) |
| `npm audit --audit-level=high` | **PASS** | `0 vulnerabilities` across 273 audited packages |

## 3. Installer Integrity, Install, Launch & Signing Verification

| Check | Status | Evidence |
| :--- | :--- | :--- |
| macOS Universal DMG Download & Checksum | **PASS** | `228,417,524` bytes · `sha256: b69c75d24dbb987fd3fdddaab26f1c6e6d6d30b9d12e7422596fa34a5f164f1e` · `hdiutil verify` CRC32 `$F2FA8CC5` VALID |
| macOS Bundle Arch & Clean Single Install | **PASS** | `lipo -info`: `x86_64 arm64` · Clean install into `/Applications/craftPadDesign.app` · `CFBundleShortVersionString = 1.2.0` · Only single bundle indexed via `mdfind` |
| macOS App Launch & Shutdown | **PASS** | `open -a /Applications/craftPadDesign.app` spawned main + GPU + network + sandboxed renderer processes cleanly (`PID 53839`) |
| macOS Upgrade & Data Preservation | **PASS** | Removing `/Applications/craftPadDesign.app` leaves `~/.craftpaddesign` project files intact across clean re-install |
| macOS Apple Developer ID / Gatekeeper Notarization | **PARTIAL** | `codesign --verify --deep --strict` **PASS** (ad-hoc signature); `spctl --assess` reports `rejected` (unsigned/un-notarized community build — requires Apple Developer ID certificate for Gatekeeper green) |
| Windows 64-bit NSIS `.exe` Download & Format | **PASS** | `162,457,965` bytes · `sha256: fe55e37e5963fa809f38839c1268f40075acecb90818ee2ca376e90a835a9063` · `file`: `PE32 executable (GUI) Intel 80386, for MS Windows, Nullsoft Installer` |
| Windows Install / Launch / Uninstall Execution | **PARTIAL** | Automated silent install (`Start-Process ... /S`), Desktop/Start Menu shortcut creation, and launch passed on CI `windows-latest`; manual GUI uninstall & Windows Defender interactive check on physical Windows hardware **NOT_TESTED** locally (audited from macOS) |
