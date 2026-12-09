# craftPadDesign — Complete Figma Feature Parity Matrix

Every feature below is audited against actual source files and real tests. Status legend: **PASS**, **PARTIAL**, **FAIL**, **NOT_IMPLEMENTED**, **NOT_TESTED**, **NOT_APPLICABLE**.

## A. Workspace & Navigation

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Dashboard | **PASS** | `client/src/components/WorkspaceHub.tsx` | Lists projects, search/create from templates, delete, import `.craftpad`, switch user | Folder grouping | `studio.spec.ts:31` | Playwright E2E | P0 |
| Project creation & management | **PASS** | `server/src/app.ts`, `store.ts` | CRUD + `.craftpad` export + persistent atomic JSON store | Folder hierarchies | `server.test.ts:46` | Vitest integration | P0 |
| File & folder organization | **NOT_IMPLEMENTED** | — | Flat list of projects on dashboard | Nested folders/teams | — | Source inspection | P3 |
| Multiple pages | **PASS** | `App.tsx`, `LeftSidebar.tsx`, `ops.ts` | Add, switch, rename (double-click), and delete pages (`delete_page`) with Undo | Drag-reorder pages | `journeys-t1-t10.spec.ts:52`, `engine.test.ts` | Playwright + Vitest | P1 |
| Sections | **PASS** | `DesignCanvas.tsx`, `TopBar.tsx`, `types.ts` | Dedicated Section container (`Shift+X`) with visual title badge and layer grouping | Auto-enclosing marquee children | `regression-phase2.spec.ts` (`BATCH2-UX`) | Playwright E2E | P2 |
| Infinite canvas & Minimap | **PASS** | `DesignCanvas.tsx`, `renderer.ts` | Infinite world plane with grid + interactive Canvas Minimap HUD | Scrollbars | `studio.spec.ts`, `BATCH2-UX` | Playwright E2E | P0 |
| Zoom & pan | **PASS** | `DesignCanvas.tsx:606-625`, `TopBar.tsx` | Wheel zoom anchored at cursor, `Space+drag`, Hand `H`, Zoom dropdown | Smooth inertia | `studio.spec.ts:126` | Playwright E2E | P0 |
| Fit selection & fit screen | **PASS** | `useDesignStore.ts`, `App.tsx` | `Shift+1` fits page bounds, `Shift+2` fits selection bounds | — | `App.tsx`, `useDesignStore.ts` | Source + E2E shortcuts | P1 |
| Rulers & guides | **PASS** | `renderer.ts`, `geometry.ts`, `DesignCanvas.tsx`, `RightInspector.tsx` | Toggleable pixel Rulers, persistent `page.guides` created via ruler click or Inspector + guide snapping (`computeSnapGuides`) | Drag-to-move existing guide handle directly on ruler | `regression-phase2.spec.ts:131`, `ops-and-presets.test.ts` | Playwright E2E + Vitest | P1 |
| Grids & snapping | **PASS** | `renderer.ts`, `geometry.ts` | Toggleable dot/pixel grid + smart edge/center & custom-guide snap guides (`computeSnapGuides`) | Grid-step snapping toggle | `engine.test.ts:48`, `ops-and-presets.test.ts` | Vitest unit | P1 |
| Toolbar & sidebars | **PASS** | `TopBar.tsx`, `LeftSidebar.tsx`, `RightInspector.tsx`, `App.tsx` | Top toolstrip, left Pages/Layers/Assets/Tokens, right Design/Prototype/Inspect, bottom status bar + shortcuts trigger | Panel drag-resizing | `studio.spec.ts`, `UX-01` | Playwright E2E | P1 |
| Context menus | **PASS** | `DesignCanvas.tsx` | Right-click canvas menu (Copy, Paste, Duplicate, Group/Ungroup, Bring/Send, Delete) | Layer row right-click menu | — | Source verified | P1 |
| Command palette & shortcuts | **PASS** | `CommandPalette.tsx`, `App.tsx` | `⌘/Ctrl+K` searchable modal, Keyboard Shortcuts dialog (`Shortcuts (?)`), single-key & modifier shortcuts | Custom key remapping | `studio.spec.ts:130`, `regression-phase2.spec.ts` | Playwright E2E | P1 |
| Undo & redo | **PASS** | `useDesignStore.ts`, `DesignCanvas.tsx` | `⌘Z` / `⌘⇧Z` records O(1) immutable snapshots across ops, pointer drags/resizes, property edits & vector handle edits + broadcasts WS sync | Per-peer isolated undo | `journeys-t1-t10.spec.ts:88`, `regression-phase2.spec.ts` | Playwright E2E | P0 |
| Selection history | **NOT_IMPLEMENTED** | — | History tracks document mutations only | Selection-only stack | — | Source inspection | P4 |

