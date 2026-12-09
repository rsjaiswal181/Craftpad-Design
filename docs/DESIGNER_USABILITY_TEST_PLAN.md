# Designer Usability Evaluation Plan & Friction Audit (`v1.2.0`)

## Status Disclosure
- Automated cognitive walkthrough across every core flow: **COMPLETED** in Chromium + Electron (`v1.2.0`).
- Live 3–5 external UI/UX designer human usability panel sessions: **NOT_TESTED** (requires scheduling human study participants outside automated tooling).

---

## Part 1 — Moderated Test Script for 3–5 UI/UX Designers (45-Minute Session)

Ask each participant (blinded test — no developer coaching unless stuck > 3 minutes) to complete Tasks T1–T9 while thinking aloud:

| Task | Scenario Prompt | Target Time | Completion Criteria |
| :--- | :--- | :--- | :--- |
| **T1. Onboarding & Migration** | Open craftPadDesign, sign in, open **Import Figma / SVG**, paste an `.svg` / `.craftpad.json` screen, review the Import Quality Report, and open it in Studio. | ≤ 4 min | Imported screen opens editable on canvas without help. |
| **T2. Frame & Auto Layout** | Press `F` to create a card frame, enable Vertical Auto Layout (`padding: 20`, `gap: 12`), add 2 rectangles & 1 text layer, toggle **Fill Container**. | ≤ 4 min | Card resizes cleanly and children reflow in layout. |
| **T3. Canvas Editing & Smart Guides** | Multi-select layers, align/distribute (`Tidy Up`), pan (`Space+Drag`), zoom (`⌘/Ctrl+Scroll`), duplicate, and undo/redo. | ≤ 3 min | Confident navigation; zero lost edits on undo. |
| **T4. Layer Tree Hierarchy** | Rename a layer via double-click, collapse a parent group, drag-reorder a child layer inside a frame, lock/hide a background. | ≤ 3 min | Layer order and visibility update synchronously. |
| **T5. Components & Overrides** | Convert a button into a Component, insert 2 instances from **Assets**, override label text on 1 instance, change fill color on master. | ≤ 4 min | Un-overridden styles propagate; local label stays intact. |
| **T6. Prototyping Flows** | Switch to **Prototype**, link Button → Frame 2 (`Slide Left`), enable device bezel in **Present**, verify navigation & Back action. | ≤ 3 min | Live preview transitions between screens smoothly. |
| **T7. Dev Mode & Code Connect** | Press `Shift+D` to enter **Dev Mode**, switch `px → rem`, check hover spacing calipers, attach a Code Connect path, copy React output. | ≤ 4 min | Developer confirms read-only lock prevented accidental move. |
| **T8. Developer Handoff Export** | Open **Export → Developer Handoff Package (ZIP)**, open the extracted `README.md`, `design-tokens.json`, and `code/` files. | ≤ 2 min | Valid ZIP with structured tokens, SVG assets & code. |
| **T9. AI Assistant MCP Query** | Connect `craftpad-mcp` via `docs/MCP_SETUP_GUIDE.md` in Claude Code / Cursor and run *"Inspect Landing Hero and generate React code"*. | ≤ 5 min | Tool returns live design frame JSON & React component. |

### Post-Session Likert Scorecard (1 = Difficult / Confusing, 5 = Seamless)
Record per participant: Learning curve, Figma migration clarity, Canvas fluidity, Layer drag-drop discoverability, Component ergonomics, Auto Layout predictability, Prototype wiring, Dev Mode clarity, MCP setup clarity.

---

## Part 2 — Cognitive Walkthrough & Friction Findings (Audited Internally)

| Severity | Area | Observed Friction / Issue | Status | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **P1 (Fixed)** | Design-to-Code visual fidelity | Generated CSS lacked `box-sizing: border-box`, fill opacity `rgba()`, and `<button>` borderless resets (`397px` vs `393px` width drift). | **FIXED (`v1.2.0`)** | Resolved in `shared/src/codegen/{ir,webAdapters}.ts` + regression test added. |
| **P1** | Dev Mode CSS (`rem` vs `px`) | Selecting `rem` converts Dev Inspect cards cleanly, whereas the `CSS Properties` snippet in Dev Mode always outputs static `px`. | **PARTIAL** | Pass `unit` preference (`px` / `rem`) into `exportNodeToCss` in `v1.2.1`. |
| **P2** | Canvas empty/multi-page onboarding | WorkspaceHub search + Templates work well, but first-time Figma users looking for **Copy as SVG** vs binary paste differences benefit from an inline tooltip before pasting binary Figma blobs. | **PARTIAL** | Documented in `CLIPBOARD_COMPATIBILITY.md`; add canvas quick-tip card in `v1.2.1`. |
| **P2** | Vector paths inside Codegen HTML | Standalone `path`/`star`/`polygon` shapes export cleanly as `.svg` assets in Handoff ZIP, but inside `webAdapters.ts` HTML appear as styled `<div>` boxes rather than inline `<svg>`. | **PARTIAL** | Inline SVG tag emission in `webAdapters.ts` (`v1.2.1`). |
| **P2** | Apple Developer ID / Authenticode Signing | Unsigned builds trigger macOS Gatekeeper right-click workaround & Windows SmartScreen warning. | **BLOCKED (External Cert)** | Acquire Apple Developer ID + Windows Authenticode certs in CI secrets. |
| **P3** | Live Cloud Collaboration Scale | WebSocket `/ws` broadcasts incremental ops + idempotent dedup over LAN/single server; full CRDT sub-character text merge and multi-tenant cloud permissions belong to cloud backend phase. | **PARTIAL** | Scoped for `v1.3.0`. |
