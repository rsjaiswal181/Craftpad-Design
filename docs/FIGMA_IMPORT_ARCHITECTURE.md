# craftPadDesign — Figma Import & Migration Architecture

## Overview

Designers migrating from Figma require deterministic, lossless-where-possible reconstruction into native editable `DesignDocument` nodes inside craftPadDesign, with zero silent failures when encountering proprietary Figma features.

```
[Figma REST API v1] ───┐
[figma-plugin (.json)] ├──▶ [Normalized Interchange Schema] ──▶ [craftPadDesign Native Nodes] ──▶ [Import Quality Report]
[SVG DOM / Clipboard] ─┘     (craftpad.interchange.v1)          (DesignDocument + Ops)           (Counts, Warnings, Retry)
```

---

## 1. Input Sources & Trust Boundaries

1. **Figma File URL / REST API Token (`server/src/figma.ts`):**
   - Accepts a Figma file key/URL + optional `X-Figma-Token` (passed via HTTPS request header/body, held ephemerally for that request only, **never persisted to disk or logs**).
   - Fetches `GET https://api.figma.com/v1/files/:fileKey` (and optional `GET https://api.figma.com/v1/files/:fileKey/images`) strictly server-side behind CSRF protection so browser CSP remains strict (`connect-src 'self'`).
   - Returns clear structured errors when authentication is missing/invalid (`401`/`403`) or rate-limited (`429`), without fabricating missing nodes.
2. **Interchange File (`.craftpad.json`) & Figma Bridge Plugin (`figma-plugin/`):**
   - Runs directly inside Figma's Plugin Sandbox (`code.ts` + `ui.html`), reading the live scene graph (`figma.currentPage.selection`, pages, frames, components, Auto Layout `layoutMode`/`itemSpacing`/`padding*`, paints, effects, text styles, bound variables, and SVG/PNG exports via `exportAsync`).
   - Packages everything into a portable `.craftpad.json` archive (`format: "craftpad-figma-bridge"`, `schemaVersion: 1`) containing JSON hierarchy + inline encoded image/SVG assets.
3. **Standard SVG / Image / PDF / Clipboard Import:**
   - **SVG DOM Parser (`client/src/engine/import/svgParser.ts`):** Parses `<svg>`, `<g>`, `<rect>`, `<circle>`, `<ellipse>`, `<line>`, `<polyline>`, `<polygon>`, `<path>`, and `<text>` attributes (`fill`, `stroke`, `stroke-width`, `opacity`, `rx`, transforms) into editable `DesignNode` objects.
   - **Clipboard Reconstruction (`client/src/engine/import/clipboard.ts`):** Inspects `ClipboardEvent.clipboardData` for `text/html` (`figmeta` / `figma` data markers + inline SVG/CSS geometry) and `image/svg+xml`. When only raster `image/png`/`image/jpeg` exists, imports cleanly as an image layer and surfaces a non-editable raster notice.

---

## 2. Node Mapping & Graceful Degradation

| Figma Node Type | craftPadDesign `NodeType` | Preserved Properties | Graceful Fallback |
| :--- | :--- | :--- | :--- |
| `CANVAS` | `DesignPage` | Name, `backgroundColor`, root frame order | Stored guides if present |
| `DOCUMENT` | `DesignDocument` | Title, pages, components, styles, variables | Top-level document metadata |
| `SECTION` | `section` | Name, bounds, fills, contained children | Converts nested section children cleanly |
| `FRAME` / `GROUP` | `frame` / `group` | Bounds, `clipsContent`, `cornerRadius`, Auto Layout (`HORIZONTAL`/`VERTICAL`/`WRAP`, gap, padding, align), `layoutGrids`, `constraints` | Unsupported `GRID` constraints mapped to `scale` + warning |
| `COMPONENT` / `COMPONENT_SET` / `INSTANCE` | `component` / `instance` | `componentId`, variant metadata, children, overrides | Multi-property component set maps each child variant under shared `variantGroup` |
| `RECTANGLE` / `ELLIPSE` / `LINE` / `REGULAR_POLYGON` / `STAR` | `rect` / `ellipse` / `line` / `polygon` / `star` | Fills (solid + linear gradient + image fills), strokes, corner radius, drop shadows, opacity | Radial/angular gradients degrade to linear gradient + recorded warning |
| `VECTOR` / `BOOLEAN_OPERATION` | `path` | Normalized `PathPoint[]` (`M`/`L`/`C`/`Z` contours) & `fillRule` (`evenodd` / `nonzero`) | Unrecognized blend modes / angular gradients logged as warnings |
| `TEXT` | `text` | Characters, `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`, `textDecoration`, fills | Missing custom fonts fall back to system stack + recorded warning |

---

## 3. Import Quality Report Contract

Every import execution returns a deterministic `ImportQualityReport`:
- `source`: `'figma-api' | 'figma-plugin' | 'svg' | 'clipboard' | 'raster'`
- Counts: `pagesImported`, `framesImported`, `layersImported`, `componentsImported`, `textNodesImported`, `imagesImported`
- `preservedProperties`: list of preserved property categories
- `unsupportedProperties`: deduplicated property list (e.g., `BACKGROUND_BLUR`, `ANGULAR_GRADIENT`)
- `warnings`: actionable per-node messages `{ nodeId, nodeName, code, message }`
- `failedAssets`: `{ nodeId, assetRef, reason, retryable: boolean }[]` allowing selective retry without re-importing the whole document.