## B. Drawing Tools

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Selection (`V`) | **PASS** | `DesignCanvas.tsx`, `geometry.ts` | Click, Shift multi-select, marquee drag | Deep Ctrl+click bypass | `studio.spec.ts` | Playwright E2E | P0 |
| Frame (`F`), Rect (`R`), Ellipse (`O`), Line (`L`) | **PASS** | `DesignCanvas.tsx`, `renderer.ts` | Interactive drag creation, hit-testing, SVG/Canvas render | Interactive arc sweep | `studio.spec.ts` | Playwright E2E | P0 |
| Arrow (`Shift+L`), Polygon (`Shift+Y`), Star (`Shift+S`) | **PASS** | `DesignCanvas.tsx`, `renderer.ts`, `export.ts` | Interactive draw, configurable `sides`/`innerRadiusRatio`, SVG export | Live canvas vertex handles | `journeys-t1-t10.spec.ts:59`, `ops-and-presets.test.ts:272` | Playwright E2E + Vitest | P1 |
| Pen (`P`) & Pencil (`Shift+P`) | **PASS** | `DesignCanvas.tsx`, `renderer.ts`, `export.ts`, `RightInspector.tsx` | Pen click + drag cubic Bézier `cp1`/`cp2` handles, Vector Node Edit Mode (anchor & handle dragging), Smooth Curve, Close Path & SVG `C` export; freehand Pencil stroke | Knife tool, brush pressure | `regression-phase2.spec.ts:59`, `ops-and-presets.test.ts` | Playwright E2E + Vitest | P2 |
| Boolean operations (Union / Subtract / Intersect / Exclude) | **PASS** | `client/src/engine/boolean.ts`, `RightInspector.tsx`, `ops.ts` | Real polygon/curve Boolean CSG producing editable multi-contour `path` nodes (`evenodd` fill rule) synced via `replace_nodes_with` | Non-destructive live boolean group wrapper | `regression-phase2.spec.ts:104`, `ops-and-presets.test.ts` | Playwright E2E + Vitest | P2 |
| Path flatten / Outline stroke / Arc sweep | **NOT_IMPLEMENTED** | — | Polylines/Bézier contours render & clip | Dedicated Flatten/Outline stroke commands | — | Source inspection | P3 |
| Text (`T`) | **PASS** | `DesignCanvas.tsx`, `renderer.ts` | Single click creates inline-editable text node cleanly | Text on path | `journeys-t1-t10.spec.ts:66` | Playwright E2E | P1 |
| Image upload | **PASS** | `TopBar.tsx`, `renderer.ts`, `export.ts`, `validation.ts` | Validates PNG/JPEG/WebP data URL (`<= 1.5 MB`), renders clipped on canvas & SVG | Crop handles | `TopBar.tsx`, `validation.ts` | Source + sanitizer | P1 |
| Video & Eyedropper | **NOT_IMPLEMENTED** | — | Not present | Video playback, color sampler | — | Source inspection | P4 |

