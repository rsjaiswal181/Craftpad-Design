# Changelog

All notable changes to **craftPadDesign** are documented in this file.

## [1.0.4] — 2026-12-09

### Fixed (Login Banner & Desktop Verification)
- **Login & Dashboard Banner Cropping (`LoginScreen.tsx`, `WorkspaceHub.tsx`, `tokens.css`):** Fixed excessive zoom/edge clipping on `/brand/banner.jpg` (`1024×682`, `3:2` landscape) caused by `object-fit: cover` inside a tall portrait split container (`minBlockSize: 320` stretching to form height `~620px`). Replaced with `.login-card` / `.login-showcase` / `.login-banner-frame` (`aspect-ratio: 1024 / 682`, `object-fit: contain`, crisp `@media (max-width: 780px)` stack breakpoint, and seamless dark studio palette) so 100% of the logo, tagline (`Design. Create. Collaborate.`), and artwork display uncropped across desktop and resized Electron windows.
- **macOS Universal DMG & Public Release (`v1.0.4`):** Built fresh universal `.dmg` locally (`199,846,761` bytes, CRC32 `$0E372816` VALID), installed cleanly into `/Applications/craftPadDesign.app`, verified `codesign --verify --deep --strict`, and published `v1.0.4` on GitHub Releases (`craftPadDesign-macOS.dmg` `228,322,692` bytes, SHA256 `b99c1b2457c289cd36abd3411847c2766cdde6c76f77a9ba4dd14d5b95e5b6a7`, CRC32 `$BE0816AB` VALID; `craftPadDesign-Windows-Setup.exe` `162,379,530` bytes).

### Added
- **Editor & Design Engine**:
  - Vector & CSG geometry: draggable cubic Bézier `cp1`/`cp2` handles on Pen (`P`), Vector Node Edit Mode (anchor & handle dragging + Smooth Curve), and real polygon/curve Boolean operations (`Union`, `Subtract`, `Intersect`, `Exclude`) via `client/src/engine/boolean.ts` synced atomically (`replace_nodes_with`).
  - Persistent Page Guides (`set_page_guides`) via Rulers & Inspector with custom-guide snapping (`computeSnapGuides`).
  - Recursive Component descendant propagation (`sourceNodeId`) updating child layers across instances while preserving `overriddenFields`.
  - Collaboration conflict resilience: `offlineQueueRef` + `online`/`offline` listeners with idempotent server `recentOps` `opId` deduplication (`server/src/collab.ts`).
  - Phase 2 regression suite (`tests/e2e/browser/regression-phase2.spec.ts`), upgraded CI actions (`checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`, `codeql-action@v4`), and updated QA docs (`QA_TEST_RESULTS.md`, `FIGMA_FEATURE_PARITY_MATRIX.md`, `BUGS_AND_FIXES.md`, `FEATURE_IMPLEMENTATION_ROADMAP.md`, `RELEASE_READINESS.md`).
  - New shape tools and properties: Arrow (`Shift+L`), Polygon (`Shift+Y`), Star (`Shift+S`), Pen (`P`), Pencil (`Shift+P`), and Image placement (`⌘⇧K` / base64 PNG/JPEG/WebP data URLs validated by `sanitizeImageDataUrl`).
  - Canvas workspace utilities: toggleable Dot/Pixel Grid (`⌘'`) and Rulers (`Shift+R`), canvas right-click context menu, bottom status bar, and real viewport-fitted Zoom to Fit (`Shift+1`) and Zoom to Selection (`Shift+2`).
  - Layer & Hierarchy controls: LeftSidebar search filter, inline double-click layer renaming, z-order reordering (`reorder_layer`), Group (`⌘G`) / Ungroup (`⌘⇧G`), multi-select Align & Distribute, Flip H/V (`flipX`/`flipY`), and Arrow-key nudging (`1px` / `Shift+Arrow` `10px`).
  - Typography & Auto Layout parity: `fontFamily`, `letterSpacing`, `textDecoration` (`underline` / `line-through`), full `paddingTop`/`Right`/`Bottom`/`Left`, `primaryAxisAlign` (`space-between`), `counterAxisAlign`, and per-child `sizingHorizontal`/`sizingVertical` (`fixed` | `hug` | `fill`).
  - Design Systems & Versioning: recursive multi-child component instantiation (`cloneInstanceTree`), live master-to-instance property propagation preserving per-instance overrides, Detach Instance (`detach_instance`), and interactive local Version History save/restore modal.
  - Prototyping & Exports: `on-hover` trigger, `overlay` action, `dissolve` and `slide-left` transitions in `PrototypePlayer`, dynamic bounding-box PNG export (`renderPageToOffscreenCanvas`), SVG export with extended shapes/text styles, and standalone `%PDF-1.4` export (`exportCanvasToPdfBytes`).
