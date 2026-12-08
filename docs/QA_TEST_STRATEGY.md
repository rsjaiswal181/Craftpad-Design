# craftPadDesign — Automated QA Test Strategy

## 1. Purpose & Scope

This testing framework provides fast deterministic verification across `@craftpad/shared`, `@craftpad/server`, `@craftpad/client`, and `@craftpad/desktop` without duplicating frameworks or weakening runtime security controls.

## 2. Test Pyramid & Tooling

| Layer | Runner | Scope | Location |
| :--- | :--- | :--- | :--- |
| **Static Hygiene & Types** | `scripts/lint.mjs` + `tsc --noEmit` | JS syntax checks, secret pattern scan, risky DOM sinks, markdown link verification, strict TypeScript checking across all 4 workspaces | `scripts/lint.mjs`, `package.json` |
| **Unit Tests** | Vitest (`@craftpad/client`) | Scene graph ops (`applyOperation`), auto-layout spacing/alignment, snapping, coordinate math, resize handles, SVG/CSS export, input & component schema sanitization | `client/src/engine/__tests__/` |
| **Integration & Security Tests** | Vitest (`@craftpad/server`) | REST project CRUD, `.craftpad` export, disk persistence/recovery across restarts, corrupt JSON resilience, CSRF enforcement, strict CORS, CSWSH blocking, WS `?token=` rejection, WS multi-peer sync & rate limiting | `server/src/__tests__/` |
| **Browser E2E Tests** | Playwright (`browser` project) | Full user journeys: Sign-In → Templates → Canvas shapes/text → Resize/Fills/Gradients/Shadows/Radius → New Page starter frame → Auto Layout → Components/Instances → Prototype flow & Player → SVG/PNG/`.craftpad` download verification → Command Palette & Theme → Multi-peer WebSocket sync → Persistence across reload | `tests/e2e/browser/studio.spec.ts` |
| **Electron Desktop E2E Tests** | Playwright `_electron` (`electron` project) | Real Chromium + Node Electron startup, embedded loopback server, `BaseWindow` & `WebContentsView` security settings (`contextIsolation`, `sandbox`, `nodeIntegration=false`), multi-tab shell UI, window resize layout, `.craftpad` `open-file`, `craftpad://` deep links + untrusted URL rejection, `render-process-gone` crash recovery, clean quit | `tests/e2e/electron/desktop.spec.ts` |

## 3. Data & Environment Isolation Rules

- Browser E2E tests spin up an ephemeral `startCraftPadServer` on `127.0.0.1:0` with a per-run temporary `mkdtemp()` data folder cleaned up in `afterAll`.
- Electron E2E tests isolate Electron storage via `CRAFTPAD_USER_DATA_DIR` (`mkdtemp()`) and strip inherited `ELECTRON_RUN_AS_NODE` so IDE shells never launch Electron in Node mode.
- Playwright generates self-contained HTML reports (`playwright-report/`), failure screenshots, and execution traces (`test-results/`) uploaded automatically by `.github/workflows/ci.yml`.
