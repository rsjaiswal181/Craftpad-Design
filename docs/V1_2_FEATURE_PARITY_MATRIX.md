# craftPadDesign v1.2 — Baseline Feature Audit & Parity Matrix (`v1.1.0` Baseline)

Every capability required for **v1.2.0** is audited against actual source files in `v1.1.0` (`7cc92ae`) and classified strictly as:
**IMPLEMENTED** | **PARTIAL** | **NOT_IMPLEMENTED** | **BLOCKED** | **NOT_TESTED**.

---

## 1. Phase 1 — Design Editor & UX Layout

| Capability | Status | Existing Implementation (`v1.1.0`) | Gap for `v1.2.0` | Target Batch |
| :--- | :--- | :--- | :--- | :--- |
| Left Sidebar (Pages, Layers, Assets, Tokens, Search) | **PARTIAL** | `LeftSidebar.tsx` has Pages, Layers, Assets, Tokens, Search, Lock/Hide | Missing collapse/expand tree chevrons, layer drag-drop reorder, layer context menu, Libraries view | Batch 2 |
| Center Canvas (Zoom/Pan, Rulers, Guides, Handles, Grid) | **PARTIAL** | `DesignCanvas.tsx`, `renderer.ts`, `geometry.ts` support infinite canvas, smart guides, top rotation handle | Missing multi-selection outer bounding box, Section frames, Canvas Minimap, resizable panels | Batch 2 |
| Right Sidebar (`Design` / `Prototype` / `Inspect`) | **IMPLEMENTED** | `RightInspector.tsx` separates `design`, `prototype`, `inspect` tabs cleanly | Expand `inspect` into full Dev Mode + Box Model + Codegen | Batch 3–4 |
| Top Toolbar Tools (`Select`, `Frame`, Shapes, `Pen`, `Pencil`, `Text`, `Comment`, `Hand`, `Image`, `Component`, `Boolean`) | **PARTIAL** | `TopBar.tsx` exposes core drawing/boolean/export/present controls | Missing `Section` tool, explicit toolbar `Dev Mode (Shift+D)` toggle, tooltips | Batch 2–3 |
| Selection & Editing (Multi-select, Move, Resize, Rotate, Flip, Group, Align, Distribute) | **PARTIAL** | All core transforms work (`useDesignStore.ts`, `DesignCanvas.tsx`) | Missing image Crop mode, Tidy Up uniform spacing, Section drag grouping | Batch 2 |

---

## 2. Phase 2 — Import from Figma & Migration

| Capability | Status | Existing Implementation (`v1.1.0`) | Gap for `v1.2.0` | Target Batch |
| :--- | :--- | :--- | :--- | :--- |
| Import Dashboard Modal | **NOT_IMPLEMENTED** | Only `.craftpad` raw JSON upload button exists in `WorkspaceHub.tsx` | Unified modal with URL/Token, `.craftpad.json`, Clipboard, SVG/PNG/PDF & Plugin guide | Batch 5 |
| Figma REST API Integration & Node Mapper | **NOT_IMPLEMENTED** | None | `server/src/figma.ts` proxy + pure normalizer mapping Figma `DOCUMENT`/`CANVAS`/`FRAME`/`TEXT`/`VECTOR`/`COMPONENT` → `DesignDocument` | Batch 5 |
| Standard SVG / PNG / PDF Import | **PARTIAL** | Base64 PNG/JPEG/WebP image upload in `TopBar.tsx` | Missing true SVG DOM parser into editable native vector/shape/text nodes; PDF preview/image placement | Batch 5 |
| Figma Clipboard Copy/Paste Reconstruction | **NOT_IMPLEMENTED** | Internal clipboard (`copySelected`/`pasteClipboard`) only | Browser `paste` parser handling Figma HTML/SVG metadata & explicit PNG fallback | Batch 6 |
| Figma Export Bridge Plugin (`figma-plugin/`) | **NOT_IMPLEMENTED** | None | Standalone plugin exporting `.craftpad.json` interchange bundle + assets + manifest | Batch 6 |
| Import Quality Report (Counts, Warnings, Retry Assets) | **NOT_IMPLEMENTED** | None | Post-import report modal summarizing pages/frames/layers/warnings/failures | Batch 5 |

---

## 3. Phase 3 — Complete Developer Mode

