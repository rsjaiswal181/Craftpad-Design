# Test & Performance Benchmark Results

## 1. Automated Test Suite (Verified After Latest Edits on `main` / `bd3a179`)

| Suite | Runner | Scope | Latest Result |
| :--- | :--- | :--- | :--- |
| `npm run lint` | Node (`scripts/lint.mjs`) | Syntax of JS/MJS, secret patterns, dangerous sinks, 22 markdown links (`103` files) | **Passed (0 errors)** |
| `npm run typecheck` | TypeScript (`tsc`) | Strict typecheck across `shared`, `server`, `client`, `desktop` | **Passed** |
| `npm run test:unit` | Vitest (`client`) | `engine.test.ts` (3 tests) + `security.test.ts` (2 tests) | **5 / 5 Passed** |
| `npm run test:integration` | Vitest (`server`) | `server.test.ts` (2 tests) + `security.test.ts` (4 tests) | **6 / 6 Passed** |
| `npm run build` | `tsc` + Vite 6 + asset copy | Full production builds (`shared`, `server`, `client`, `desktop`) | **Passed** |
| `npm audit --audit-level=high` | npm | Dependency vulnerability scan (`package-lock.json`) | **0 Vulnerabilities** |
| GitHub Actions `CI` | Ubuntu `ubuntu-latest` | Full lint, typecheck, unit, integration, build on `bd3a179` | **Completed (Success)** |
| GitHub Actions `Security Scan` | Ubuntu `ubuntu-latest` | `npm audit`, secret scan, CodeQL `javascript-typescript` on `bd3a179` | **Completed (Success)** |

### Coverage Gaps (Honest Assessment)
- **Playwright Browser & Electron E2E:** Not yet implemented (planned for `v1.1.0` Milestone).
- **UI Interactive Drag/Resize/Prototype/Inspector Tests:** Current client Vitest tests cover geometry, export, and validation functions — React UI components (`DesignCanvas`, `RightInspector`, `LeftSidebar`, `PrototypePlayer`) do not yet have DOM/E2E tests.

---

## 2. Canvas & Document Engine Benchmark (10, 100, 500, 1,000 Objects)

Measured using Node 24 (`@craftpad/shared`) + Headless Google Chrome (`1440×900` HTML5 Canvas 2D context):

| Objects | Total Nodes | Build N Ops (`applyOperation`) | Single `update_node` Op | `validateDesignDocument` | Document JSON Size | Chrome 2D Canvas Draw (Avg) | Chrome JS Heap |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `10` | `12` | `1.24 ms` | `0.045 ms` | `1.01 ms` | `3,814 B` | `0.16 ms` | `3.12 MB` |
| `100` | `102` | `12.53 ms` | `0.232 ms` | `1.48 ms` | `28,402 B` | `0.10 ms` | `3.12 MB` |
| `500` | `502` | `259.95 ms` | `0.939 ms` | `5.00 ms` | `139,602 B` | `0.52 ms` | `3.12 MB` |
| `1,000` | `1,002` | `980.42 ms` | `1.835 ms` | `6.33 ms` | `279,081 B` | `0.80 ms` | `3.12 MB` |

### Key Performance Takeaway
- Raw HTML5 Canvas drawing stays sub-millisecond even at `1,000` shapes (`0.80 ms/frame`).
- The bottleneck is `applyOperation()` calling `structuredClone(doc)` (`1.835 ms` at `1,000` nodes = O(N²) over N additions) combined with `DesignCanvas.handlePointerMove` calling `onSendOp`/`onUpdateNode` + disk rewrites on every mouse move. Fixing this with structural sharing / transient drag state + debounced disk persistence is **Priority 0/1** in [NEXT_RELEASE_ROADMAP.md](NEXT_RELEASE_ROADMAP.md).
