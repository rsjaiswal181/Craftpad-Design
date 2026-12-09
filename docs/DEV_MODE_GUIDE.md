# Developer Mode & Inspect Guide (`craftPadDesign v1.2.0`)

Press **`Shift + D`** or click **Dev Mode** in the top toolbar to switch the studio into engineering handoff mode (`client/src/components/DevInspectPanel.tsx`).

## Key Capabilities

1. **Read-Only Canvas Lock:** Prevents accidental moves, draws, or property mutations on the canvas while inspecting layers.
2. **Focus View Isolation:** Click **Isolate Selection** (or exit cleanly with **Exit Focus View**) to dim/hide unrelated frames while inspecting a target frame or component hierarchy.
3. **Interactive Visual Box Model & Distance Calipers:**
   - Hover over sibling or nested layers to render live red pixel measurement lines directly on the canvas (`renderer.ts`).
   - View exact `Content` + `Padding` + `Border` + `Parent Offset (T/R/B/L)` in the Box Model diagram.
4. **Non-Mutating Unit Switcher (`px` / `rem` / `%`):**
   - Instantly converts width, height, padding, gap, corner radius, and font sizes without modifying document JSON (`formatCssUnit`).
5. **Properties vs. Code Sub-views:**
   - **Properties:** Grouped cards for General, Layout & Auto Layout, Spacing & Bounds, Appearance (fills, gradients, strokes, shadows), Typography, Components & Tokens, **Code Connect**, Prototype Specs, and Saved Version Property Diffs.
   - **Code:** Hosts the interactive **15-Target Design-to-Code Generator** (`CodegenPanel.tsx`), individual CSS/SVG blocks, and single-click Asset Exports (`PNG @1x/@2x/@3x`, `JPG`, `SVG`, `PDF`, and `Download Developer Handoff ZIP`).
6. **5-Stage Ready-for-Dev Status & Notes:** Track engineering status (`None`, `Draft`, `In Progress`, `Ready for Dev`, `In Development`, `Completed`, `Changes Requested`) alongside persisted `devNote` implementation guidance.
7. **Isolated Component Playground:** Experiment safely with Component Variants, Theme Modes (`Light`/`Dark`), Boolean flags, and Text overrides without mutating saved document state.