| Capability | Status | Existing Implementation (`v1.1.0`) | Gap for `v1.2.0` | Target Batch |
| :--- | :--- | :--- | :--- | :--- |
| Dedicated Dev Mode (`Shift+D`) with Canvas Lock | **NOT_IMPLEMENTED** | `mode === 'inspect'` exists in `RightInspector.tsx` without locking canvas drags | Dedicated toolbar toggle + read-only editing lock + measurement overlay mode | Batch 3 |
| Full Structured Inspect Cards (General, Layout, Spacing, Appearance, Typography, Component, Prototype) | **PARTIAL** | Size, position, parent offsets, token names, `devStatus`, `devNote` shown | Needs full grouped sections, readable tables, copyable values | Batch 3 |
| Interactive Visual Box Model + Canvas Distance Calipers | **NOT_IMPLEMENTED** | Static parent T/R/B/L string only | Interactive visual Content/Padding/Border/Margin diagram + live canvas measurement lines between 2 objects | Batch 3 |
| Unit Conversion (`px`, `rem`, `%`) & Properties / Code Split | **NOT_IMPLEMENTED** | Hardcoded `px` only | Non-mutating unit converter across Inspect + Codegen | Batch 3 |
| Focus View Isolation | **NOT_IMPLEMENTED** | None | Isolate selected Frame/Component in canvas without mutating document | Batch 3 |
| 5-Stage Dev Status (`draft` → `completed`) & Version Comparison | **PARTIAL** | 4-state `devStatus` (`none/ready/in-progress/changes-requested`) + local checkpoints | Add `draft`/`in-development`/`completed` + property diff view across saved checkpoints | Batch 3 |
| Component Playground | **NOT_IMPLEMENTED** | None | Temporary isolated preview toggling variants/props/modes without mutating doc | Batch 3 |

---

## 4. Phase 4 — Design-to-Code Engine

| Capability | Status | Existing Implementation (`v1.1.0`) | Gap for `v1.2.0` | Target Batch |
| :--- | :--- | :--- | :--- | :--- |
| Multi-Target Code Generation (11 Web + 5 Mobile targets) | **PARTIAL** | Single-node `exportNodeToCss()` and `exportNodeToSvg()` (`client/src/engine/export.ts`) | Adapter engine for `HTML/CSS`, `JS`, `React`, `React+TS`, `Next.js`, `Vue`, `Nuxt`, `Angular`, `Svelte`, `Tailwind`, `React Native`, `React Native+TS`, `Flutter`, `SwiftUI`, `Jetpack Compose` | Batch 4 |
| Codegen UI Panel (File Tree, Syntax Highlight, ZIP, Live Preview) | **NOT_IMPLEMENTED** | Basic single `<pre><code>` snippet in `RightInspector.tsx` | Interactive multi-file panel with ZIP bundle export & HTML/React live preview | Batch 4 |
| Semantic Hierarchy, Auto Layout Flex/Grid, Reusable Subcomponents | **NOT_IMPLEMENTED** | Flat CSS rule dump per node | Recursive AST emitting flex/grid styles, reusable component files, semantic tags, alt/aria attributes | Batch 4 |

---

## 5. Phase 5–7 — MCP Server, Code Connect & Handoff

| Capability | Status | Existing Implementation (`v1.1.0`) | Gap for `v1.2.0` | Target Batch |
| :--- | :--- | :--- | :--- | :--- |
| Independent `packages/craftpad-mcp` Server (`stdio` + Streamable HTTP) | **NOT_IMPLEMENTED** | No MCP workspace or `@modelcontextprotocol/sdk` dependency | Standalone package with auth, RBAC, rate limits, 25+ tools, resources & prompts | Batch 7 |
| Design System Variables (Spacing, Radius, Shadow, Typography, Aliases) & Libraries | **PARTIAL** | `Color`/`Number`/`String`/`Boolean` variables + Light/Dark modes & Styles (`v1.1.0`) | Extend variable types, alias resolution, library publish/update & usage refs | Batch 8 |
| Code Connect (`codeMappings` Design ↔ Real Repo Component) | **NOT_IMPLEMENTED** | None | Mapping store, validator, inspector UI, Codegen & MCP integration | Batch 8 |
| Multi-Scale `@1x/@2x/@3x`, JPG, Multi-Frame & Full Handoff Package ZIP | **PARTIAL** | `@1x`/`@2x` PNG, SVG, `%PDF-1.4`, `.craftpad` (`App.tsx`, `export.ts`) | Add JPG, `@3x`, multi-frame batch & structured Handoff ZIP + README | Batch 9 |
