# craftPadDesign vs. Figma — Feature Parity Matrix

Verification legend:
- **WORKING:** Implemented end-to-end and verified in source + execution/tests
- **PARTIALLY WORKING:** Core data/UI exists, but sub-features or edge cases are incomplete
- **BROKEN:** Present in UI/code with verified defect
- **NOT IMPLEMENTED:** Absent in current codebase
- **NEEDS VERIFICATION:** Partially wired or requires target OS hardware for full runtime sign-off

## A. Canvas Engine

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Infinite canvas & pan (`Space+Drag`, wheel, Hand `H`) | **WORKING** | `DesignCanvas.tsx:225,620` |
| Zoom in/out & mouse wheel / pinch zoom | **WORKING** | `DesignCanvas.tsx:606-619`, `TopBar.tsx` |
| Trackpad two-finger scroll pan | **WORKING** | `DesignCanvas.tsx:620-625` |
| Zoom to fit (`Shift+1`) | **BROKEN** | Hardcoded `{ zoom: 0.65, pan: {80,60} }` instead of content bounds (`useDesignStore.ts:355-358`) |
| Zoom to selection (`Shift+2`) | **NOT IMPLEMENTED** | Missing in `App.tsx` and `useDesignStore.ts` |
| Canvas Grid (zoom >= 2x faint lines only) | **PARTIALLY WORKING** | Hardcoded 16px grid at zoom>=2 (`renderer.ts:248`), no toggle/snap |
| Rulers & Drag Guides | **NOT IMPLEMENTED** | Not in `renderer.ts` or `DesignCanvas.tsx` |
| Smart alignment snap guides | **WORKING** | `geometry.ts:170-256`, `engine.test.ts:48` |
| Marquee & Multi-select (`Shift+Click`) | **WORKING** | `DesignCanvas.tsx:376,573` |
| Drag & drop move, resize handles, lock/unlock, rotation | **PARTIALLY WORKING** | Move/resize works live, but drag undo snapshot is missing (`DesignCanvas.tsx:498,533`); numeric rotation works via Inspector |

## B. Shape & Vector Tools

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Frame (`F`), Rectangle (`R`), Rounded Rect, Ellipse (`O`), Line (`L`) | **WORKING** | `DesignCanvas.tsx:290-347`, `renderer.ts:65-89` |
| Pen polyline vector path (`P`) | **PARTIALLY WORKING** | Straight click segments only (`DesignCanvas.tsx:122,251`) |
| Anchor point editing, Bézier handles & curve editing | **NOT IMPLEMENTED** | `PathPoint` lacks handle control points (`types.ts:50-53`) |
| Polygon, Star, Pencil/Freehand | **NOT IMPLEMENTED** | Absent from `NodeType` and `TopBar` |
| Boolean ops (Union, Subtract, Intersect, Exclude, Flatten) | **NOT IMPLEMENTED** | No vector geometry Boolean engine |

## C. Text Engine

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Text creation (`T`), inline edit, word wrap, size, weight, alignment, color | **WORKING** | `DesignCanvas.tsx:256,651`, `renderer.ts:146-180`, `RightInspector.tsx` |
| Font family selector & web/custom font loading | **NOT IMPLEMENTED** | `fontFamily` field exists on type (`types.ts:95`) with no UI picker or font loader |
| Letter spacing & text decoration | **NOT IMPLEMENTED** | Absent from `DesignNode` and `renderer.ts` |
| Line height UI & overflow clipping / auto-resize | **PARTIALLY WORKING** | Rendered in `renderer.ts:154`, no RightInspector control or overflow truncation |

## D. Design Properties

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Position (`X`/`Y`), `Width`/`Height`, Rotation, Corner Radius, Opacity | **WORKING** | `RightInspector.tsx:190-262` |
| Solid fill & Linear Gradient fill | **WORKING** | `RightInspector.tsx:35-69`, `renderer.ts:31-55` |
| Stroke color & width | **WORKING** | `RightInspector.tsx`, `renderer.ts:207-219` |
| Multiple fills / strokes / effects stacking UI | **NOT IMPLEMENTED** | Arrays exist in schema, UI edits index `0` only |
| Drop Shadow | **WORKING** | `renderer.ts:127-144`, `RightInspector.tsx` |
| Inner Shadow, Layer Blur, Background Blur, Blend Modes, Stroke Align | **NOT IMPLEMENTED** | Absent from `ShadowEffect`, `Stroke`, and `renderer.ts` |