## C. Selection & Transformations

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Single, Multi & Nested selection | **PASS** | `DesignCanvas.tsx`, `LeftSidebar.tsx`, `geometry.ts` | Click, Shift+click, nested child hit testing inside frames | Frame title double-click isolate | `engine.test.ts:12`, `journeys-t1-t10.spec.ts` | Vitest + E2E | P0 |
| Move, Resize, Rotate, Flip (`flipX`/`flipY`) | **PASS** | `DesignCanvas.tsx`, `RightInspector.tsx`, `geometry.ts`, `renderer.ts` | 8 resize handles, resize edge/guide snap (`computeResizeSnap`), on-canvas top rotation handle (`Shift` 15° snap), rotated AABB hit-testing & Inspector X/Y/W/H/Rot/Flip | Free skew transform | `journeys-t1-t10.spec.ts:75`, `engine.test.ts` | Playwright + Vitest | P1 |
| Align, Distribute & Tidy Up | **PASS** | `useDesignStore.ts`, `RightInspector.tsx` | Multi-select Align + Distribute H/V (3+) + Tidy Up uniform spacing (`tidyUpSelected`) | Interactive smart-spacing canvas handles | `journeys-t1-t10.spec.ts:81`, `BATCH2-UX` | Playwright E2E | P1 |
| Nudge (`Arrow` / `Shift+Arrow`) | **PASS** | `App.tsx` | Moves unlocked selection by `1px` or `10px` | — | `App.tsx` | Source verified | P1 |
| Lock, Hide, Reorder, Group/Ungroup, Duplicate, Copy/Paste | **PASS** | `LeftSidebar.tsx`, `ops.ts`, `clipboardParser.ts` | Tree collapse/expand, DnD reparenting, layer context menu + Figma SVG/JSON clipboard reconstruction & PNG fallback warning | Binary `.fig` paste without SVG payload | `journeys-t1-t10.spec.ts:82`, `BATCH6-CLIPBOARD` | Playwright + Vitest | P1 |
| Smart selection / Scale tool (`K`) | **NOT_IMPLEMENTED** | — | Uniform scaling via W/H handles only | Dedicated Scale tool & smart spacing handles | — | Source inspection | P3 |

## D & E. Frames, Responsive Design & Auto Layout

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Preset & custom frames, Nested frames, `clipsContent` | **PASS** | `shared/src/presets.ts`, `RightInspector.tsx`, `renderer.ts` | 6 device presets (`iPhone 16`, `Desktop 1440`, etc.), nested frames, canvas clip | Overflow scroll on canvas | `studio.spec.ts`, `engine.test.ts` | Playwright + Vitest | P1 |
| Auto Layout (Row, Column, Grid, Wrap, Padding, Align, Hug/Fill, Constraints, Min/Max) | **PASS** | `geometry.ts`, `RightInspector.tsx`, `useDesignStore.ts` | `horizontal`, `vertical`, `grid` tracks, `wrap` lines, 4-side padding, `absolute` exclusion, `min`/`max` bounds, bottom-up nested reflow & parent-resize `constraints` | Mixed baseline typography alignment | `regression-phase2.spec.ts` (`P2-AL-01`), `ops-and-presets.test.ts` | Playwright + Vitest | P1 |
| Layout grids / Grid styles | **PASS** | `renderer.ts`, `RightInspector.tsx`, `LeftSidebar.tsx` | Per-frame `columns` / `rows` / `grid` overlays rendered on canvas + reusable `grid` styles | Multi-grid stack UI per frame | `renderer.ts`, `RightInspector.tsx` | Source + build verified | P2 |

## F & G. Typography & Design Properties

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Text create, edit, Font family, Size, Weight, Line height, Letter spacing, Align, Underline/Strike | **PASS** | `RightInspector.tsx`, `renderer.ts`, `export.ts` | All controls live update canvas, SVG export, and Prototype preview | Custom uploaded fonts, Lists, Paragraph spacing, Variable/OpenType, Text clipping ellipsis | `journeys-t1-t10.spec.ts:66` | Playwright E2E | P1 |
| Solid fills, Linear gradients, Stroke color/width, Corner radius, Drop shadow, Opacity | **PASS** | `RightInspector.tsx`, `renderer.ts` | Verified end-to-end across Inspector, Canvas, SVG, PNG | Multiple fill/stroke/effect stack UI, Radial/Angular gradients, Independent corners, Inner shadow, Blur, Blend modes | `studio.spec.ts:76` | Playwright E2E | P2 |

