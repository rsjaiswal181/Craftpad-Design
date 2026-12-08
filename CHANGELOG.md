# Changelog

All notable changes to **craftPadDesign** are documented in this file.

## [Unreleased]

### Added
- Standard MIT `LICENSE` and comprehensive `THIRD_PARTY_NOTICES.md` dependency/asset attribution inventory.
- Open-source community and governance documentation: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, and GitHub issue/PR templates (`.github/ISSUE_TEMPLATE/`, `.github/PULL_REQUEST_TEMPLATE.md`).
- Full modular documentation tree under `docs/` covering getting started, installation, user guide, design tools, keyboard shortcuts, architecture, API & WebSocket contract, deployment + Cloud Readiness review, troubleshooting, and security.
- Real application screenshots captured from the live studio under `docs/assets/screenshots/`.
- Automated GitHub Actions pipelines: PR verification (`.github/workflows/ci.yml`) and security scanning with CodeQL, `npm audit`, and secret scanning (`.github/workflows/security.yml`).
- Workspace `npm run lint` (`scripts/lint.mjs`) and `npm run typecheck` scripts.

### Security
- Rejected URL query-string WebSocket auth (`?token=`) in `server/src/collab.ts` so credentials never travel in URL logs; added regression assertions in `server/src/__tests__/security.test.ts`.
- Added strict per-entry validation for imported `.craftpad` `components` maps in `shared/src/validation.ts`.
- Added `X-DNS-Prefetch-Control`, `Permissions-Policy`, and conditional `; Secure` session cookies when served over TLS in `server/src/app.ts`.
- Hardened finite numeric stroke-width rendering in `client/src/engine/export.ts`.

## [1.0.3] — 2026-12-08

### Fixed
- Resolved `@craftpad/server` entry path using `createRequire(__filename).resolve(...)` + `pathToFileURL()` in `desktop/src/main.ts` so launching `craftPadDesign.app` from Finder (`cwd: "/"`) reliably starts the embedded collaboration server.
- Included runtime `dependencies` in `desktop/scripts/stage-app.mjs` and set `prune: false` in `package-mac.mjs` / `package-win.mjs` so `@craftpad/server` runtime dependencies (`express`, `cors`, `ws`) remain bundled inside `app.asar`.
- Disabled `EnableCookieEncryption` fuse on macOS builds so unsigned/ad-hoc signed `craftPadDesign.app` launches cleanly without Keychain prompts, and re-signed the bundle after flipping fuses (`codesign --force --deep --sign -`).
- Used `verbatimSymlinks: true` when copying universal `.app` bundles and enforced a symlink & `codesign --verify --deep --strict` CI check in `.github/workflows/release.yml`.

## [1.0.2] — 2026-12-08

### Fixed
- Updated desktop branding, release workflows, NSIS installer packaging, and user guide documentation (`USER_GUIDE.md`).

## [1.0.1] — 2026-12-08

### Added
- Initial public release of **craftPadDesign** (*Design. Create. Collaborate.*) with infinite canvas editor, starter templates (`SaaS Landing & Pricing Flow`, `Mobile Wallet App`, `Blank Design File`), reusable components & instances, auto-layout frames, interactive Prototype Player, WebSocket collaboration rooms & live cursors, CSS Inspect, SVG/PNG/`.craftpad` exports, and GitHub Releases CI workflow building `craftPadDesign-macOS.dmg` and `craftPadDesign-Windows-Setup.exe`.
