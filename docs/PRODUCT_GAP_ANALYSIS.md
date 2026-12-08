# craftPadDesign — Product Gap Analysis (`v1.0.3` / `main`)

This audit inspects actual source code across `client/`, `server/`, `desktop/`, `shared/`, `scripts/`, and `.github/`, combined with live execution checks against the `v1.0.3` installers and dev builds. No README claims are treated as proof of implementation.

## 1. Executive Summary

**craftPadDesign** has a working end-to-end foundation: React 19 + HTML5 2D Canvas studio (`@craftpad/client`), shared scene-graph schema and operation engine (`@craftpad/shared`), Express 5 + `ws` collaboration hub with atomic JSON persistence (`@craftpad/server`), and a multi-tab sandboxed Electron shell (`@craftpad/desktop`) with GitHub Actions CI/CD building universal macOS `.dmg` and Windows NSIS `.exe` packages.

However, significant functional gaps remain between the current `v1.0.3` editor engine and Figma-class workflows:
- Several model fields defined in `shared/src/types.ts` (such as `paddingTop/Right/Bottom/Left`, `primaryAxisAlign`, `overlay`, `while-pressing`/`on-hover` runtime, and `group` nodes) lack full UI or runtime execution.
- High-frequency pointer drags (`moving` / `resizing`) send WebSocket + JSON disk rewrites on every `pointermove` without recording undo snapshots on `pointerup`, while `applyOperation()` performs a full `structuredClone(doc)` per op (`1.835 ms` per op at `1,000` nodes).
- Vector paths support straight polylines only (no Bezier handles, post-creation anchor editing, Boolean ops, Polygon, Star, or Pencil).

## 2. Module-by-Module Audit

### A. `@craftpad/shared` (`shared/src/`)
- **Implemented (`WORKING`):** Core scene graph (`DesignDocument`, `DesignPage`, `DesignNode`), `applyOperation` deterministic reducer (`ops.ts`), strict validation & sanitizer (`validation.ts` — `isSafeIdentifier`, `sanitizeColor`, `stripUnsafeKeys`, bounded node/page/component caps), device presets & 3 starter templates (`presets.ts`).
- **Gaps & Debt:**
  - `applyOperation()` calls `structuredClone(doc)` on every mutation (`ops.ts:4,19`), creating `O(N)` memory churn per drag/drag-move tick.
  - `validateDesignDocument()` allows `padding*` and `primaryAxisAlign`/`counterAxisAlign` on types, while `sanitizeNodePatch()` does not expose patch sanitizers for padding/alignment/constraints/fontFamily/letterSpacing/textDecoration.
  - No CRDT / OT conflict merging (`baseVersion` in `CollabClientMessage` is unused).

### B. `@craftpad/server` (`server/src/`)
- **Implemented (`WORKING`):** Express 5 REST API (`app.ts`), HMAC-SHA256 cookie + CSRF auth (`auth.ts`), strict CORS + security response headers + per-IP rate limiting, WebSocket room hub (`collab.ts` with Origin check, 1 MB cap, 120 msg/s rate limit, query `?token=` rejection), atomic `0o600` temp-file + `rename()` disk store (`store.ts`).
- **Partial / Debt:**
  - `ProjectStore.applyOp()` (`store.ts:144-151`) clones and rewrites the full JSON project file on every single WebSocket `op` (instead of debounced dirty flushing or an append-only op journal).
  - No server-side workspace isolation or per-document ACLs (`owner` / `editor` / `viewer`).
  - No uploaded raster image/asset storage endpoint or version history snapshots API.

