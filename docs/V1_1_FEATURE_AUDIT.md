# craftPadDesign v1.1 — Current Feature Audit (`v1.0.4` Baseline)

This audit inspects actual source code and executed tests across `shared/`, `server/`, `client/`, `desktop/`, and `tests/`. Every proposed v1.1 capability is classified strictly as:
- **Already implemented and verified**
- **Partially implemented**
- **Not implemented**
- **Blocked by architecture**

---

## 1. Architectural Observations & Duplicated Logic
1. **Redundant `structuredClone(doc)` in Server Persistence ([server/src/store.ts](../server/src/store.ts)):** `shared/src/ops.ts` already uses pure structural shallow cloning (`cloneDocShallow`), yet `ProjectStore.persistDocument()` and `ProjectStore.applyOp()` still call `structuredClone(doc)` twice per mutation (`O(N)` memory churn on 1,000+ node files).
2. **Axis-Aligned Geometry Assumption ([client/src/engine/geometry.ts](../client/src/engine/geometry.ts)):** `getAbsoluteBounds()`, `hitTestPage()`, `hitTestResizeHandle()`, and `computeSnapGuides()` ignore `node.rotation` and skip snap guides during handle resizing.
3. **Inline Text / Keystroke History Granularity ([client/src/state/useDesignStore.ts](../client/src/state/useDesignStore.ts)):** Discrete ops push clean snapshots, while consecutive typing into numeric/text Inspector fields creates one undo entry per keystroke unless burst-coalesced.
4. **Hardcoded Tokens vs Managed Design System ([shared/src/types.ts](../shared/src/types.ts)):** `Paint`, `Stroke`, `ShadowEffect`, and typography properties store raw literals on nodes with no normalized `styles`, `variables`, or `variableCollections` registry yet.
5. **Single Layout Calculation Pass:** `computeAutoLayoutPatches()` handles 1D `horizontal`/`vertical` + `Hug`/`Fill` + `space-between`, but lacks `wrap`, `grid`, `absolute` child exclusion, `min/max` clamping, and parent-resize `constraints`.
6. **Prototype State Ephemerality ([client/src/components/PrototypePlayer.tsx](../client/src/components/PrototypePlayer.tsx)):** Renders absolute DOM previews cleanly for `on-click`/`on-hover`, `navigate`/`back`/`overlay`, and CSS `dissolve`/`slide-left`, but resets state on open, uses the first root frame only, and has no drag/key listeners, scroll containers, Smart Animate tweening, or variable runtime.

---

## 2. P0 — Editor Reliability Audit

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Selection and multi-selection | **Already implemented and verified** | Click, `Shift+Click`, marquee box (`DesignCanvas.tsx`, `studio.spec.ts`) |
| Move, resize, rotate and transform | **Partially implemented** | 8 resize handles & Inspector rotation/flip work; canvas misses rotation-aware hit-testing & on-canvas rotation handle (`geometry.ts`) |
| Accurate bounding-box calculations | **Partially implemented** | `getAbsoluteBounds` accurate for unrotated trees; rotated node AABB (`cos/sin` extents) missing in bounds/fit/export |
| Reliable undo/redo | **Partially implemented** | O(1) immutable snapshots & WS `replace_document` verified, but rapid Inspector keystroke edits create fragmented per-character steps |
| Drag operation history snapshots | **Already implemented and verified** | `dragStartDocRef` pushes pre-drag snapshot on `pointerUp` (`DesignCanvas.tsx`, `journeys-t1-t10.spec.ts`) |
| Copy/paste and duplicate | **Already implemented and verified** | Internal subtree clipboard + `⌘C`/`⌘V`/`⌘D` (`useDesignStore.ts`); could add page-aware parent fallback check |
| Group and ungroup | **Already implemented and verified** | `group_nodes`/`ungroup_node` ops + shortcuts (`ops.ts`, `journeys-t1-t10.spec.ts`) |
| Layer hierarchy | **Partially implemented** | Nested tree, rename, hide, lock, reorder, search work; missing multi-page rename/delete/reorder UI in `LeftSidebar.tsx` |
| Alignment and distribution | **Already implemented and verified** | 6-axis Align + H/V Distribute (`useDesignStore.ts`, `RightInspector.tsx`, `journeys-t1-t10.spec.ts`) |
| Keyboard shortcuts | **Already implemented and verified** | Single-key tool switches, Nudge (`1px`/`10px`), Undo/Redo, Group/Ungroup, Command Palette (`App.tsx`) |
| Canvas zoom and pan | **Already implemented and verified** | Cursor-anchored wheel zoom, `Space+drag`, Hand `H`, `Shift+1`/`Shift+2` fit bounds |
| Snapping and smart guides | **Partially implemented** | Smart object + custom page guide snapping during `moving`, missing during `resizing` & optional grid-step snap (`geometry.ts`, `DesignCanvas.tsx`) |
| Large-document performance | **Partially implemented** | Client `1,050`-node canvas `< 1.8 s` verified (`regression-phase2.spec.ts`), but `server/src/store.ts` performs double `structuredClone` per op |
| Autosave and recovery | **Already implemented and verified** | Coalesced atomic `tempSeq` writes + `flushAll()` + offline WS queue replay (`store.ts`, `useDesignStore.ts`) |

