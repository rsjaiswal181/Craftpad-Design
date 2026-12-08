# Desktop & Release Installer QA Verification

Verification results for shipped release **`v1.0.3`** ([GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.3)) and automated Playwright Electron harness checks on `main`.

## 1. Electron Runtime Automated QA (`tests/e2e/electron/desktop.spec.ts`)

| Check | Status | Details |
| :--- | :--- | :--- |
| Application startup & embedded loopback server | **PASS** | Embedded `@craftpad/server` binds `127.0.0.1:0` and serves studio UI cleanly (`electronApp.windows()`). |
| Security isolation (`webPreferences`) | **PASS** | Verified `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on shell strip and workspace tabs. |
| Main `BaseWindow` multi-tab create/activate/close | **PASS** | Verified `.tab-item` count updates and closes cleanly via `shell.html`. |
| Window resize relayout | **PASS** | Verified `setContentSize(1180, 760)` recalculates shell height `40px` and workspace bounds `width x (height - 40)`. |
| `.craftpad` file open handling (`open-file`) | **PASS** | Valid `.craftpad` document imports into `ProjectStore` and opens a dedicated workspace tab. |
| Deep link (`craftpad://open?project=...`) | **PASS** | Trusted `craftpad://` URLs open targeted project tab; untrusted `https://evil.example` URLs are ignored. |
| Renderer crash recovery (`render-process-gone`) | **PASS** | Emitted non-clean exit automatically reloads target view (`isCrashed() === false`). |
| Native Save / Open OS dialog clicks (`dialog.showOpenDialog`) | **NOT TESTED** | Verified `open-file` & `/export` API flows; native OS Finder/Explorer file-picker UI is **NOT TESTED** interactively by Playwright. |

## 2. macOS Universal DMG (`craftPadDesign-macOS.dmg` — `v1.0.3`)

- **SHA256:** `443eb8ad2e83b0a5e14c6bacce3757c271d9a8903212c7b071ba2dd3518b7d9c` (`228,300,187` bytes)
- **DMG CRC & Mount (`hdiutil verify` / `attach`):** **PASS** (`CRC32 $F78AD0D4` VALID).
- **Architecture (`lipo -info`):** **PASS** (`x86_64` + `arm64` Universal binary, `Electron v45.6.1`).
- **System Install (`/Applications/craftPadDesign.app`) & Live Run:** **PASS** — Installed via `ditto`, launched (`PID 11624`), verified `/api/health`, create/save/reopen/`.craftpad` export, `⌘T`/`⌘W` multi-tab, and clean AppleScript exit.
- **Intel Mac Hardware Test:** **NOT TESTED** — Host verification executed on Apple Silicon macOS; `x86_64` slice confirmed present by `lipo` and CI (`macos-latest`), not booted on physical Intel Mac hardware.
- **Signing, Gatekeeper & Notarization:** **FAIL (Unsigned Build)** — `codesign` reports `Signature=adhoc`; `spctl --assess` reports **`rejected`**; `xcrun stapler validate` reports no notarization ticket.
- **Uninstall (Drag to Trash):** **PASS** (macOS `.app` bundle self-contained; removes clean via Trash).

## 3. Windows 64-bit Installer (`craftPadDesign-Windows-Setup.exe` — `v1.0.3`)

- **SHA256:** `d01ef877cdfa77a1d2c05d67f82dda9dbde0f8635c65626e88389524ce6ade8b` (`162,354,626` bytes)
- **PE32 / NSIS Integrity Check (`rea`):** **PASS** (Valid PE32 NSIS binary with compressed overlay at offset `137,216`).
- **Silent Install, File Presence, Shortcuts & Process Launch (`windows-latest` CI Run `48102485066`):** **PASS** (`/S` exit 0, `craftPadDesign.exe`, `Uninstall craftPadDesign.exe`, Start Menu & Desktop `.lnk` verified, process stayed alive >4s).
- **Authenticode Signature (`rea:inspect_pe_certificates` / `Get-AuthenticodeSignature`):** **FAIL (Unsigned Build)** — `IMAGE_DIRECTORY_ENTRY_SECURITY is absent` (`NotSigned`).
- **Interactive Windows GUI Export, Defender Scan & Interactive Uninstaller:** **NOT TESTED** — Host QA machine is macOS; interactive Windows GUI export dialogs, SmartScreen UX, live Defender scan, and GUI uninstall preservation were **NOT TESTED** on a physical Windows desktop VM.
