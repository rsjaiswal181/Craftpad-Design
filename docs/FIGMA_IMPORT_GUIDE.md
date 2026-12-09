# craftPadDesign Figma Import & Migration Guide

`craftPadDesign v1.2.0` supports four documented pathways to migrate existing Figma designs and external assets into native editable layers.

## 1. Import Dashboard (`WorkspaceHub` & Command Palette `⌘/Ctrl+K`)

Click **Import Figma / SVG** from the Workspace Dashboard (or run **Import from Figma / SVG / JSON** from `⌘K`) to open `ImportModal.tsx`.

### Method A — Figma REST API v1 (`POST /api/import/figma`)
1. Paste any Figma URL (`https://www.figma.com/design/<KEY>/...`, `figma.com/file/<KEY>/...`) or raw Figma file key.
2. Provide an ephemeral Figma Personal Access Token (`file_read` scope).
   - **Security Guarantee:** Tokens are sent over TLS strictly to `https://api.figma.com/v1/files/:key` and `https://api.figma.com/v1/images/:key` through the server-side proxy (`server/src/figma.ts`), never written to disk or logs.
3. Click **Import from Figma**. Nodes convert cleanly via `shared/src/import/figmaMapper.ts`:
   - `CANVAS` → `DesignPage`
   - `FRAME`, `SECTION`, `GROUP` → editable frames, sections, groups (preserving Auto Layout direction, padding, gap, alignment, wrap, and sizing modes)
   - `COMPONENT`, `COMPONENT_SET`, `INSTANCE` → native Components, Variant Groups, and linked Instances
   - `TEXT` → editable text (`characters`, `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`)
   - `RECTANGLE`, `ELLIPSE`, `LINE`, `REGULAR_POLYGON`, `STAR`, `VECTOR` → native primitives & Bezier `path` nodes (`fillGeometry`)
   - `reactions` → Click/Hover prototype navigation flows

### Method B — Figma Bridge Plugin (`.craftpad.json`)
Load `figma-plugin/manifest.json` in Figma Desktop (**Plugins → Development → Import plugin from manifest…**) to export `.craftpad.json` interchange bundles directly from Figma selections or full pages, including embedded PNG image fills (`exportAsync`).

### Method C — SVG, PNG, JPG & PDF Import
- **SVG (`shared/src/import/svgParser.ts`):** Parses `<svg>`, `<g transform="translate(...)">`, `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polygon>`, `<polyline>`, `<path>` (with `M/L/H/V/C/Q/Z` commands), and `<text>` directly into native editable canvas layers.
- **PNG / JPEG / WebP:** Imports raster assets as embedded `image` nodes inside an appropriately sized frame.
- **PDF:** Extracts `/MediaBox` artboard bounds and attaches an explicit notice recommending SVG export or the Bridge Plugin when editable vector nodes are needed.

### Method D — Import Quality Report & Asset Retry
Every import produces a persisted `ImportQualityReport` (`pages`, `frames`, `layers`, `components`, `textElements`, `images`, `preservedProperties`, `unsupportedProperties`, `warnings`, `failedAssets`).
- Unsupported properties (e.g., radial gradients downgraded to solid stops, inner shadows) produce explicit warnings rather than failing silently.
- Failed image fetches appear under **Failed Assets** with a **Retry Failed Assets** trigger (`POST /api/import/figma/retry-assets`).
