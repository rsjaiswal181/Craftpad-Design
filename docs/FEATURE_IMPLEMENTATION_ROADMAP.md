# craftPadDesign — Prioritized Feature Implementation Roadmap

## P0 — Critical Stability, Security & Data Safety (**Completed**)
- [x] Fix concurrent `ProjectStore` write collision & add write coalescing + close flush (`server/src/store.ts`)
- [x] Eliminate full-document `structuredClone(doc)` bottleneck (`shared/src/ops.ts`)
- [x] Fix drag/resize Undo snapshot recording & WebSocket Undo/Redo sync (`DesignCanvas.tsx`, `collab.ts`, `useDesignStore.ts`)
- [x] Implement WebSocket auto-reconnect with exponential backoff
- [x] Fix WebSocket `?token=` query-string leak & validate `.craftpad` `components` schema
- [x] Implement real `Zoom to Fit` (`Shift+1`), `Zoom to Selection` (`Shift+2`), and dynamic bounding-box PNG export

## P1 — Core Design Editor Workflows (**Completed**)
- [x] Drawing tools: Frame, Rect, Ellipse, Line, Arrow, Polygon, Star, Pen, Pencil, Text, Raster Image upload
- [x] Selection & transforms: Multi-select Align (6 axes), Distribute (H/V), Flip H/V, Arrow-key Nudge, Copy/Paste, Group/Ungroup
- [x] Layers & Navigation: Layer Search, inline rename, Forward/Backward reorder, New Page starter frame, dot grid, toggleable Rulers, Context Menu, Bottom Status Bar
- [x] Typography & Auto Layout: Font Family, Line Height, Letter Spacing, Align, Underline/Strikethrough, Full Auto Layout Padding/Main Align/Cross Align/`Hug Contents`/`Fill Container`

## P2 — Professional Design Systems & Vector Depth (**Completed Core Vector & Component Mechanics**)
- [x] Components: Multi-layer instance cloning (`sourceNodeId`), live master & child propagation, instance overrides (`overriddenFields`), `Detach Instance`
- [x] Vector Bézier pen handles (`cp1`/`cp2`), Vector Node Edit Mode (anchor & handle dragging), Smooth Curve, and Boolean operations (`Union` / `Subtract` / `Intersect` / `Exclude` via `boolean.ts`)
- [x] Persistent horizontal/vertical Page Guides with custom-guide snapping (`set_page_guides`)
- [x] Color, Typography & Effect Variables/Styles collections with multi-mode theme tokens (`v1.1.0` — `col_theme`, `Light`/`Dark` modes, `syncAllBoundTokens`)
- [x] Component Variants, Boolean/Text exposed properties, `Swap Instance` & frame `LayoutGrids` (`v1.1.0`)
- [x] Advanced Auto Layout: Grid (`gridColumns`), Wrap (`layoutWrap`), 4-side padding, `absolute` positioning, `min`/`max` clamping, bottom-up nested reflow & responsive parent-resize constraints (`v1.1.0`)
- [ ] Multi-fill, multi-stroke, stroke alignment (inside/center/outside), Inner Shadow, Layer Blur, Background Blur, Radial/Angular gradients

## P3 — Advanced Prototyping, Collaboration & Handoff (**Completed `v1.1.0` Core Workflows**)
- [x] Prototype runtime: `On Click` / `On Hover` / `On Drag` / `Key Press` triggers, `Navigate` / `Back` / `Overlay` / `Set Variable` actions, conditional checks, `Smart Animate` interpolation, configurable easing/duration, named Flows, frame `overflowScroll`, & Device Bezels
- [x] Developer Handoff & Exports: full typography/grid/token CSS codegen (`exportNodeToCss`), single-node SVG (`exportNodeToSvg`), `@1x`/`@2x` PNG & PDF selected-frame download, spacing offsets, and persistent `devStatus` / `devNote` annotations
- [x] Idempotent WS `opId` deduplication, concurrent peer convergence & automatic offline op-queue replay on reconnect
- [ ] SVG DOM parser import, CRDT rich-text character merge

## P4 — Platform & Cloud Expansion
- [ ] Provision Apple Developer ID notarization & Windows Authenticode certificates in GitHub Secrets (`v1.1.0` signed installers)
- [ ] Multi-tenant SaaS tier: OIDC auth, PostgreSQL persistence, workspace/document RBAC, S3 assets per [deployment/cloud-readiness.md](deployment/cloud-readiness.md)
- [ ] Plugin sandbox API, presentation deck mode, Linux `.AppImage`/`.deb` builds
