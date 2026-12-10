# Free Open-Source macOS Distribution Report (`craftPadDesign`)

- **Repository:** `https://github.com/rsjaiswal181/Craftpad-Design`
- **Previous Release Preserved:** `v1.2.1` (tags and existing assets remain untouched)
- **Target Release Version:** `v1.2.2` (`@craftpad/desktop 1.2.2`, Electron `45.6.1`)
- **Report Scope:** Free macOS distribution build, packaging, documentation, CI workflow updates, and release readiness QA verification

---

## 1. Build Configuration

- **Framework:** Electron `45.6.1` packaged cleanly with `@electron/packager` (`^20.3.1`) via [desktop/scripts/package-mac.mjs](../../desktop/scripts/package-mac.mjs) and [desktop/scripts/stage-app.mjs](../../desktop/scripts/stage-app.mjs).
- **Bundle Identifier:** `com.craftpad.design`
- **Minimum macOS (`LSMinimumSystemVersion`):** `13.0` (macOS Ventura or newer)
- **Hardening Fuses (`@electron/fuses` `^2.1.3`):**
  - `RunAsNode`: `false`
  - `EnableCookieEncryption`: `false` *(prevents first-launch macOS Keychain prompts)*
  - `EnableNodeOptionsEnvironmentVariable`: `false`
  - `EnableNodeCliInspectArguments`: `false`
  - `OnlyLoadAppFromAsar`: `true`
- **No Paid Dependencies:** Requires zero Apple Developer certificates, zero Apple ID credentials, and zero notarization API keys. Does not modify Windows NSIS packaging (`package-win.mjs`, `installer.nsi`).

---

## 2. Signing & Notarization Status

| Property | Status | Verification Evidence |
| :--- | :--- | :--- |
| **Apple Developer ID Signature** | **None** | `TeamIdentifier=not set` (`codesign -dvvv`) |
| **Apple Notarization** | **Not Notarized** | Distributed cleanly as an open-source un-notarized community build |
| **Gatekeeper Policy Assessment** | **Rejected (`spctl`)** | `spctl --assess --type exec` returns `rejected` for downloaded quarantined builds (expected without Developer ID + notarization) |
| **Ad-hoc Signature (`--sign -`)** | **Present & Valid** | `codesign --force --deep --sign -` applied after fuse flipping; `codesign --verify --deep --strict` **PASS** (required for Apple Silicon execution) |
| **Custom Entitlements** | **None Required** | `codesign -d --entitlements :-` confirms no custom entitlements plist needed |

**Clear Distinction:**
- **Unsigned** bundles fail with `SIGKILL` (`Code Signature Invalid`) on Apple Silicon Macs.
- **Ad-hoc signed** builds (`craftPadDesign`) preserve bundle/ASAR integrity and execute cleanly on Apple Silicon & Intel once approved via macOS per-app settings.
- **Developer ID + Notarized** builds bypass the first-launch warning automatically (requires a paid \$99/year Apple Developer Program account).

---

## 3. Supported Architectures & Artifacts Generated

| Artifact Path (relative to repo root) | Byte Size | SHA-256 Checksum (Local Gate Rebuild) | Notes |
| :--- | :---: | :--- | :--- |
| `desktop/release/craftPadDesign-macOS.dmg` | `232,127,896` | `7f43c32fd0dd13950236e077a4b8472531b231fa3f828d4116d9190011e127dc` | Compressed `UDZO` image (`craftPadDesign.app`, `/Applications` symlink, DMG background) |
| `desktop/release/craftPadDesign-macOS.zip` | `232,344,498` | `b5e80b733113c06b3f571d26941b7d46b356705481f59ff08f58f2fd1e2316ed` | Created via `ditto -c -k --sequesterRsrc --keepParent` preserving bundle permissions & symlinks |
| `desktop/release/craftPadDesign-macOS.dmg.sha256` | `91` | — | `shasum -a 256 -c` compatible file |
| `desktop/release/craftPadDesign-macOS.zip.sha256` | `91` | — | `shasum -a 256 -c` compatible file |
| `desktop/release/SHA256SUMS-macOS.txt` | `182` | — | Combined SHA-256 verification manifest |

