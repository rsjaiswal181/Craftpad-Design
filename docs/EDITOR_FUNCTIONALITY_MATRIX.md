# craftPadDesign — Editor Functionality & QA Verification Matrix

Statuses follow strict QA evidence rules: **PASS** (implemented & verified via automated/live test), **PARTIAL** (works with documented scope limits), **FAIL** (known failing behavior), **NOT IMPLEMENTED** (not present in source), **NOT TESTED** (present without dedicated automated check).

| Category | Feature / Capability | Status | QA Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **App Lifecycle** | Sign-In screen, Guest login, Session cookie + CSRF | **PASS** | `studio.spec.ts`, `security.test.ts` |
| **App Lifecycle** | Project create, rename, delete, reopen after server restart | **PASS** | `collab-and-persistence.test.ts`, `studio.spec.ts` |
| **Canvas** | Infinite pan (`Space+Drag`, wheel, Hand tool `H`) | **PASS** | Tested in `DesignCanvas.tsx` & live Chrome |
| **Canvas** | Zoom dropdown (`25%–200%`, `Fit`), wheel zoom | **PASS** | `studio.spec.ts` (`100%` select) |
| **Canvas** | `Shift+1` Zoom to Fit bounding box / `Shift+2` Zoom selection | **PARTIAL** | `zoomToFit` resets fixed `{ zoom: 0.65, pan: { 80, 60 } }`; `Shift+2` **NOT IMPLEMENTED** |
| **Canvas** | Subtle infinite dot grid (`0.3x–2.5x`) & zoom pixel grid | **PASS** | `renderer.ts` + live screenshot verification |
| **Canvas** | Smart alignment snap guides & multi-select / marquee | **PASS** | `engine.test.ts`, `ops-and-presets.test.ts` |
| **Canvas** | Drag move & resize undo snapshot (`⌘/Ctrl+Z`) | **PARTIAL** | `DesignCanvas` sends `recordHistory=false` during drag and does not push a drag snapshot on `pointerup` |
| **Canvas** | Toggleable Grid snap, Rulers, Draggable Guides | **NOT IMPLEMENTED** | Absent in `DesignCanvas.tsx` / `renderer.ts` |
| **Shapes & Vector** | Frame (`F`), Rectangle (`R`), Corner Radius, Ellipse (`O`), Line (`L`) | **PASS** | `studio.spec.ts` (`Rectangle` drag, `Ellipse`, `Frame`) |
| **Shapes & Vector** | Pen polyline path (`P` + `Enter`) | **PARTIAL** | Straight polyline segments verified (`ops-and-presets.test.ts`); no interactive browser click test for `P` |
| **Shapes & Vector** | Bézier handles, Anchor editing, Polygon, Star, Pencil, Booleans | **NOT IMPLEMENTED** | Absent in `shared/src/types.ts` & `client/` |
| **Text Engine** | Text placement (`T`), inline edit, Size, Weight, wrap, color | **PASS** | `studio.spec.ts` verified inline edit & persistence |
| **Text Engine** | Font family picker, letter spacing, text decoration, overflow ellipsis | **NOT IMPLEMENTED** | Missing in `RightInspector.tsx` & `renderer.ts` |
| **Properties** | `X`, `Y`, `Width`, `Height`, Rotation, Radius, Opacity, Solid/Gradient Fill, Stroke, Drop Shadow | **PASS** | `studio.spec.ts` verified UI edit + reload persistence |
| **Properties** | Multi-fill/stroke/effect stack UI, Inner shadow, Blurs, Blend modes | **NOT IMPLEMENTED** | UI supports index `0` only |
| **Layers & Pages** | Add Page (`+` + starter frame), Switch Page, Lock, Visibility, Duplicate, Delete | **PASS** | `studio.spec.ts`, `engine.test.ts` |
| **Layers & Pages** | Inline rename, drag-and-drop reorder, search, Group/Ungroup UI | **NOT IMPLEMENTED** | Tree is static; `group` op not exposed in UI |
| **Auto Layout** | Horizontal & Vertical direction + `itemSpacing` gap reflow | **PASS** | `ops-and-presets.test.ts`, `engine.test.ts`, `studio.spec.ts` |
| **Auto Layout** | Padding/alignment/distribution UI, Hug/Fill/MinMax/Constraints | **NOT IMPLEMENTED** | Schema has partial fields without UI controls |
| **Components** | Create Component & Insert Instance (`Assets` tab) | **PASS** | `studio.spec.ts` verified creation & instance insert |
| **Components** | Live master-to-instance sync, Detach, Overrides, Variants, Design Tokens | **NOT IMPLEMENTED** | Instances are standalone snapshots (`children: undefined`) |
| **Prototyping** | Wire `On Click → Navigate / Back` & open Prototype Preview modal | **PASS** | `studio.spec.ts` wired interaction + opened Preview modal |
| **Prototyping** | `On Hover`, `While Pressing`, `Overlay`, `Dissolve`/`Slide` animation runtime | **NOT IMPLEMENTED** | Preview transitions execute instant frame swap only |
| **Collaboration** | Multi-peer WS room sync, live peer count & live cursors | **PASS** | `studio.spec.ts` (2 browser contexts) + `server.test.ts` |
| **Collaboration** | Comments add/resolve/delete + sync | **PASS** | `collab-and-persistence.test.ts`, `ops-and-presets.test.ts` |
| **Collaboration** | Auto-reconnect backoff, CRDT/OT merging, per-doc RBAC | **NOT IMPLEMENTED** | Single-room LWW broadcast; manual reload needed after disconnect |
| **Shortcuts & Export** | `⌘/Ctrl+K` Command Palette, Theme Dark/Light switch, CSS Inspect | **PASS** | `studio.spec.ts`, `ops-and-presets.test.ts` |
| **Shortcuts & Export** | Export `.svg`, `.png`, `.craftpad` download + `.craftpad` import | **PASS** | `studio.spec.ts` verified valid `<svg`, `\x89PNG`, and JSON |
| **Shortcuts & Export** | Export PDF, Import SVG/Images, Version History snapshots | **NOT IMPLEMENTED** | Absent in `client/` & `server/` |
| **Electron Desktop** | Startup, Security flags, Tabs, Resize, `.craftpad` open-file, Deep links, Crash recovery, Clean quit | **PASS** | `tests/e2e/electron/desktop.spec.ts` |
