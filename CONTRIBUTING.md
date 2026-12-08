# Contributing to craftPadDesign

Thank you for helping improve **craftPadDesign** (*Design. Create. Collaborate.*) — an open-source collaborative UI/UX design platform for browser and desktop.

## Ways to Contribute

### Reporting Bugs
1. Search existing [GitHub Issues](https://github.com/rsjaiswal181/Craftpad-Design/issues) to avoid duplicates.
2. Open a new issue using the **Bug Report** template ([`.github/ISSUE_TEMPLATE/bug_report.yml`](.github/ISSUE_TEMPLATE/bug_report.yml)).
3. Include your OS, runtime (macOS DMG, Windows EXE, Linux Electron, or Web Browser), Node.js version, clear reproduction steps, and expected vs. actual behavior.

### Requesting Features
1. Open a new issue using the **Feature Request** template ([`.github/ISSUE_TEMPLATE/feature_request.yml`](.github/ISSUE_TEMPLATE/feature_request.yml)).
2. Describe the design or collaboration workflow problem clearly before proposing UI or protocol changes.

### Submitting Pull Requests
1. Fork [rsjaiswal181/Craftpad-Design](https://github.com/rsjaiswal181/Craftpad-Design) and create a focused branch from `main` (e.g., `fix/canvas-snap-rounding` or `docs/api-examples`).
2. Keep changes scoped and preserve backward compatibility with existing `.craftpad` JSON documents unless migration logic is included.
3. Run all verification checks locally before pushing:
   ```bash
   npm ci
   npm run lint
   npm run typecheck
   npm run test:unit
   npm run test:integration
   npm run build
   ```
4. Complete the [Pull Request Template](.github/PULL_REQUEST_TEMPLATE.md) checklist and open a PR against `main`.

## Local Development Setup

### Prerequisites
- **Node.js 20+** (Node.js 22 or 24 LTS recommended)
- **npm 10+**

### Running in Browser Mode
```bash
npm install
npm run dev:server   # Starts Express 5 + WebSocket server at http://127.0.0.1:4310
npm run dev:client   # Starts Vite studio UI at http://localhost:5173
```

### Running in Electron Desktop Mode
```bash
npm run desktop      # Builds shared, server, client, desktop and launches Electron
```

## Coding Standards
- **Language:** Strict TypeScript (`"strict": true`) across `@craftpad/shared`, `@craftpad/server`, `@craftpad/client`, and `@craftpad/desktop`.
- **Shared Validation:** Document schemas, safe identifier rules (`isSafeIdentifier`), and operation validation belong in `shared/src/validation.ts` and `shared/src/ops.ts` so client, server, and desktop enforce the same boundaries.
- **Security Hygiene:**
  - Never use `dangerouslySetInnerHTML`, `eval()`, or dynamic string script injection.
  - Reject prototype-pollution keys (`__proto__`, `constructor`, `prototype`) with `stripUnsafeKeys()`.
  - Never send session tokens in URL query parameters.
  - Validate IPC callers in `desktop/src/main.ts` (`assertShellSender` / `assertWebSender`) and keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- **Testing:** Add unit tests under `client/src/engine/__tests__/` and integration/security tests under `server/src/__tests__/`.

## Code of Conduct
All contributors are expected to follow our [Code of Conduct](CODE_OF_CONDUCT.md).
