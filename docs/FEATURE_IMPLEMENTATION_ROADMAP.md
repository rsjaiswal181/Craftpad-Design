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

## P2 — Professional Design Systems & Vector Depth (**Partially Completed**)
- [x] Components: Multi-layer instance cloning, live master propagation, instance overrides (`overriddenFields`), `Detach Instance`
- [ ] Vector Bezier handles (`cp1`/`cp2`), anchor editing mode, and Boolean operations (Union / Subtract / Intersect / Exclude)
- [ ] Color, Typography & Effect Variables/Styles collections with multi-mode theme tokens
- [ ] Multi-fill, multi-stroke, stroke alignment (inside/center/outside), Inner Shadow, Layer Blur, Background Blur, Radial/Angular gradients

## P3 — Advanced Prototyping, Collaboration & Handoff (**Partially Completed**)
- [x] Prototype runtime: `On Click` / `On Hover` triggers, `Navigate` / `Back` / `Overlay`, `Dissolve` & `Slide Left` animations
- [x] Export PNG, SVG, `%PDF-1.4`, CSS tokens, and local Version Checkpoints
- [ ] CRDT engine (e.g. Yjs) for deterministic concurrent offline/online conflict merging
- [ ] Frame-level overflow scrolling, Smart Animate interpolation, SVG file parser import

## P4 — Platform & Cloud Expansion
- [ ] Provision Apple Developer ID notarization & Windows Authenticode certificates in GitHub Secrets (`v1.1.0` signed installers)
- [ ] Multi-tenant SaaS tier: OIDC auth, PostgreSQL persistence, workspace/document RBAC, S3 assets per [deployment/cloud-readiness.md](deployment/cloud-readiness.md)
- [ ] Plugin sandbox API, presentation deck mode, Linux `.AppImage`/`.deb` builds
