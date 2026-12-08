# Next Release Roadmap (`v1.1.0` & Future)

Prioritized engineering plan derived from [PRODUCT_GAP_ANALYSIS.md](PRODUCT_GAP_ANALYSIS.md) and [FIGMA_PARITY_MATRIX.md](FIGMA_PARITY_MATRIX.md). Existing `v1.0.1`–`v1.0.3` releases remain preserved untouched.

## Priority 0 — Stability, Data Safety, Undo & Security Integrity

1. **Fix Canvas Drag Undo & Redo Sync:**
   - Separate transient drag/resize preview transforms in `DesignCanvas.tsx` from committed document history so `handlePointerUp` pushes one clean Undo snapshot (`recordHistory = true`) and debounces WebSocket/disk writes.
   - Broadcast Undo/Redo operations over `/ws` (not just HTTP `PUT`) so active collaborators stay synchronized.
2. **Debounce Atomic Disk Persistence (`store.ts`):**
   - Debounce `writeFile` + `rename` flushes (e.g., `250 ms` coalesced per project + flush on room empty/shutdown) while updating the in-memory `Map` synchronously.
3. **Eliminate `structuredClone(doc)` O(N) Hot-Path Bottleneck:**
   - Replace full-document deep clones inside `applyOperation()` with shallow structural sharing of touched pages/nodes.
4. **WebSocket Auto-Reconnect:**
   - Add exponential backoff reconnection + offline operation queue flush in `useDesignStore.ts`.
5. **Security & Signing Hygiene:**
   - Preserve all existing CSRF, CORS, CSWSH, Electron sandbox, and ASAR constraints; prepare CI signing hooks (macOS Developer ID + Notarization + Windows Authenticode when certificates are configured in Secrets).

## Priority 1 — Core Figma Editor Parity (`v1.1.0` Target)

1. **Canvas Engine:**
   - Real bounding-box **Zoom to Fit (`Shift+1`)** & **Zoom to Selection (`Shift+2`)**.
   - Toggleable **Grid**, **Snap to Grid**, **Rulers**, and **User Guides**.
   - Viewport culling + layer/offscreen cache for large documents (`>500` objects).
2. **Vector & Shapes:**
   - Add **Polygon**, **Star**, and **Pencil** tools.
   - Extend `PathPoint` with Bézier control handles (`cp1`, `cp2`), interactive anchor point editing mode, and Boolean path operations (Union, Subtract, Intersect, Exclude, Flatten).
3. **Text & Properties:**
   - Font family picker, line-height/letter-spacing/text-decoration controls, overflow handling.
   - Multi-fill, multi-stroke, stroke alignment, Inner Shadow, Layer Blur, Background Blur, and Blend Modes.
4. **Layers, Auto Layout & Components:**
   - Inline layer rename, drag-and-drop reorder, layer search, Group (`⌘G`) / Ungroup (`⌘⇧G`).
   - Full Auto Layout UI (padding, alignment, distribution, Hug Contents, Fill Container, Min/Max, Constraints).
   - Multi-child component instances, master-to-instance propagation, Detach Instance, instance overrides, and reusable Color/Typography tokens.

## Priority 2 — Prototyping, Collaboration, Exports & E2E Tests

1. **Prototype Player:** Wire `on-hover`, `while-pressing`, `overlay`, scroll containers, and animated transitions (`dissolve`, `slide-left`).
2. **Exports & Version History:** Dynamic frame-bounded `.png`, `.svg`, `.pdf` export; SVG & image import; version checkpoints & restore UI.
3. **CRDT Collaboration Research & Upgrade:** Evaluate/integrate Yjs (`yjs` doc sync over `/ws`) with conflict-free concurrent multi-user ops & undo scopes.
4. **Automated E2E Journeys:** Playwright E2E test suite covering full browser workflows (Create → Frame → Shape → Text → Color → Group → Component → Prototype → Present → Save → Reload) plus Electron desktop launch E2E in CI.
5. **`v1.1.0` Release Checklist:** Bump versions consistently, update `CHANGELOG.md`, pass CI/Playwright/Security scans, build & test macOS DMG + Windows EXE, compute SHA256 checksums, update `README.md`, and publish GitHub Release `v1.1.0`.

## Priority 3 — Multi-Tenant Cloud SaaS (`v2.0`)

- Central OIDC/OAuth authentication, PostgreSQL persistence, workspace/document RBAC, S3/GCS cloud asset CDN, distributed WebSocket scaling, backups, and OpenTelemetry monitoring per [deployment/cloud-readiness.md](deployment/cloud-readiness.md).