## E. Layers Panel

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Page add/switch, nested tree, synced selection, lock, hide/show | **WORKING** | `LeftSidebar.tsx:45-174` |
| Duplicate (`⌘/Ctrl+D`) & Delete (`Backspace`/`Delete`) | **WORKING** | `App.tsx:84-89`, `useDesignStore.ts:258-302` |
| Inline layer rename, drag-and-drop reorder, search | **NOT IMPLEMENTED** | Static list order only (`LeftSidebar.tsx:173`) |
| Group (`⌘G`) / Ungroup (`⌘⇧G`) UI | **NOT IMPLEMENTED** | `group` type exists (`types.ts:8`), no user command |

## F. Frames & Auto Layout

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Frames, Device Presets, Nested Frames, Clipping (`clipsContent`) | **WORKING** | `presets.ts:11-18`, `renderer.ts:223-233` |
| Horizontal & Vertical Auto Layout + Gap | **WORKING** | `geometry.ts:258-326`, `engine.test.ts:56-90` |
| Padding, Alignment, Distribution UI | **NOT IMPLEMENTED** | Fields exist in schema without Inspector UI |
| Hug Contents, Fill Container, Min/Max dimensions, Constraints | **NOT IMPLEMENTED** | Fixed sizes only |

## G. Components & Design Systems

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Create Component & Insert Flat Instance | **PARTIALLY WORKING** | `createComponentFromSelection` / `instantiateComponent` flatten subtree (`children: undefined`, `useDesignStore.ts:342`) |
| Master-to-Instance live propagation & Instance Overrides | **NOT IMPLEMENTED** | Instances are standalone clones after creation |
| Detach Instance, Variants, Component Properties, Variables/Tokens | **NOT IMPLEMENTED** | Absent from `shared` and `client` |

## H. Prototyping

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| Flow wiring in Prototype tab & Preview Modal (`navigate`, `back`, `Restart`) | **WORKING** | `RightInspector.tsx`, `PrototypePlayer.tsx:11-188` |
| Prototype connections overlay wires on canvas | **WORKING** | `renderer.ts:311-347` |
| `on-hover`, `while-pressing`, `overlay` runtime, scroll containers, transitions (`dissolve`, `slide-left`) | **NOT IMPLEMENTED / PARTIAL** | Options selectable in Inspector, runtime only executes instant `on-click` `navigate`/`back` |

## I. Collaboration

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| WebSocket presence, live cursors, selection peers, op broadcast, comments | **WORKING** | `collab.ts`, `server.test.ts:82-186` |
| Automatic WS reconnect & offline recovery queue | **NOT IMPLEMENTED** | `ws` close marks disconnected (`useDesignStore.ts:130`) |
| CRDT / OT conflict resolution & multi-peer Undo sync | **NOT IMPLEMENTED** | LWW/last-op-wins via JSON file; `undo()` uses HTTP PUT without WS broadcast |
| Workspace & per-document RBAC permissions | **NOT IMPLEMENTED** | Single-tenant authenticated user space |

## J. File Management & Export

| Feature | Status | Evidence / Code Reference |
| :--- | :--- | :--- |
| New, Open, Save, Rename, Delete, `.craftpad` import/export | **WORKING** | `app.ts`, `WorkspaceHub.tsx`, `desktop/src/main.ts` |
| Export `.svg` & CSS inspect tokens | **WORKING** | `export.ts:12-165` |
| Export `.png` | **PARTIALLY WORKING** | Exports fixed `1600×1000` canvas viewport (`App.tsx:112-140`) rather than fit frame bounds |
| Export PDF, Import SVG, Import Raster Images | **NOT IMPLEMENTED** | Absent |
| Explicit Save As, Version History & Restore UI | **NOT IMPLEMENTED** | Monotonic `version` integer only (`store.ts`) |