### C. `@craftpad/client` (`client/src/`)
- **Canvas & Interaction (`WORKING` / `PARTIALLY WORKING`):**
  - **Working:** Infinite pan (`Space+Drag`, wheel, Hand `H`), cursor-anchored zoom (`⌘/Ctrl+Scroll`), select/multi-select (`Shift+Click`), marquee selection, 8 resize handles, snap guides (`computeSnapGuides`), solid & linear-gradient fills, drop shadow, inline text edit, comment pins.
  - **Broken / Bugs Found:**
    1. Drag moves & resizes pass `recordHistory = false` in `handlePointerMove` (`DesignCanvas.tsx:509,541`) and never push an undo snapshot on `handlePointerUp`, so canvas drags/resizes cannot be undone cleanly via `⌘Z`.
    2. `undo()` / `redo()` (`useDesignStore.ts:212-238`) only updates the server via HTTP `PUT` and does not broadcast document state to active WebSocket collaborators, causing peer divergence after undo.
    3. `useDesignStore` (`useDesignStore.ts:130-132`) sets `wsStatus = 'disconnected'` on WebSocket close without automatic reconnect/backoff.
    4. `zoomToFit` (`useDesignStore.ts:355-358`) is hardcoded to `zoom = 0.65`, `pan = { x: 80, y: 60 }` instead of fitting actual node bounding boxes (`Shift+1`), and Zoom to Selection (`Shift+2`) is not implemented.
    5. `renderer.ts` renders a full canvas pass on any React state change (`hoveredId`, `doc`, `pan`, `zoom`) without dirty-region caching or viewport culling, and renders text wrapping without clipping/overflow ellipsis inside text boxes.
    6. `handleExportPng` (`App.tsx:112-140`) exports a fixed `1600×1000` offscreen canvas with static pan/zoom rather than dynamic frame/page bounding boxes.
- **Tools, Layers, Auto Layout & Components:**
  - Shapes limited to `frame`, `rect`, `ellipse`, `line`, `path` (polyline only) — missing Polygon, Star, Pencil, Bezier handles, Boolean ops, Anchor edit mode.
  - Layers sidebar (`LeftSidebar.tsx`) supports tree view, lock, visibility, and Assets component insertion, but lacks inline rename, drag-and-drop reorder, layer search, and Group/Ungroup UI.
  - Auto Layout (`geometry.ts:258-326`) computes horizontal/vertical positioning cleanly but lacks UI controls in `RightInspector.tsx` for padding/alignment/distribution and lacks Hug Contents / Fill Container / Constraints sizing.
  - Components (`useDesignStore.ts:323-352`) flatten children when creating instances (`children: undefined`) and do not propagate master edits, overrides, variants, detach, or color/typography tokens.
  - Prototype (`PrototypePlayer.tsx`) executes `on-click` `navigate` / `back`, while `on-hover`, `overlay`, scroll areas, fixed headers, and CSS transition animations (`dissolve`, `slide-left`) are not wired in runtime playback.

### D. `@craftpad/desktop` (`desktop/src/`)
- **Implemented (`WORKING`):** `BaseWindow` + sandboxed `WebContentsView` tab strip (`shell.html`), embedded `127.0.0.1:0` server launched via `createRequire(__filename).resolve('@craftpad/server')`, native `.craftpad` open/save dialogs, `craftpad://` protocol registration, relative symlinks + Electron fuses + `codesign --force --deep --sign -` + Universal macOS DMG (`arm64` + `x86_64`) + Windows NSIS `.exe` installer.
- **Bugs / Gaps Found:**
  - `WebContentsView` tabs open `Workspace` (`serverUrl`) and support `⌘T` / `⌘W` / `⌘O`, but `shell.html` shows no bottom canvas status bar (that belongs inside the studio UI), and `desktop/src/main.ts` has no automated Playwright/Spectron E2E desktop test suite yet.
  - Mac & Windows installers are unsigned/ad-hoc (documented honestly; awaits Developer ID / Authenticode certificates).
  - macOS disables `EnableCookieEncryption` (`package-mac.mjs:61`) to prevent Keychain prompts on ad-hoc builds.

## 3. Incomplete Tests & Security/Tooling Review

- **Tests Present (`WORKING`):** `client` (5 Vitest unit/security tests: geometry, snap, auto-layout, SVG/CSS export, validation/sanitization) and `server` (6 Vitest integration/security tests: CRUD, WS collab sync, auth 401, CSRF 403, CSWSH, query-token rejection, traversal/prototype pollution).
- **Missing Tests (`NOT IMPLEMENTED`):** No React component interaction tests, no Playwright E2E browser journeys, no Electron desktop automated E2E tests, no canvas 1000-node render benchmark test in CI, no PDF/image import tests.
- **Security Posture (`WORKING` for single-host):** Hardened in commit `bd3a179` (`0` npm audit vulns, CodeQL + secret CI active, query `?token=` rejected, strict validation). Unresolved multi-tenant items (per-document RBAC, IdP auth, signed installers, macOS Keychain cookie encryption) are scoped in [docs/security/README.md](security/README.md) and [docs/deployment/cloud-readiness.md](deployment/cloud-readiness.md).