## H, I & J. Media, Components & Design Systems / Variables

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Image upload & asset export | **PASS** | `TopBar.tsx`, `renderer.ts`, `export.ts` | Uploads PNG/JPEG/WebP safely & exports inside SVG/PNG/PDF | Masking, Crop UI, SVG DOM parser import, GIF playback | `TopBar.tsx`, `validation.ts` | Source verified | P2 |
| Main Components, Variants, Props, Overrides, Library & Code Connect | **PASS** | `useDesignStore.ts`, `LeftSidebar.tsx`, `DevInspectPanel.tsx`, `ops.ts` | Instances, variants, Boolean/Text props, swap/detach, library publish + usage counts, and Code Connect component mappings wired into Codegen & MCP | Shared cross-account cloud asset hub | `code-connect.test.ts`, `BATCH8-CODECONNECT` | Playwright + Vitest | P1 |
| Styles & Design Variables (Color/Spacing/Radius/Shadow/Typography + Aliases) | **PASS** | `shared/src/ops.ts`, `LeftSidebar.tsx`, `RightInspector.tsx` | Reusable Styles, Light/Dark Variable Collections, 8 variable types, cycle-guarded variable aliases & CSS tokens | Complex numeric math expressions | `code-connect.test.ts`, `BATCH8-CODECONNECT` | Playwright + Vitest | P1 |

## K & L. Prototyping & Collaboration

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Prototyping (`Click`/`Hover`/`Drag`/`Key`, `Smart Animate`, `Set Variable`, Flows, Scroll, Bezels) | **PASS** | `RightInspector.tsx`, `PrototypePlayer.tsx`, `validation.ts` | Interactive hotspots, conditional variable actions, named Flows, `overflowScroll` frames, Smart Animate interpolation, custom `durationMs`/easing & Device Bezels | Curve spring physics path editor | `journeys-t1-t10.spec.ts:154`, `regression-phase2.spec.ts` (`P3-PROTO-01`) | Playwright + Vitest | P3 |
| Real-time WS presence, cursors, edits, comments & auto-reconnect | **PASS** | `server/src/collab.ts`, `useDesignStore.ts` | Multi-peer WS sync, cursors, comments, online/offline WS auto-reconnect, offline op queue replay & server `recentOps` idempotent dedup + concurrent convergence | CRDT string-level text merge, Replies/@mentions, Per-doc ACLs, Branching | `regression-phase2.spec.ts:340`, `collab-and-persistence.test.ts` | Playwright + Vitest | P3 |

## M, N & O. Import/Export, Handoff, Accessibility & Stability

| Feature | Status | Relevant Source Files | Actual Behavior | Missing Behavior | Test Case | Evidence | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| PNG (`@1x/@2x/@3x`), JPG, SVG, PDF, Batch Frames & Developer Handoff ZIP | **PASS** | `App.tsx`, `export.ts`, `handoffPackage.ts`, `DevInspectPanel.tsx` | Multi-scale PNG/JPG/SVG/PDF, Batch Frames ZIP, Design Tokens JSON, Complete Handoff Package ZIP, Focus View, 15-Target Codegen & `@craftpad/mcp` Server | Automated Figma cloud two-way sync | `handoff.test.ts`, `codegen.test.ts`, `mcp.test.ts`, `BATCH4/5/9` | Playwright + Vitest | P0 |
| Figma Migration (API, Bridge Plugin, SVG Parser, Import Report) | **PASS** | `shared/src/import/*`, `server/src/figma.ts`, `figma-plugin/`, `ImportModal.tsx` | Figma REST API v1 proxy, `.craftpad.json` Bridge Plugin, SVG DOM parser (`path` curves + shapes + text), Import Quality Report & failed asset retry | Encrypted binary `.fig` local file decoding | `figma-import.test.ts`, `import.test.ts`, `clipboard-and-plugin.test.ts`, `BATCH5-IMPORT` | Playwright + Vitest | P1 |
| Version History & Restore | **PASS** | `App.tsx`, `useDesignStore.ts` | Named checkpoints persisted locally + one-click restore synced to server | Server-side central revision history | `App.tsx`, `useDesignStore.ts` | Source verified | P3 |
| Security, Input Validation, Persistence & Large Project Perf (1,000+ objects) | **PASS** | `shared/src/validation.ts`, `ops.ts`, `store.ts`, `app.ts` | Strict sanitizer, CSRF, CORS, CSWSH blocks, shallow-copy ops, coalesced writes, 1,002-node E2E verified | Per-doc workspace isolation / OIDC auth (scoped in `cloud-readiness.md`) | `security.test.ts`, `journeys-t1-t10.spec.ts:214` | Vitest + Playwright | P0 |