---

## 3. P1 — Design System Audit

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Color styles | **Not implemented** | No `doc.styles` token store or fill-style binding on `DesignNode` |
| Typography styles | **Not implemented** | Font family/size/weight/line-height stored inline on nodes only |
| Effect styles | **Not implemented** | Drop shadows stored per-node without shared style IDs |
| Grid styles | **Not implemented** | Workspace dot grid only; per-frame layout grids & shared grid styles absent |
| Reusable variables | **Not implemented** | No typed Color/Number/String/Boolean variables on `DesignDocument` |
| Variable collections | **Not implemented** | No `VariableCollection` schema or Inspector management UI |
| Light and dark modes | **Partially implemented** | Editor shell `data-theme` (`light`/`dark`) exists (`App.tsx`), but document-level variable modes for design frames are absent |
| Component variants | **Not implemented** | `ComponentDef` supports single master only; no variant properties or variant sets |
| Boolean component properties | **Not implemented** | No component prop definitions hiding/showing child layers inside instances |
| Text properties | **Not implemented** | Text edits in instances work via raw node edits (`overriddenFields`), not structured bound component properties |
| Instance swapping | **Not implemented** | Cannot swap an existing instance's `componentId` to another component cleanly |
| Nested component support | **Already implemented and verified** | `cloneInstanceTree` clones nested descendants with `sourceNodeId` (`useDesignStore.ts`) |
| Master-to-instance synchronization | **Already implemented and verified** | Root & child edits propagate live across linked instances (`regression-phase2.spec.ts`) |
| Preserve local instance overrides | **Already implemented and verified** | `overriddenFields` array preserves per-node overrides during master sync (`useDesignStore.ts`) |
| Global token updates | **Not implemented** | Requires variables & styles architecture in P1 |

---

## 4. P2 — Advanced Auto Layout Audit

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Horizontal layouts | **Already implemented and verified** | `layoutMode: 'horizontal'` in `geometry.ts` & `RightInspector.tsx` |
| Vertical layouts | **Already implemented and verified** | `layoutMode: 'vertical'` in `geometry.ts` & `RightInspector.tsx` |
| Grid layouts | **Not implemented** | `LayoutMode` is `'none' \| 'horizontal' \| 'vertical'` (`types.ts`) |
| Padding | **Partially implemented** | Underlying schema has `Top/Right/Bottom/Left`; Inspector only exposes coupled `Pad X`/`Pad Y` |
| Item spacing | **Already implemented and verified** | `itemSpacing` supported in engine & Inspector |
| Main-axis alignment | **Already implemented and verified** | `start`, `center`, `end`, `space-between` |
| Cross-axis alignment | **Already implemented and verified** | `start`, `center`, `end` |
| Hug contents | **Already implemented and verified** | `sizingHorizontal`/`sizingVertical: 'hug'` |
| Fill container | **Already implemented and verified** | `sizingHorizontal`/`sizingVertical: 'fill'` on main & cross axis improvements needed for main-axis flex fill |
| Fixed dimensions | **Already implemented and verified** | `sizingHorizontal`/`sizingVertical: 'fixed'` |
| Wrap | **Not implemented** | Single-row/column packing only; no multi-line flex wrapping |
| Nested layouts | **Partially implemented** | Direct parent triggers `computeAutoLayoutPatches`, but deep ancestor/descendant hug recalculation needs bottom-up pass |
| Absolute positioning | **Not implemented** | All children inside an Auto Layout frame participate in flow |
| Minimum and maximum dimensions | **Not implemented** | `minWidth`, `maxWidth`, `minHeight`, `maxHeight` not in `DesignNode` |
| Responsive constraints | **Not implemented** | No `constraints` (`left/right/center/stretch/scale`) applied on parent resize |

