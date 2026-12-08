# craftPadDesign — Automated QA Test Results

> Test commands are executed against the latest repository state (`npm run build`, `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, and `npm run test:e2e`).

## 1. Execution Summary

| Suite | Status | Executed Cases | Notes |
| :--- | :--- | :--- | :--- |
| **Repository Linter (`npm run lint`)** | **PASS** | All source/config/doc files verified | Checks `.js`/`.mjs` syntax, secret regexes, `dangerouslySetInnerHTML`/`eval`, relative markdown links |
| **Workspace Typechecks (`npm run typecheck`)** | **PASS** | `shared`, `server`, `client`, `desktop` | Strict TypeScript compilation (`tsc --noEmit` / `tsc -b --noEmit`) |
| **Unit Tests (`npm run test:unit`)** | **PASS** | **10 / 10** passed (`3` Vitest files) | `security.test.ts` (2), `engine.test.ts` (4), `ops-and-presets.test.ts` (4) |
| **Server Integration & Security (`npm run test:integration`)** | **PASS** | **9 / 9** passed (`3` Vitest files) | `server.test.ts` (2), `security.test.ts` (4), `collab-and-persistence.test.ts` (3) |
| **Playwright Browser E2E (`npm run test:e2e:browser`)** | **PASS** | **2 / 2** journeys passed | Covers full single-user design + exports + reload AND 2-context multiplayer WebSocket sync |
| **Playwright Electron E2E (`npm run test:e2e:electron`)** | **PASS** | **1 / 1** comprehensive Electron spec passed | Covers startup, sandbox flags, tabs, resize, `.craftpad` open-file, `craftpad://` deep links, crash recovery, clean exit |
| **Production Build (`npm run build`)** | **PASS** | All 4 packages | Produces `shared/dist`, `server/dist`, `client/dist`, `desktop/dist` |

## 2. Genuine Bugs Discovered & Fixed During QA Automation

1. **Concurrent Project Write Collision (`server/src/store.ts`):**
   - **Discovery:** Rapid pointer drags during Playwright `studio.spec.ts` caused concurrent `ProjectStore.persistDocument()` calls within the same millisecond to share `tempPath`, triggering `ENOENT` on `rename()`.
   - **Fix:** Added monotonic `tempSeq` counter + per-project serialized write queue (`writeChains`) preserving atomic `0o600` temp-file + `rename()` ordering.
2. **Inline Text Creation Immediate Blur (`client/src/components/DesignCanvas.tsx`):**
   - **Discovery:** Clicking canvas with the `Text (T)` tool opened `<textarea>` on `pointerDown`, causing `pointerUp` to steal focus and dismiss the inline editor before typing.
   - **Fix:** Deferred `setEditingTextId(id)` to `handlePointerUp` (`placing_text` interaction state) with explicit `requestAnimationFrame` focus.
3. **Export Menu Popover Stuck Open (`client/src/components/TopBar.tsx`):**
   - **Discovery:** Clicking an export action inside `#export-popover` left the popover open, so clicking `Export` again toggled it shut instead of opening it for a second export.
   - **Fix:** Explicitly called `hidePopover()` after `Save .craftpad File`, `Export Active Page SVG`, and `Export Canvas Image PNG`.
4. **Electron Deep-Link & Crash Recovery Gaps (`desktop/src/main.ts`):**
   - **Fix:** Implemented `open-url` (`craftpad://`), `open-file` (`.craftpad`), Windows/Linux argv deep-link handling, `render-process-gone` tab auto-recovery, and `CRAFTPAD_USER_DATA_DIR` test isolation.

## 3. Remaining Release Blockers / Limitations Before Next Public Release

- **Unsigned Installers:** GitHub Releases still ship ad-hoc signed macOS `.dmg` (`spctl` rejected, unnotarized) and unsigned Windows `.exe` (`NotSigned`) until publisher certificates are configured.
- **Unimplemented Figma Parity Areas:** Drag undo snapshot (`DesignCanvas.tsx`), CRDT/Yjs operational transform, Bézier vector curve handles, Boolean operations, Rulers/Guides UI, Auto Layout padding/distribution UI, live Component Master propagation, Prototype animated transitions runtime, PDF export, and Version History UI remain unimplemented (`NOT IMPLEMENTED` / `PARTIAL`).
