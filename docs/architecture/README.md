# Architecture Overview

**craftPadDesign** is structured as an npm workspaces TypeScript monorepo divided into four focused packages:

```text
Craftpad-Design/
├── shared/    # @craftpad/shared  — Document graph, deterministic ops, presets, input validation
├── server/    # @craftpad/server  — Express 5 REST API, WebSocket /ws room hub, atomic JSON ProjectStore
├── client/    # @craftpad/client  — React 19 + HTML5 Canvas studio UI, exports, prototype player
├── desktop/   # @craftpad/desktop — Electron multi-tab BaseWindow/WebContentsView shell + packagers
└── docs/      # Modular product, API, architecture, security & release documentation
```

## 1. `@craftpad/shared`

- **`types.ts`:** Defines `DesignDocument`, `DesignPage`, `DesignNode` (`frame`, `rect`, `ellipse`, `line`, `text`, `path`, `group`, `component`, `instance`), `ComponentDef`, `DesignComment`, `CollaboratorPresence`, `DesignOperation`, and WebSocket messages.
- **`ops.ts`:** Implements deterministic `applyOperation(doc, op)` transitions used identically by both the browser client (optimistic local updates + undo/redo snapshots) and the backend server (authoritative persistence + broadcast).
- **`validation.ts`:** Validates identifiers (`isSafeIdentifier`), sanitizes CSS colors (`sanitizeColor`), strips prototype-pollution keys (`stripUnsafeKeys`), caps document size (`5000` nodes, `100` pages, `500` components), and validates every incoming `DesignOperation`.
- **`presets.ts`:** Provides Device Frame Presets and starter project factories (**CraftPad Studio Website**, **NovaPay Mobile UI**, **Blank Design File**).

## 2. `@craftpad/server`

- **`app.ts`:** Configures Express 5 security headers, strict CORS allowlist (`isAllowedOrigin`), `5 MB` JSON parser limit, per-IP rate limiting, auth/CSRF routes, project CRUD routes, `.craftpad` export route, static `client/dist` hosting, and WebSocket upgrade routing.
- **`auth.ts`:** `SessionManager` signs HMAC-SHA256 user tokens (`craftpad_session` cookie + derived `X-CSRF-Token`) using timing-safe comparison (`timingSafeEqual`).
- **`store.ts`:** `ProjectStore` maintains an in-memory `Map<string, DesignDocument>` cache synced atomically to JSON files (`<dataDir>/projects/<id>.json`) via `0o600` temp file + atomic `rename()`.
- **`collab.ts`:** `CollaborationHub` manages WebSocket rooms per `projectId`, authenticates upgrades without query-string tokens, rate-limits messages (`120 msgs/sec`, `1 MB` payload), broadcasts presence/cursor state, and persists/fans out validated design operations.

## 3. `@craftpad/client`

- **`engine/renderer.ts` & `engine/geometry.ts`:** HTML5 2D Canvas renderer supporting pan/zoom transforms, solid & linear-gradient fills, strokes, drop shadows, text alignment, auto-layout positioning, smart snap guides, selection handles, and live peer cursors.
- **`engine/export.ts`:** Clean XML-escaped `.svg` page export and CSS token generation (`exportNodeToCss`).
- **`state/useDesignStore.ts`:** Central React state hook integrating undo/redo history stacks, optimistic operation dispatch, WebSocket reconnect/sync lifecycle, and theme persistence (`dark` / `light`).

## 4. `@craftpad/desktop`

- **`main.ts`:** Boots `@craftpad/server` on `127.0.0.1:0` (ephemeral free localhost port) backed by Electron `app.getPath('userData')/craftpad-data`, renders a native multi-tab strip (`shell.html` in its own `WebContentsView`) plus sandboxed workspace tabs (`WebContentsView` with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
- **`scripts/`:** Packaging pipelines using `@electron/packager`, `@electron/fuses`, `codesign`/`hdiutil` (macOS Universal `.dmg`), and NSIS `makensis` (Windows `.exe` setup).
