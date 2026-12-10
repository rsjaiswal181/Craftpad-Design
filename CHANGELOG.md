# Changelog

All notable changes to **craftPadDesign** are documented in this file.

## [1.2.2] — 2026-12-10

### Added & Changed (`v1.2.2` — Free Open-Source macOS Distribution & Readme Polish)
- **macOS DMG + ZIP Dual Packaging (`desktop/scripts/package-mac.mjs`):** Preserves Universal (`arm64` + `x86_64`, macOS `13.0+`) `@electron/packager` builds with ad-hoc signing (`codesign --force --deep --sign -`) and `@electron/fuses`, verifies `0755` executable permissions and relative symlinks, packages `craftPadDesign-macOS.zip` via Apple `ditto`, and generates `SHA256SUMS-macOS.txt` + `.sha256` checksum files without requiring paid Apple Developer credentials.
- **Safe macOS Installation Documentation ([docs/MACOS-INSTALLATION.md](docs/MACOS-INSTALLATION.md)):** Added dedicated guide covering SHA-256 verification, DMG/ZIP installation, honest unsigned/ad-hoc/Developer ID signing distinctions, macOS 15 Sequoia+ **Done → System Settings → Privacy & Security → Open Anyway**, and earlier macOS **Control-click → Open** without disabling Gatekeeper.
- **GitHub Release Pipeline (`.github/workflows/release.yml`):** Uploads `craftPadDesign-macOS.dmg`, `craftPadDesign-macOS.zip`, `SHA256SUMS-macOS.txt`, individual `.sha256` files, and `craftPadDesign-Windows-Setup.exe` cleanly while preserving existing Windows packaging unchanged.
- **GitHub Dark-Mode Logo Visibility (`README.md`):** Added `docs/assets/logo-horizontal-dark.png` using `<picture media="(prefers-color-scheme: dark)">` so dark navy `craftPad` branding stays legible in GitHub Dark Mode.
- **Monorepo Version Alignment:** Aligned all workspace packages (`1.2.2`), `@craftpad/mcp` server version, and distribution links across docs.

## [1.2.1] — 2026-12-09

### Fixed (`v1.2.1` — Release Stabilization & Codegen Fidelity)
- **Design-to-Code Visual Fidelity (`shared/src/codegen/ir.ts`, `webAdapters.ts`):** Added `box-sizing: border-box` on generated web layers, fixed translucent fill/gradient opacity output (`rgba(...)`), added white typography / flex centering / border resets for interactive `<button>` controls, and kept childless shape buttons free of invented text.
- **Inline Vector `<svg>` Codegen (`shared/src/svg.ts`, `webAdapters.ts`):** Emits real JSX- and HTML-safe inline `<svg>` elements (`<path>`, `<polygon>`, `<line>`, `<polyline>`) directly for `path`, `polygon`, `star`, `line`, and `arrow` nodes, eliminating spurious rectangular background/border CSS boxes on vectors and deduplicating geometry helpers (`getPolygonVertices`, `getStarVertices`, `contourToSvgD`).
- **Dev Mode `px`/`rem` CSS Snippet Sync (`DevInspectPanel.tsx`, `exportNodeToCss`):** Switching the Dev Mode `Inspect Unit` selector (`px`, `rem`, `%`) now updates both the live `CSS Properties` code snippet and **Copy CSS** clipboard output without mutating design coordinates.
- **Monorepo Version Alignment:** Aligned internal packages (`@craftpad/shared`, `@craftpad/server`, `@craftpad/client`, `@craftpad/desktop`, `@craftpad/mcp`, `craftpad-figma-bridge`) and root `package.json` uniformly to `1.2.1`.

## [1.2.0] — 2026-12-09