- **Architectures Verified (`file`):** `Mach-O universal binary with 2 architectures: [x86_64:Mach-O 64-bit executable x86_64] [arm64:Mach-O 64-bit executable arm64]`.
- **Intel Mac Notice:** Intel `x86_64` slice is present and verified structurally inside the Universal Mach-O binary; live execution was tested on this Apple Silicon (`arm64`) Mac, while native Intel hardware boot is **NOT_TESTED**.

---

## 4. Safe Installation Workflow

Documented thoroughly in [docs/MACOS-INSTALLATION.md](../../docs/MACOS-INSTALLATION.md) and linked from [README.md](../../README.md) and [docs/installation/README.md](../../docs/installation/README.md):
- Instructs users to download only from `https://github.com/rsjaiswal181/Craftpad-Design/releases`.
- Documents `shasum -a 256 -c` checksum validation prior to opening.
- Explains DMG and ZIP installation into `/Applications`.
- Documents Apple's per-app approval flow cleanly without disabling Gatekeeper globally:
  - **macOS 15 Sequoia+:** Click **Done** → **System Settings → Privacy & Security → Open Anyway**.
  - **macOS 13–14 (when available):** Finder **Control-click `craftPadDesign.app` → Open → Open**.

---

## 5. Quality Assurance Results

| Check | Status | Details & Evidence |
| :--- | :--- | :--- |
| Local `package:mac` Universal Build | **PASS** | Produced DMG (`232,127,896` B), ZIP (`232,344,498` B), `.sha256`, `SHA256SUMS-macOS.txt` with zero Apple creds |
| DMG Integrity & Mount | **PASS** | `hdiutil verify` CRC32 `$CDD0AFCC` **VALID**; mounted read-only; verified `.app`, `/Applications` symlink, `.background/dmg-background.png`, zero absolute symlinks |
| ZIP Extraction & Permissions | **PASS** | `ditto -x -k` extracted cleanly; `Contents/MacOS/craftPadDesign` mode `755`; `codesign --verify --deep --strict` **PASS** |
| SHA-256 Verification | **PASS** | `shasum -a 256 -c SHA256SUMS-macOS.txt` returned `craftPadDesign-macOS.dmg: OK` & `craftPadDesign-macOS.zip: OK` |
| Packaged App Launch, Save & Reopen | **PASS** | Launched extracted `craftPadDesign.app` in isolated `CRAFTPAD_USER_DATA_DIR`, created project `v122 Gate Project`, drew `Rectangle`, persisted JSON to disk, restarted app on fresh ephemeral port (`51028` → `51036`), reopened & verified layer (`reopened: 1`) |
| GitHub Release Workflow YAML | **PASS** | Validated `.github/workflows/release.yml` via Ruby YAML parser (`jobs: test, build-macos, build-windows, release`); Windows build untouched |
| Separate Clean Mac Testing | **NOT_TESTED** | Validated on primary Apple Silicon Mac workstation; second clean/quarantined Mac not available in automated environment |
| Intel `x86_64` Runtime Launch | **NOT_TESTED** | `x86_64` binary slice verified in Mach-O Universal binary; physical Intel Mac execution requires external host |

---

## 6. Security Limitations & Release Notes

1. **First-Launch Quarantine Warning Remains Expected:** Browser downloads on external Macs (especially macOS 15 Sequoia+) will display Gatekeeper's unidentified-developer warning until Apple Developer ID signing and notarization are added. Clear guidance in [docs/MACOS-INSTALLATION.md](../../docs/MACOS-INSTALLATION.md) documents safe per-app approval at zero cost.
2. **Release `v1.2.1` Preserved:** Existing `v1.2.1` release assets and tags remain untouched; free DMG + ZIP + SHA-256 macOS packaging ships via `v1.2.2`.
3. **Future Enhancements:** Optionally verify downloading the published `v1.2.2` DMG/ZIP on a separate clean Mac running macOS 15+ and on physical Intel `x86_64` hardware, or add paid Apple Developer ID notarization later if eliminating the first-launch approval step becomes desired.