- **Multiplayer Sync & Testing**:
  - Added `replace_document` / `document_replaced` WebSocket sync protocol so Undo/Redo and Version Restore sync live across peers, plus exponential-backoff WebSocket auto-reconnect (`500ms`–`5s`).
  - Added end-to-end Playwright suite `tests/e2e/browser/journeys-t1-t10.spec.ts` (`TEST 1`–`TEST 10`) and expanded unit tests in `client/src/engine/__tests__/ops-and-presets.test.ts`.
  - Added parity & QA audit documentation: `docs/EDITOR_TEST_CASES.md`, `docs/EDITOR_TEST_RESULTS.md`, `docs/FIGMA_FEATURE_PARITY_MATRIX.md`, `docs/BUGS_AND_FIXES.md`, `docs/FEATURE_IMPLEMENTATION_ROADMAP.md`, and `docs/RELEASE_READINESS.md`.
- Standard MIT `LICENSE` and comprehensive `THIRD_PARTY_NOTICES.md` dependency/asset attribution inventory.
- Open-source community and governance documentation: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, and GitHub issue/PR templates (`.github/ISSUE_TEMPLATE/`, `.github/PULL_REQUEST_TEMPLATE.md`).
- Full modular documentation tree under `docs/` covering getting started, installation, user guide, design tools, keyboard shortcuts, architecture, API & WebSocket contract, deployment + Cloud Readiness review, troubleshooting, and security.
- Real application screenshots captured from the live studio under `docs/assets/screenshots/`.
- Automated GitHub Actions pipelines: PR verification (`.github/workflows/ci.yml`) and security scanning with CodeQL, `npm audit`, and secret scanning (`.github/workflows/security.yml`).
- Workspace `npm run lint` (`scripts/lint.mjs`) and `npm run typecheck` scripts.

### Fixed
- **BUG-01**: Serialized per-project disk writes in `server/src/store.ts` with monotonic `tempSeq` filenames, `150ms` coalesced flushes, and `flushAll()` shutdown hook to eliminate `ENOENT` rename races.
- **BUG-02**: Replaced full-document `structuredClone(doc)` per op in `shared/src/ops.ts` with structural shallow copying (`cloneDocShallow`) to keep 1,000+ node edits responsive.
- **BUG-03**: Passed custom blank project title through `POST /api/projects` to `createEmptyDocument(id, finalName)` in `server/src/app.ts`.
- **BUG-04**: Pushed Undo snapshots on canvas drag/resize `pointerUp` in `client/src/components/DesignCanvas.tsx` and synced `undo()`/`redo()` across WebSocket peers.
- **BUG-05**: Focused inline text input cleanly after `placing_text` `pointerUp` in `client/src/components/DesignCanvas.tsx`.
- **BUG-06**: Computed dynamic bounding-box dimensions in `renderPageToOffscreenCanvas` so PNG exports capture full artboards outside the fixed origin.
- **BUG-07**: Added instance cloning (`cloneInstanceTree`) and live master-to-instance propagation in `client/src/state/useDesignStore.ts`.
- **BUG-08**: Implemented full `Hug Contents`, `Fill Container`, and `space-between` layout measurement in `client/src/engine/geometry.ts`.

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
