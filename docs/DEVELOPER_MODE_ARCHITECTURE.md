# craftPadDesign — Developer Mode & Design-to-Code Architecture

## 1. Dev Mode Shell & Safety Model

When **Dev Mode (`Shift+D`)** is active:
- **Canvas Read-Only Guard (`DesignCanvas.tsx`):** Disables accidental drag-move, resize, rotation, shape drawing, text insertion, and deletion while allowing **selection**, **panning**, **zooming**, **hovering measurement lines**, and **Focus View isolation**.
- **Measurement Overlay (`renderer.ts`):** Selecting object A and hovering object B renders crisp pixel distance guides (top/bottom/left/right edge offsets + sibling gaps) directly on the canvas overlay, respecting the active display unit (`px` / `rem` / `%`).
- **Focus View (`App.tsx` / `DesignCanvas.tsx`):** Hides sibling root frames on canvas cleanly via ephemeral viewport state (`focusNodeId`) with a prominent **Exit Focus View** chip—zero mutation to `doc.pages` or `doc.nodes`.

---

## 2. Visual Box Model & Structured Inspection (`RightInspector.tsx`)

The **Inspect** workspace switches cleanly between **Properties View** and **Code View** with a non-mutating **Unit Selector** (`px`, `rem` at `16px` base, `%` relative to parent container):

1. **Interactive Visual Box Model:** Nested concentric diagram rendering **Margin / Parent Offset → Border → Padding → Content (`W × H`)** with click-to-copy values.
2. **7 Structured Property Cards:** General (ID, type, parent, visibility, lock), Layout (direction, wrap, grid tracks, min/max, constraints, overflow), Spacing (parent distances & sibling padding), Appearance (fills, gradients, strokes, shadows, radius, opacity), Typography (font family, weight, size, line height, letter spacing, align, transform, decoration), Components (main component, variant properties, prop values, overrides, linked variables & Code Connect link), and Prototype specs.
3. **5-Stage Handoff Workflow & Diff:** `devStatus` (`draft`, `in-progress`, `ready-for-development`, `in-development`, `completed`) + `devNote` persisted on `DesignNode`, paired with a live property diff against saved `VersionSnapshot` entries.
4. **Isolated Component Playground:** Ephemeral React state allowing developers to toggle component variants, Boolean props, Text props, and Light/Dark variable modes against a cloned subtree preview without modifying the underlying project file.

---

## 3. Extensible Multi-Target Code Generation Engine (`client/src/engine/codegen/`)

All code generation flows through a shared intermediate layout & token analyzer:

```
DesignDocument + Scope (Node / Multi-select / Frame / Page / Project)
   │
   ▼  [CodegenIR Builder] — resolves Auto Layout (Flex/Grid), Constraints, Code Connect mappings, Design Tokens & Semantic Tags
   │
   ├── Web Adapters ───▶ HTML/CSS · JavaScript · React · React+TS · Next.js · Vue · Nuxt · Angular · Svelte · Tailwind CSS
   └── Mobile Adapters ─▶ React Native · React Native+TS · Flutter (Dart) · SwiftUI · Android Jetpack Compose
```

### Generation Guarantees
- **Semantic Structure:** Frames with Auto Layout emit native CSS Flexbox (`display: flex; flex-direction; gap; padding; justify-content; align-items; flex-wrap`) or CSS Grid (`display: grid; grid-template-columns`), avoiding hardcoded absolute positioning whenever flow layout exists.
- **Component Decomposition:** Reusable `component` / `instance` nodes extract modular subcomponent files OR emit user-configured **Code Connect** imports/JSX tags (`codeMappings`) with prop/variant translation. Broken mappings trigger clear warnings and fall back cleanly to generated components.
- **Developer Controls:** Framework selector, TS/JS language toggle, CSS Modules / Tailwind / Inline styling option, design-token CSS/variable usage, Code Connect toggle, multi-file tree viewer, syntax highlighting, single-file export, and ZIP bundle export.
