# craftPadDesign — Post-v1.2.0 Backlog (`v1.2.x` & `v1.3.0`)

## `v1.2.x` Immediate Stability & Polish Patches
1. **Sync Monorepo Package Versions (`DONE in v1.2.1`):** Aligned `@craftpad/shared`, `@craftpad/server`, `@craftpad/client`, `@craftpad/desktop`, `@craftpad/mcp`, `craftpad-figma-bridge`, and root `package.json` uniformly to `1.2.1`.
2. **Inline Vector `<svg>` in HTML/React Codegen (`DONE in v1.2.1`):** `shared/src/svg.ts` & `webAdapters.ts` now emit crisp inline `<svg>` elements (`<path>`, `<polygon>`, `<line>`, `<polyline>`) across HTML and JSX targets while keeping CSS boxes clean.
3. **Unit-Aware CSS Export Snippet (`DONE in v1.2.1`):** Active Dev Mode `Inspect Unit` (`px` / `rem` / `%`) now drives live `exportNodeToCss` output & **Copy CSS**.
4. **Live Figma Integration Smoke Suite:** When an optional CI/local `FIGMA_TEST_TOKEN` secret is supplied, add an opt-in nightly integration job verifying real `api.figma.com` responses alongside deterministic mocks.
5. **Interactive Human Usability Sessions:** Execute moderated T1–T9 study with 3–5 external UI/UX designers using [DESIGNER_USABILITY_TEST_PLAN.md](DESIGNER_USABILITY_TEST_PLAN.md).

## `v1.3.0` Strategic Roadmap
1. **Apple Developer ID Notarization & Windows EV Code Signing:** Eliminate Gatekeeper & SmartScreen prompts for zero-friction enterprise rollout.
2. **Figma Plugin Store Publishing & Variable Collection Sync:** Package and submit `figma-plugin/` to Figma Community and add multi-variable collection alias mapping from Figma REST Variables API (`/v1/files/:key/variables/local`).
3. **Cloud Multi-Tenant Workspaces & Yjs CRDT:** Persistent cloud PostgreSQL project storage, OIDC login, team folders, and real-time concurrent text editing (`docs/deployment/cloud-readiness.md`).
4. **Real Browser Live Preview Bundler for React Codegen:** Compile generated multi-file React + Tailwind code directly inside an in-app Sandpack / WebContainer iframe preview.
5. **Expanded Mobile Asset Rendering in RN / Flutter / SwiftUI:** Embed Base64/local asset bundling directly into Flutter `pubspec.yaml`, SwiftUI `Assets.xcassets`, and Compose `drawable/` exports.
