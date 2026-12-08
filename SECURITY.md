# Security Policy

## Supported Versions

| Version | Supported | Notes |
| :--- | :--- | :--- |
| `1.0.3` / `main` | Yes | Active maintenance and security patches |
| `1.0.2` | Security fixes via upgrade | Upgrade to `v1.0.3` |
| `1.0.1` | Upgrade recommended | Lacks `createRequire` path fix & `EnableCookieEncryption: false` macOS fix |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities in public GitHub issues.

Use **[GitHub Private Vulnerability Reporting / Security Advisories](https://github.com/rsjaiswal181/Craftpad-Design/security/advisories/new)** on `rsjaiswal181/Craftpad-Design`. Please include:

- Affected component (`client`, `server`, `desktop`, `shared`, or CI/release packaging)
- Reproduction steps or proof-of-concept request/file
- Impact assessment and suggested remediation, if known

Maintainers aim to acknowledge reports within **72 hours** and ship validated fixes in the next patch release.

## Security Architecture Summary

### Backend, API & Collaboration (`@craftpad/server` & `@craftpad/shared`)
- **Authentication:** HMAC-SHA256 signed session tokens (`craftpad_session`) issued into `HttpOnly; SameSite=Strict` cookies (with `; Secure` appended when served over TLS) alongside derived CSRF tokens (`X-CSRF-Token`) verified via `timingSafeEqual`.
- **Origin & CSWSH Protection:** Strict `isAllowedOrigin()` enforcement on Express CORS and WebSocket `/ws` upgrade handshakes.
- **No URL Query Tokens:** WebSocket authentication requires the `craftpad_session` cookie or `Authorization: Bearer` header; query-string `?token=` parameters are rejected with `401` to avoid leaking tokens in server logs or history.
- **Input & Import Sanitization:** JSON request body capped at `5 MB`, identifiers validated with strict allowlists (`isSafeIdentifier`), prototype-pollution keys (`__proto__`, `constructor`, `prototype`) stripped recursively, document nodes (`5000` max), pages (`100` max), and reusable components (`500` max) validated before storage or broadcast.
- **Rate Limiting & Headers:** Per-IP HTTP rate limiting (600 req/min on `/api`), per-socket WebSocket rate limiting (120 msgs/sec, 1 MB max payload), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, and strict CSP.

### Electron Desktop (`@craftpad/desktop`)
- **Renderer Hardening:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on both shell strip and studio workspace `WebContentsView` views.
- **Navigation & IPC Controls:** External popups (`setWindowOpenHandler`) denied, non-app navigations blocked (`will-navigate`), and IPC channels verified with `assertShellSender` and `assertWebSender`.
- **Electron Fuses:** `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, and `EnableNodeCliInspectArguments` are disabled; `OnlyLoadAppFromAsar` is enabled.

## Known Security & Operational Limitations (Transparent Disclosure)
1. **Unsigned Desktop Installers:** macOS builds are ad-hoc signed (`codesign --force --deep --sign -`) rather than Apple Developer ID signed/notarized, and Windows `.exe` installers are unsigned community builds.
2. **macOS `EnableCookieEncryption` Fuse Disabled:** On macOS, `EnableCookieEncryption` is intentionally disabled in `desktop/scripts/package-mac.mjs` so unsigned/ad-hoc builds launch without triggering macOS Keychain password prompts. Because the embedded server runs locally on `127.0.0.1` for single-user desktop sessions, session cookies in Electron's local profile directory are unencrypted at rest on macOS (Windows preserves DPAPI cookie encryption via `EnableCookieEncryption: true`).
3. **Single-Host Trust Model:** The current server uses file-backed project persistence (`~/.craftpaddesign/projects` or Electron `userData`) without per-project ACLs or multi-tenant workspace isolation. Anyone authenticated against a shared server instance can view or edit projects on that instance. See [Cloud Readiness Review](docs/deployment/cloud-readiness.md) for the planned SaaS permission model.

## Automated Security Scanning

The [Security CI workflow](.github/workflows/security.yml) runs on pull requests, pushes to `main`, and a weekly schedule:
- **Dependency scanning:** `npm audit --audit-level=high`
- **Secret scanning:** `node scripts/lint.mjs` secret pattern checks
- **Static security analysis:** GitHub CodeQL (`javascript-typescript`) + repository lint guards
