# Multi-Target Design-to-Code Engine Guide

`shared/src/codegen/` implements an AST-like IR and code emitter shared identically across the in-app **Dev Mode → Code** panel (`CodegenPanel.tsx`), **Developer Handoff Packages**, and **MCP Code Generation Tools** (`packages/craftpad-mcp`).

## Supported Targets (`CODEGEN_TARGETS`)

### Web Targets (10)
- `react-ts` — React + TypeScript JSX (`*.tsx` + extracted `components/*.tsx` + `styles.css` with CSS tokens)
- `react` — React JSX (`*.jsx`)
- `nextjs` — Next.js App Router `'use client'` page (`app/page.tsx`)
- `tailwind` — React + Tailwind CSS utility classes (`flex-row`/`flex-col`, `grid-cols-*`, padding, gap, colors, radius)
- `html-css` — Semantic HTML5 + `tokens.css` + `styles.css`
- `javascript` — Vanilla ES module (`app.js` + `index.html` + `styles.css`)
- `vue` — Vue 3 Single File Component (`*.vue`)
- `nuxt` — Nuxt 3 page component (`pages/index.vue`)
- `angular` — Angular Standalone Component (`*.component.ts`)
- `svelte` — Svelte component (`*.svelte`)

### Mobile Targets (5)
- `react-native-ts` & `react-native` (`SafeAreaView`, `View`, `Text`, `StyleSheet.create`, Flexbox row/col/gap)
- `flutter` (`StatelessWidget`, `Container`, `Row`, `Column`, `BoxDecoration`, `TextStyle`)
- `swiftui` (`struct ...: View`, `HStack`, `VStack`, `ZStack`, `Color`, `Text`)
- `jetpack-compose` (`@Composable fun ...`, `Row`, `Column`, `Box`, `Modifier`)

## Scope, Tokens, Code Connect & Exports
- **Scope:** Generate code for `Selected Layer`, `Active Frame`, `Active Page`, or `Complete Project`.
- **Design Tokens:** When `Use Design System CSS Tokens` is enabled, `:root` custom properties reflect resolved collections, modes, and variable aliases.
- **Code Connect Integration:** When `Use Code Connect Mappings` is enabled, connected components emit actual repository imports & mapped JSX tags instead of raw HTML wrappers.
- **Packaging:** Copy individual generated files, download any file separately, toggle live sandboxed HTML/CSS preview (`iframe`), or click **Download ZIP** (pure PKZIP archive via `buildZipArchive`).
