# Clipboard Copy & Paste Compatibility (`craftPadDesign v1.2.0`)

`client/src/engine/clipboardParser.ts` inspects system `paste` events inside the design studio (`Cmd/Ctrl+V`) and reconstructs external clipboard payloads where browser and desktop sandboxes expose structured data.

## Supported Clipboard Formats

| Clipboard Payload | Behavior in craftPadDesign | Editable Layers? |
| :--- | :--- | :--- |
| **Figma "Copy as SVG"** (`<svg ...>` in `text/plain` or `text/html`) | Parsed by `parseSvgToDocument` into native `rect`, `ellipse`, `path`, `group`, and `text` nodes inside a frame. | **Yes** (fully editable) |
| **Figma HTML with inline `<svg>` + `data-metadata="<!--(figmeta)...-->"`** | Extracts the inline SVG vector tree and maintains relative child coordinates. | **Yes** |
| **Bridge Plugin `.craftpad.json` JSON** | Parsed by `parseCraftpadInterchange` and inserted atomically via `add_subtree`. | **Yes** (preserves Auto Layout & components) |
| **Raster Screenshot (`image/png`, `image/jpeg`)** | Inserted cleanly as an `image` layer, accompanied by a visible warning banner (`Clipboard contained a raster image only`). | **No** (raster layer only) |
| **Plain Text** | Creates an editable `text` node at viewport center (`clamp <= 2000 chars`). | **Yes** |
| **Internal Studio Copy (`Cmd/Ctrl+C`)** | When external clipboard has no supported markup, falls back to internal studio selection clone (`store.pasteClipboard()`). | **Yes** |

## Known Platform & Sandbox Limitations
- Browser sandboxes cannot decode Figma's proprietary encoded binary `figmeta` / `data-buffer` blobs directly without either Figma's **Copy → Copy as SVG** action or running the standalone `figma-plugin/` Bridge Plugin. craftPadDesign transparently indicates this via the clipboard status banner (`Clipboard Import Notice`).
