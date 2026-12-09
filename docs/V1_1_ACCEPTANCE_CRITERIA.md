# craftPadDesign v1.1 — Batch Acceptance Criteria

Every batch MUST pass `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration`, `npm run build`, and `npm run test:e2e` before the next batch begins.

## Step 2 — P0 Editor Reliability
- **Rotation & Bounding Boxes:** `getAbsoluteBounds(nodes, id, includeRotation)` computes exact outer AABB extents for rotated nodes (`rotation !== 0`), hit-tests rotated frames/shapes accurately, and renders rotated objects consistently on Canvas & SVG.
- **Resize Snapping & Rotation Handle:** Resizing any edge/corner handle snaps cleanly to sibling bounds & page guides (`computeResizeSnap`), and dragging a top rotation knob updates `rotation` with single pre-drag Undo snapshot.
- **Page Lifecycle:** Users can rename and delete pages (when `pages.length > 1`) via `LeftSidebar` with `⌘Z` Undo support.
- **Keystroke Undo Coalescing:** Rapidly typing consecutive characters into `#node-name` or numeric Inspector inputs (`< 450 ms`) merges cleanly into 1 Undo snapshot instead of fragmenting history.
- **Server Performance:** `ProjectStore` avoids redundant `structuredClone()` on already-immutable documents while keeping `getProject()` caller isolation safe.

## Step 3 — P1 Design System
- **Backward Compatibility:** Loading existing `v1.0.x` `.craftpad` documents (`validateDesignDocument`) succeeds without requiring `styles` or `variableCollections` fields (defaults to empty collections cleanly).
- **Styles & Variables:** Users can create, edit, apply, and delete Color/Typography/Effect/Grid styles and Variable Collections with at least 2 modes (`Light`, `Dark`). Editing a variable value or switching the page/document active mode immediately updates all bound canvas nodes AND SVG/CSS exports.
- **Component Variants & Props:** Components support exposed Text and Boolean visibility properties plus `variantProperties` + visual Variant switching and `Swap Instance` dropdown inside `RightInspector`.

## Step 4 — P2 Advanced Auto Layout
- **1D + Wrap + Grid:** `computeAutoLayoutPatches` handles `horizontal`, `vertical` (including `wrap: 'wrap'` multi-line row/col packing), `grid` (`gridColumns`), per-side padding UI, `absolute` excluded children, `min/max` clamping, and recursive nested Auto Layout propagation.
- **Constraints:** Resizing a parent container recalculates non-Auto-Layout children honoring horizontal/vertical `constraints` (`left/right/center/stretch/scale` & `top/bottom/center/stretch/scale`).

## Step 5 — P3 Prototyping
- **Triggers & Actions:** `PrototypePlayer` executes `on-click`, `on-hover`, `on-drag`, and `on-key` triggers, plus `set-variable` actions and conditional branches.
- **Flows, Smart Animate & Preview:** Flow selector switches starting frames cleanly; Smart Animate interpolates shared-name elements smoothly across transitions using configurable `durationMs` and `easing`; frames support overflow scrolling and Mobile/Desktop device preview frames.

## Step 6 — P4 Developer Handoff
- **Accurate Inspect Output:** `exportNodeToCss()` includes typography (`font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-align`), gradient/solid fills, borders, shadows, and Auto Layout CSS (`flex-wrap`, `grid-template-columns`, `gap`, exact `padding`).
- **Per-Selection Exports & Annotations:** Inspect tab shows exact box dimensions, spacing distances, bound token names, per-node SVG code (`exportNodeToSvg`), Download Selected PNG/SVG buttons, and editable Developer Status/Notes persisted on the node.

## Step 7–10 — Product Experience, QA & Release `v1.1.0`
- Dashboard supports search filtering across recent projects; Keyboard Shortcuts modal opens cleanly from TopBar/Command Palette; 4+ starter templates exist cleanly; `v1.1.0` release builds macOS DMG + Windows EXE cleanly without modifying `v1.0.4`.
