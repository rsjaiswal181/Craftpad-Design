# Installer Verification Report (`v1.0.3`)

Downloaded and verified directly from official GitHub Release [`v1.0.3`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.3). Existing releases (`v1.0.1`, `v1.0.2`, `v1.0.3`) remain untouched.

## 1. macOS Installer (`craftPadDesign-macOS.dmg`)

- **Download URL:** `https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.3/craftPadDesign-macOS.dmg`
- **File Size:** `228,300,187` bytes (`218 MB`)
- **SHA256 Checksum:** `443eb8ad2e83b0a5e14c6bacce3757c271d9a8903212c7b071ba2dd3518b7d9c`
- **Disk Image Integrity (`hdiutil verify`):** `VALID` (`CRC32 $F78AD0D4`)

### Bundle & Signing Inspection
- **Mount Verification:** Mounted cleanly via `hdiutil attach` with `craftPadDesign.app`, `Applications` symlink, and `.background` resources.
- **Bundle Contents:** `Contents/Info.plist` (`CFBundleShortVersionString: 1.0.3`, identifier `com.craftpad.design`), `Contents/Resources/app.asar` (`6,103,255` B), `electron.icns` (`1,426,335` B), Electron Frameworks present.
- **Architecture (`lipo -info`):** Universal binary (`x86_64` + `arm64`) (`Electron Framework` 9 fuses, Electron `v45.6.1`).
- **`codesign --verify --deep --strict`:** **Passed** (`valid on disk`, `satisfies its Designated Requirement`).
- **`codesign -dvvv`:** `Signature=adhoc`, `TeamIdentifier=not set` (**Unsigned / Ad-hoc build**).
- **Gatekeeper (`spctl --assess -vvv --type execute`):** **`rejected`** (expected for unsigned/un-notarized build; users must open via right-click → **Open** on first launch).
- **Notarization (`xcrun stapler validate`):** `does not have a ticket stapled to it.` (**Not notarized**).
- **Electron Fuses (`rea:inspect_electron_fuses`):** Verified on both `x86_64` and `arm64`: `RunAsNode: disabled`, `EnableNodeOptionsEnvironmentVariable: disabled`, `EnableNodeCliInspectArguments: disabled`, `OnlyLoadAppFromAsar: enabled`, `EnableCookieEncryption: disabled` (disabled on macOS so ad-hoc build launches without Keychain prompts).

### Live System Install & Execution Verification (`/Applications/craftPadDesign.app`)
- **Installed via:** `ditto` from mounted GitHub `v1.0.3` `.dmg` to `/Applications/craftPadDesign.app`.
- **Launch (`open -a`):** Started cleanly as PID `11624`, GUI process `craftPadDesign` (`visible: true`), embedded server listening on `127.0.0.1:50845`, zero uncaught startup crashes or blank screen.
- **Verified Live Workflows:**
  - `GET /api/health` -> `200 { ok: true, name: "craftPadDesign" }`
  - Design Create (`POST /api/projects`) -> `201`, Save (`PUT /api/projects/:id`) -> `200`, Reopen (`GET`) -> `200`, Portable `.craftpad` export -> `200` (`Content-Disposition: attachment`), Cleanup `DELETE` -> `200`.
  - Studio PNG (`toDataURL('image/png')` verified in Chrome against live server: `pngHeaderOk: true`, `~83 KB`) & SVG (`exportPageToSvg` verified in Vitest + live app).
  - Multi-tab shortcut test (`⌘T` new tab, `⌘W` close tab) and AppleScript `quit` -> process exited cleanly (`pgrep` returned empty).

---

## 2. Windows Installer (`craftPadDesign-Windows-Setup.exe`)

- **Download URL:** `https://github.com/rsjaiswal181/Craftpad-Design/releases/download/v1.0.3/craftPadDesign-Windows-Setup.exe`
- **File Size:** `162,354,626` bytes (`155 MB`)
- **SHA256 Checksum:** `d01ef877cdfa77a1d2c05d67f82dda9dbde0f8635c65626e88389524ce6ade8b`

### Static Binary & Signature Inspection (Verified on Host macOS via REA)
- **Format (`rea:inspect_artifact` / `inspect_pe_overlay`):** Valid PE32 (`machine: 332`) NSIS installer (`overlay` starts at offset `137,216`, `162,217,410` bytes, `Nullsoft` header bytes `efbeadde4e756c6c736f6674`).
- **Authenticode (`rea:inspect_pe_certificates`):** `IMAGE_DIRECTORY_ENTRY_SECURITY is absent` (**Unsigned binary** — equivalent to `Get-AuthenticodeSignature` status `NotSigned`; no Apple/Authenticode publisher certificate).
- **Windows Defender / Antimalware Status:** Not scanned on a live Windows Desktop Defender VM during this session; do **not** claim malware-free certification from CI execution alone.

### Windows Runner Execution Verification (GitHub Actions `windows-latest`, Run [`48102485066`](https://github.com/rsjaiswal181/Craftpad-Design/actions/runs/48102485066))
- **Verified Automatically in `Build Windows Installer (.exe)` job:**
  - `npm run package:win` built `craftPadDesign-Windows-Setup.exe` via NSIS.
  - Silent install (`craftPadDesign-Windows-Setup.exe /S`) exited `0`.
  - Verified installed binary `C:\Program Files\craftPadDesign\craftPadDesign.exe`, uninstaller `Uninstall craftPadDesign.exe`, Start Menu shortcut, and Public Desktop shortcut exist.
  - Launched `craftPadDesign.exe` directly and verified it remained healthy for >4s without premature crash.
- **Needs Dedicated Windows Interactive Testing:** Interactive UI wizard clicks, `.craftpad` file double-click association, GUI SVG/PNG save dialogs, and interactive uninstaller user-data preservation confirmation (`~/.craftpaddesign` / `AppData` preservation is architectural; uninstall UI script removes only `$INSTDIR`).
