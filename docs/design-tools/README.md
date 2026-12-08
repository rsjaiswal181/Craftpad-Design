# Design Tools Reference

Every tool documented below corresponds directly to the implemented engine in `client/src/engine/`, `client/src/components/`, and `shared/src/`.

![Infinite Canvas Overview](../assets/screenshots/infinite-canvas.png)

## Creation & Navigation Tools

| Tool | Shortcut | Capabilities |
| :--- | :--- | :--- |
| **Move / Select** | `V` | Click select, `Shift+Click` multi-select, drag marquee box, drag resize handles, smart alignment snap guides, double-click text edit |
| **Frame** | `F` | Artboard container with optional clipping (`clipsContent`), drop shadow, and Device Frame Presets |
| **Rectangle** | `R` | Rectangular shape with fill, stroke, corner radius, opacity, and drop shadow |
| **Ellipse** | `O` | Circular/oval geometry |
| **Line** | `L` | Directional line vector between start and drag endpoint |
| **Pen / Vector Path** | `P` | Click to add polyline vertices (`points`); double-click or press `Enter` to commit open or closed path (`closed`) |
| **Text** | `T` | Editable typography (`characters`, `fontFamily`, `fontSize`, `fontWeight`, `textAlign`, `lineHeight`) |
| **Comment** | `C` | Pin feedback notes (`DesignComment`) anywhere on a page and toggle resolved state |
| **Hand** | `H` | Pan around the infinite canvas without modifying layers |

## Device Frame Presets

Implemented in `shared/src/presets.ts` and selectable in the Right Inspector:

| Preset | Category | Dimensions |
| :--- | :--- | :--- |
| `iPhone 16` | Mobile | `393 × 852` |
| `Android Compact` | Mobile | `412 × 915` |
| `Tablet Pro 11"` | Tablet | `834 × 1194` |
| `Desktop 1440` | Desktop | `1440 × 900` |
| `Web 1280` | Desktop | `1280 × 800` |
| `Slide 16:9` | Presentation | `1920 × 1080` |

## Layers, Pages & Reusable Components

![Layers and Assets Sidebar](../assets/screenshots/layers-panel.png)

- **Pages:** Create multiple pages inside one `.craftpad` document (`add_page`, `rename_page`) and isolate root layer trees per page.
- **Layers Tree:** Reorder/inspect nested node hierarchies, toggle `locked`, and toggle `visible`.
- **Reusable Components & Instances:** Convert any selected node or frame subtree into a `❖ Component` definition (`create_component`) and insert linked `instance` copies from the **Assets** tab.

## Properties Inspector, Auto-Layout & Prototyping

![Properties Inspector](../assets/screenshots/properties-inspector.png)

- **Layout & Geometry:** Numeric `X`, `Y`, `Width`, `Height`, `Rotation`, `Corner Radius`, and `Opacity` controls.
- **Auto Layout (Frames / Components):** Configure `Freeform`, `Horizontal`, or `Vertical` stacking direction with configurable `itemSpacing` and `clipsContent`.
- **Fills, Strokes & Effects:** Switch between solid hex colors and `linear-gradient` fills (start color, end color, angle), configure stroke color/width, and toggle drop shadows.
- **Prototype Tab:** Attach `on-click` or `on-hover` interactions targeting top-level frames (`navigate`, `back`, `overlay`) with `instant`, `dissolve`, or `slide-left` transitions.
- **Inspect Tab:** Inspect generated CSS rules (`exportNodeToCss`) and copy to clipboard.

## Export Formats

| Format | Scope | Notes |
| :--- | :--- | :--- |
| `.craftpad` | Entire `DesignDocument` JSON | Portable between Browser and Desktop; includes pages, nodes, components, comments, and prototype flows |
| `.svg` | Active page (`exportPageToSvg`) | Vector SVG with `<linearGradient>` defs and XML-escaped text |
| `.png` | Active page canvas render | Raster snapshot at `1600×1000` (`renderDesignCanvas`) |
| CSS | Selected node (`exportNodeToCss`) | Copyable CSS snippet in the Inspect tab |
