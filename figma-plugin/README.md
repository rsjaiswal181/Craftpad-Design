# craftPadDesign Figma Bridge Plugin

Exports Figma selections or full pages directly into `.craftpad.json` interchange bundles for `craftPadDesign`.

## Prerequisites

Because Figma plugins execute strictly inside Figma Desktop or Figma Browser, compiling and loading the plugin requires Figma's local plugin development menu.

## Build & Install in Figma Desktop

1. Build the plugin bundle:

```bash
cd figma-plugin
npm run build
```

2. Open **Figma Desktop** -> **Plugins** -> **Development** -> **Import plugin from manifest…**.
3. Select `figma-plugin/manifest.json`.
4. Run **craftPadDesign Bridge** on any Figma file to either download `.craftpad.json` (open via **Import Figma / SVG -> JSON / SVG / Image**) or click **Copy JSON for Clipboard Paste** and press `Cmd/Ctrl+V` inside craftPadDesign.