---

## 5. P3 — Prototyping Audit

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Click and hover triggers | **Already implemented and verified** | `on-click` & `on-hover` live in `PrototypePlayer.tsx` (`journeys-t1-t10.spec.ts`) |
| Drag interactions | **Not implemented** | No `on-drag` trigger or pointer delta detection in previewer |
| Keyboard triggers | **Not implemented** | No `on-key` trigger or keybinding dispatch inside preview modal |
| Navigation and back | **Already implemented and verified** | `navigate` & `back` history stack verified (`journeys-t1-t10.spec.ts`) |
| Overlays | **Already implemented and verified** | `overlay` modal layer inside `PrototypePlayer.tsx` |
| Scroll behavior | **Not implemented** | Frames do not configure vertical/horizontal scroll overflow |
| Multiple prototype flows | **Not implemented** | Starts only from `frames[0]`; no flow starter selector |
| Smart Animate | **Not implemented** | Animations (`dissolve`, `slide-left`) only animate frame container entrance, not matching node interpolation |
| Transition duration and easing | **Not implemented** | Fixed `220ms ease-out` in `PrototypePlayer.tsx` |
| Conditional interactions | **Not implemented** | Actions execute unconditionally |
| Variable bindings | **Not implemented** | Prototype runtime lacks variable read/write evaluation |
| Device preview | **Not implemented** | Scaled box without device bezel modes (`Desktop` / `Mobile` bezel chrome) |

---

## 6. P4 — Developer Handoff Audit

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Width and height | **Partially implemented** | Listed as CSS comment/lines in `exportNodeToCss()`, no structured Inspect UI card |
| Position and spacing | **Not implemented** | No X/Y coordinates or distance-to-parent offsets in Inspect tab |
| Padding and margins | **Not implemented** | Auto Layout padding absent from structured Inspect box-model summary |
| Typography details | **Partially implemented** | Only in raw CSS snippet if implemented; currently `exportNodeToCss` omits `fontFamily`/`fontSize`/`lineHeight`/`letterSpacing`! |
| Colors and gradients | **Partially implemented** | Included in raw CSS string, no swatch cards / style & variable token labels |
| Border and shadow properties | **Already implemented and verified** | Included cleanly in `exportNodeToCss()` |
| Component hierarchy | **Not implemented** | Inspect view does not display owning component name / source / override keys |
| CSS inspection | **Already implemented and verified** | Copyable CSS code block in `RightInspector.tsx` |
| SVG inspection | **Not implemented** | Page SVG export exists, but per-node SVG code inspector & copy missing |
| Asset downloads | **Partially implemented** | TopBar exports whole active page PNG/SVG/PDF; per-selection asset export buttons missing |
| Export selected frames | **Not implemented** | `renderPageToOffscreenCanvas` & `exportPageToSvg` export entire page bounds only |
| Developer annotations | **Not implemented** | No `devStatus` (`Ready for Dev`, etc.) or persistent developer handoff notes on nodes |

---

## 7. Product Experience Audit ([WorkspaceHub.tsx](../client/src/components/WorkspaceHub.tsx), [LeftSidebar.tsx](../client/src/components/LeftSidebar.tsx))

| Feature | Classification | Source Evidence & Verified Gap |
| :--- | :--- | :--- |
| Professional project dashboard | **Already implemented and verified** | Branded hub with fixed 3:2 banner, account pill, `.craftpad` open/import, recent project grid |
| Better empty states | **Already implemented and verified** | Empty page overlay with starter frames + shape triggers (`DesignCanvas.tsx`) |
| Useful templates | **Partially implemented** | 3 starter templates (`SaaS Landing`, `Mobile Wallet`, `Blank`); could add `Design System & Tokens` starter |
| Searchable recent projects | **Not implemented** | `WorkspaceHub` displays all projects without search input or sorting filter |
| Page and layer organization | **Partially implemented** | Pages list cannot rename or delete pages in UI; Layers panel works well |
| Contextual actions | **Already implemented and verified** | Right-click canvas menu works cleanly (`DesignCanvas.tsx`) |
| Command palette | **Already implemented and verified** | `⌘/Ctrl+K` modal with live filtering (`CommandPalette.tsx`) |
| Clear keyboard shortcut documentation | **Partially implemented** | Documented in `docs/keyboard-shortcuts/README.md`, missing in-app shortcuts help modal |
| Consistent visual design across panels | **Already implemented and verified** | Unified `tokens.css` variables & dark/light theme across login, hub, studio, dialogs |
