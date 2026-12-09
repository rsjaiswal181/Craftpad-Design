# Release Audit & Roadmap

## 1. Historical Release Verification (`v1.0.1` – `v1.0.3`)

Every release below is preserved intact on [GitHub Releases](https://github.com/rsjaiswal181/Craftpad-Design/releases) (no tags deleted or overwritten).

| Release | Verified Assets | File Sizes | Key Status & Findings |
| :--- | :--- | :--- | :--- |
| [`v1.0.1`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.1) | `craftPadDesign-macOS.dmg`<br>`craftPadDesign-Windows-Setup.exe` | `197,746,410` B<br>`124,180,096` B | Initial release. Built and attached both platform installers cleanly; pre-dated desktop packaging fixes (`createRequire` path resolution and macOS `EnableCookieEncryption: false`). |
| [`v1.0.2`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.2) | `craftPadDesign-macOS.dmg`<br>`craftPadDesign-Windows-Setup.exe` | `227,582,649` B<br>`161,652,454` B | Upgraded Electron packaging metadata, branding, and `USER_GUIDE.md`; macOS `EnableCookieEncryption` was still enabled before `v1.0.3`. |
| [`v1.0.3`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.3) | `craftPadDesign-macOS.dmg`<br>`craftPadDesign-Windows-Setup.exe` | `228,300,187` B<br>`162,354,626` B | Fixed Finder launch cwd (`createRequire`), bundled server dependencies cleanly, disabled macOS `EnableCookieEncryption` fuse to remove Keychain prompt, added `codesign --verify --deep --strict` + relative-symlink CI checks. Verified live on macOS (`/Applications/craftPadDesign.app`). |
| [`v1.0.4`](https://github.com/rsjaiswal181/Craftpad-Design/releases/tag/v1.0.4) | `craftPadDesign-macOS.dmg`<br>`craftPadDesign-Windows-Setup.exe` | `228,322,692` B<br>`162,379,530` B | **Current recommended release.** Fixes LoginScreen & WorkspaceHub `/brand/banner.jpg` aspect-ratio cropping (`object-fit: contain`, `1024/682`), ships Bézier pen & vector editing, Boolean CSG ops, Rulers/Guides, offline WS op queue convergence, PDF export, and Node 24/CodeQL v4 CI workflows. Verified live DMG download (`CRC32 $BE0816AB`, SHA256 `b99c1b...`). |

### Installation & Integrity Verification Summary
- **macOS (`craftPadDesign-macOS.dmg`):** Verified universal `x86_64` + `arm64` Mach-O slices, `hdiutil verify` CRC validity, `codesign --verify --deep --strict`, zero absolute symlinks, and prompt-free Finder launch in `v1.0.3`.
- **Windows (`craftPadDesign-Windows-Setup.exe`):** Verified via GitHub Actions `windows-latest` silent install (`/S`), executable presence (`craftPadDesign.exe`), Start Menu & Desktop shortcuts, uninstaller generation (`Uninstall craftPadDesign.exe`), and process launch check.
- **Version Consistency:** Root `package.json`, `desktop/package.json`, `desktop/scripts/installer.nsi`, and `README.md` align on `v1.0.3` / `1.0.3` until the next tagged release.

## 2. Roadmap (`v1.0.4` & Beyond)

### Near-Term Patch (`v1.0.4` — Security & Open-Source Hardening)
- Ship the security hardenings already merged on `main` (strict `components` schema validation, removal of WebSocket `?token=` query auth, extra HTTP security headers, numeric SVG attribute sanitization).
- Enable PR CI (`.github/workflows/ci.yml`) and automated Security Scanning (`.github/workflows/security.yml` with CodeQL + `npm audit` + secret checks).
- Bundle Linux `.AppImage` / `.deb` build target in `.github/workflows/release.yml`.

### Mid-Term Milestones (`v1.1.x`)
- Apple Developer ID signing + notarization and Windows Authenticode signing once release certificates are provisioned in GitHub Secrets.
- Real-time CRDT / fractional-index layer conflict resolution, Bezier curve handles for vector paths, and local image fill uploads.

### Long-Term Cloud SaaS (`v2.0`)
- Follow [Cloud Readiness Review](cloud-readiness.md): PostgreSQL persistence, OIDC SSO, organization workspaces, document RBAC, and version history snapshots while keeping local Desktop mode 100% functional offline.
