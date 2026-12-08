# Security Architecture & Audit Report

This document summarizes the security design, verified automated controls, resolved findings, and transparent limitations for **craftPadDesign**.

## 1. Implemented Security Controls

### Backend & API (`server/src/`)
- **Session Cryptography (`auth.ts`):** HMAC-SHA256 signed tokens stored in `HttpOnly; SameSite=Strict` cookies (`craftpad_session`), adding `; Secure` on TLS requests. Signatures and CSRF tokens use `crypto.timingSafeEqual`.
- **CSRF Defense (`app.ts`):** Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid `X-CSRF-Token` header tied cryptographically to the active session token.
- **Strict CORS & Headers:** Allowlist `isAllowedOrigin()` blocks untrusted browser origins (`403`). Every response sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-DNS-Prefetch-Control: off`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, and strict CSP; `x-powered-by` is disabled.
- **Rate Limiting & Payload Caps:** `express.json({ limit: '5mb' })`, API per-IP throttling (`600 req/min`), and atomic `0o600` temp-file + `rename()` project writes using safe identifier allowlists (`isSafeIdentifier`, blocking `../` path traversal).

### WebSocket Collaboration (`server/src/collab.ts`)
- **Upgrade Verification:** Enforces allowed `Origin` (blocking CSWSH) and requires cookie or `Authorization: Bearer` header authentication (query-string `?token=` is rejected with `401`).
- **Room & Rate Limits:** Payload capped at `1 MB`, rate limited to `120 messages/sec`, and every mutation op validated through `validateDesignOperation()` before applying or broadcasting.

### Frontend & Shared Validation (`client/src/` & `shared/src/`)
- **No Dangerous DOM Sinks:** Zero `dangerouslySetInnerHTML`, `eval()`, or raw HTML interpolation; React escapes rendered text and SVG exports XML-escape strings and coerce numeric attributes.
- **Document & Op Sanitization (`validation.ts`):** Recursively strips `__proto__`, `constructor`, and `prototype` keys (`stripUnsafeKeys`), restricts CSS colors to strict hex/rgb/rgba patterns (`sanitizeColor`), bounds geometry/node counts (`5000` nodes, `100` pages, `500` validated components).

### Electron Desktop Shell (`desktop/src/` & `desktop/scripts/`)
- **Sandboxed Views:** `WebContentsView` tabs run with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- **IPC & Navigation Guards:** External popups denied, cross-origin navigations prevented, IPC handlers verify callers (`assertShellSender`, `assertWebSender`), and native saves sanitize filenames (`basename()`) within a `5 MB` cap.
- **Electron Fuses:** `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, and `EnableNodeCliInspectArguments` disabled; `OnlyLoadAppFromAsar` enabled across Universal macOS and Windows binaries.

## 2. Hardening Fixes Verified in Latest Audit

1. **Disabled WebSocket Query-String Tokens:** Removed `?token=` fallback in `server/src/collab.ts` so credentials never appear in HTTP URL logs; verified via `server/src/__tests__/security.test.ts`.
2. **Validated Imported `components` Map:** Added strict field & identifier validation for every component entry in `validateDesignDocument()` (`shared/src/validation.ts`).
3. **Hardened Response Headers & TLS Cookie Flag:** Added `X-DNS-Prefetch-Control: off`, `Permissions-Policy`, and conditional `; Secure` cookies in `server/src/app.ts`.
4. **Numeric SVG Export Sanitization:** Added finite numeric coercion on `stroke-width` in `client/src/engine/export.ts`.

## 3. Dependency & Supply-Chain Status

- `npm audit --audit-level=high`: **0 vulnerabilities** (`info: 0, low: 0, moderate: 0, high: 0, critical: 0` across `package-lock.json`).
- Automated CI security workflow ([`.github/workflows/security.yml`](../../.github/workflows/security.yml)) runs `npm audit`, secret regex & `.env`/private-key file checks (`scripts/lint.mjs`), and GitHub CodeQL (`javascript-typescript`).

## 4. Known Unresolved Limitations (By Design / Infrastructure Pending)

- **Unsigned Installers:** GitHub Releases currently ship ad-hoc signed macOS `.dmg` and unsigned Windows `.exe` packages pending Apple Developer ID / Authenticode signing certificates.
- **macOS `EnableCookieEncryption: false`:** Disabled on macOS so ad-hoc signed desktop builds open without Keychain dialogs while running the embedded single-user `127.0.0.1` server.
- **No Per-Document RBAC:** Current local server authentication grants workspace access to authenticated session users on the same server instance. Multi-tenant isolation is scoped in [Cloud Readiness Review](../deployment/cloud-readiness.md).