### Added (`v1.2.0` — Figma Migration, Dev Mode, Design-to-Code & MCP Platform)
- **Batch 1 (`640e8b8`) — Audit & Architecture Specs:** Added `V1_2_PRODUCT_ROADMAP.md`, `V1_2_FEATURE_PARITY_MATRIX.md`, `FIGMA_IMPORT_ARCHITECTURE.md`, `DEVELOPER_MODE_ARCHITECTURE.md`, and `MCP_SERVER_ARCHITECTURE.md`.
- **Batch 2 (`0801ddf`) — Editor UX & Interaction Upgrades:** Added `Section` containers (`Shift+X`), LeftSidebar tree expand/collapse chevrons, drag-and-drop layer reparenting, layer context menu, multi-selection outer bounding box, Tidy Up spacing reflow, Image Crop bounds, resizable sidebars, Canvas Minimap HUD, and accessible toolbar tooltips.
- **Batch 3 (`a206fe2`) — Developer Mode & Visual Inspect:** Added `Shift+D` TopBar **Dev Mode** toggle locking accidental canvas edits, hover pixel distance calipers, non-mutating `px`/`rem`/`%` unit switcher, interactive Visual Box Model, 7 structured inspect cards, 5-stage `devStatus` workflow, saved version checkpoint property diff, Focus View isolation, and sandboxed Component Playground.
- **Batch 4 (`181a3e5`) — 15-Target Design-to-Code Engine (`shared/src/codegen/`):** Built semantic AST/emitter supporting `HTML/CSS`, `Vanilla JS`, `React`, `React+TS`, `Next.js`, `Vue 3`, `Nuxt 3`, `Angular`, `Svelte`, `Tailwind CSS`, `React Native`, `React Native+TS`, `Flutter/Dart`, `SwiftUI`, and `Jetpack Compose`, pure PKZIP archive generator (`buildZipArchive`), interactive `CodegenPanel.tsx` file tree, HTML preview, and TypeScript compilation verification (`codegen.test.ts`).
- **Batch 5 (`c25e7cb`) — Figma API Proxy, SVG Parser & Import Quality Report:** Added `shared/src/import/{figmaMapper,svgParser}.ts`, SSRF-safe server Figma REST API v1 proxy (`server/src/figma.ts`, `POST /api/import/figma`, `POST /api/import/figma/retry-assets`, `POST /api/import/interchange`), `ImportModal.tsx` dashboard supporting `.craftpad.json`, SVG, PNG/JPG, and PDF imports, plus persisted `ImportQualityReport` diagnostics and failed-asset retry.
- **Batch 6 (`906e3c4`) — Figma Clipboard Parser & Bridge Plugin:** Added canvas `paste` event reconstruction (`client/src/engine/clipboardParser.ts`) turning Figma HTML+SVG, raw SVG, and `.craftpad.json` payloads into editable native nodes (with honest raster-only fallback banners), plus standalone `figma-plugin/` project (`manifest.json`, `extractor.ts`, `ui.html`).
- **Batch 7 (`9aea182`) — `craftpad-mcp` Server & Security (`packages/craftpad-mcp/`):** Built independent `@craftpad/mcp` package using `@modelcontextprotocol/sdk` (`stdio` + Bearer-authenticated Streamable HTTP transports, `timingSafeEqual` token check, sliding-window rate limiter, `realpath` traversal containment, strict read-only default + `CRAFTPAD_MCP_ALLOW_WRITE` + `explicitApproval`, 30+ Document/Inspection/Asset/Codegen/Code Connect/Write tools, `craftpad://` resources, and 9 reusable prompts).
- **Batch 8 (`b714c7b`) — Extended Variables & Code Connect:** Added `spacing`, `radius`, `shadow`, `typography` variable types, cycle-guarded `aliasOfVarId` aliases, component library publish toggle & instance usage counters, Code Connect component mapping editor (`DevInspectPanel`), and live import/tag synthesis inside Web & React Native Codegen + MCP tools.
- **Batch 9 (`be99ced`) — Multi-Scale Exports & Developer Handoff Package:** Added `@1x/@2x/@3x` PNG, JPEG (`JPG`), Batch Frames ZIP, Design Tokens JSON, Component Markdown docs, and full `buildDeveloperHandoffZip` ZIP bundles (`client/src/engine/handoffPackage.ts`).
- **Batch 10 — Security Audit & Guides:** Upgraded `zod` to `^4.6.7` resolving `GHSA-mrhx-c7xc-m3w5` (`npm audit --audit-level=high` reported 0 vulnerabilities), authored v1.2 user/developer guides, updated parity matrices, and verified full browser + Electron QA suite.

## [1.1.0] — 2026-12-09

### Added (`v1.1.0` Professional Design Workflow)
- **P0 — Editor Reliability (`825a19c`):**
  - Rotated AABB geometry (`getAbsoluteBounds(..., includeRotation)`), rotated hit-testing (`hitTestPage`), live top rotation handle dragging with `Shift` 15° snapping, and edge/guide resize snapping (`computeResizeSnap`).
  - Page lifecycle controls: inline Page double-click rename (`rename_page`) and `delete_page` (safely cascading node/component/comment cleanup while preventing deletion of the last page).
  - 450 ms keystroke burst Undo coalescing (`updateNode(..., coalesceKey)`) and removal of redundant `structuredClone` allocations on `ProjectStore` (`server/src/store.ts`).
- **P1 — Design Systems, Styles & Variables (`886fc60`):**
  - Reusable **Design Styles** (`color`, `text`, `effect`, `grid`) and **Variable Collections** with multi-mode switching (e.g. `Light` / `Dark`) + live `syncAllBoundTokens` propagation across canvas, SVG, and CSS exports.
  - Per-frame **Layout Grids** (`columns` / `rows` / `grid`) rendered live on Canvas (`renderer.ts`) and configurable via `RightInspector`.
  - **Component Variants & Properties:** Variant Group + Variant Name metadata, exposed Boolean (`visible`) and Text (`characters`) component properties (`update_component_def`, `set_instance_prop`), and non-destructive `Swap Instance` (`swap_instance`) preserving local overrides and position.
  - Dedicated **Tokens** tab in `LeftSidebar` (`Tokens`) and style/variable pickers in `RightInspector`.
- **P2 — Advanced Auto Layout (`b56cf34`):**
  - Added `'grid'` Auto Layout (`gridColumns`, `gridColumnGap`), `layoutWrap: 'wrap'` multi-line row/column packing, individual 4-side padding controls, `layoutPositioning: 'absolute'` flow exclusion, `minWidth` / `maxWidth` / `minHeight` / `maxHeight` clamping, main-axis `fill` distribution, **bottom-up recursive nested reflow** (`computeRecursiveAutoLayoutPatches`), and freeform frame **Responsive Constraints** (`min`, `max`, `center`, `stretch`, `scale`).
- **P3 — Interactive Prototyping Engine (`b97e042`):**
  - Extended `PrototypeInteraction` with `on-drag` and `on-key` (`keyTrigger`) triggers, `set-variable` actions, conditional checks (`conditionVarId` / `conditionValue`), configurable `durationMs` + `easing` (`ease-out`, `ease-in-out`, `linear`, `spring`), and **Smart Animate** shared-layer tweening.
  - Added named Prototype Flow entry points (`prototypeFlowName`) with flow switcher, frame `overflowScroll` (`vertical`, `horizontal`, `both`), and Phone / Tablet / Browser **Device Bezels** inside `PrototypePlayer`.
- **P4 — Developer Handoff & Product Experience (`cb236eb`, `48c296e`):**
  - Upgraded `exportNodeToCss(node, doc)` with full typography, rotation, dashed stroke, variable/style token comments, Flex wrap/alignment, and CSS Grid codegen; added single-node SVG inspector (`exportNodeToSvg`), parent edge spacing offsets (`T/R/B/L`), Selected Asset `@1x PNG` / `@2x PNG` / `SVG` / `PDF` downloads, and persistent `devStatus` + `devNote` engineering annotations.
  - Added **Design System Starter** (`design-system-starter`) template, Workspace Recent Projects search filter, empty-state guidance, and in-app **Keyboard Shortcuts** dialog (`Command Palette` & status bar button).
- **Automated Test Expansion:** Expanded to **18** Vitest client unit tests, **10** Vitest server integration/security tests, and **15** Playwright Browser + Electron E2E journeys (`P1-DS-01`, `P2-AL-01`, `P3-PROTO-01`, `P4-HANDOFF-01`, `UX-01`, plus backward-compatibility validation for `v1.0.x` `.craftpad` documents).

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
