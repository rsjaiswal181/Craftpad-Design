# Cloud Readiness Review — Multi-Tenant SaaS Assessment

> **Architectural Stance:** The current atomic file-backed `ProjectStore` and single-process `CollaborationHub` work well for local Desktop and single-team LAN/self-hosted usage and **must remain intact** for offline/desktop workflows. Before launching a hosted multi-tenant SaaS tier, the gaps and target components below must be implemented cleanly behind storage/auth abstractions.

## 1. Current Local Architecture vs. SaaS Requirements

| Domain | Current Implementation | Multi-Tenant SaaS Gap | Target SaaS Architecture |
| :--- | :--- | :--- | :--- |
| **Authentication** | Stateless profile login (`POST /api/auth/login`) with HMAC token | No verified identity, passwordless/SSO, MFA, or revocation list | Central IdP (OIDC / OAuth 2.1 + Passkeys/WebAuthn), short-lived JWT access tokens + rotating refresh sessions, server-side revocation store |
| **Database Persistence** | In-memory `Map` + local JSON files (`<dataDir>/projects/<id>.json`) | Single-node filesystem lock/memory bound; no transactional queries | PostgreSQL (or MySQL 8+) for users, organizations, workspaces, projects, memberships, comments, and op/revision logs |
| **Asset Storage** | Inline vector primitives in JSON; `.svg`/`.png` generated client-side | No binary image/font asset uploads | Pre-signed object storage (S3 / GCS / R2) with content-addressed deduplication, MIME/magic-byte verification, antivirus scanning, and strict CDN CSP |
| **Workspace Isolation** | Flat global project list (`store.listProjects()`) | All authenticated users share one project namespace | Mandatory `organization_id` and `workspace_id` tenant scoping on every query (PostgreSQL Row-Level Security + service-layer guards) |
| **Document Permissions** | Binary authentication (`requireAuth` boolean) | No owner/editor/viewer roles or share links | ReBAC/RBAC (`owner`, `editor`, `commenter`, `viewer`), invite tokens, and server-side check inside both HTTP routes and WebSocket `join`/`op` handlers |
| **Collaboration Infrastructure** | Single-node `ws` `Map<projectId, Room>` in memory | Cannot horizontally scale across multiple server replicas; lacks CRDT conflict resolution for concurrent edits | Sticky or partitioned WebSocket gateways backed by Redis Streams/PubSub or dedicated CRDT sync workers (e.g., Yjs/Automerge + compacted snapshots) |
| **Version History** | Monotonic integer `version` overwritten on save; undo is client-memory only | No historical checkpoints or point-in-time rollback | Append-only operation journal + periodic compressed document snapshots in PostgreSQL/object storage |
| **Backups & DR** | Local disk files (`0o600`) | Manual OS backups only | Automated PostgreSQL WAL archiving (PITR), cross-region object versioning, and tested restore drills |
| **Deployment** | Single Node/Express process or Electron local server | Single instance SPOF | Stateless API pods (ECS / Kubernetes / Cloud Run) behind TLS WAF + sticky WebSocket ingress + managed PostgreSQL & Redis |
| **Monitoring & Audit** | Stdout startup log (`console.log`) | No structured audit trail, traces, or SLO alerting | OpenTelemetry traces, Prometheus metrics (WS room lag, op latency, HTTP 4xx/5xx), structured JSON logs, immutable security audit log |

## 2. Recommended Phased Migration Path (Zero Desktop Regression)

1. **Phase 1 — Repository Interfaces (`server/src/`):** Extract `IProjectRepository`, `ISessionVerifier`, and `IRealtimeBroker` interfaces so Desktop continues using `FileProjectStore` + `LocalHub` with zero external dependencies.
2. **Phase 2 — PostgreSQL + Tenant Auth Adapter:** Implement Drizzle/Prisma PostgreSQL repositories, OIDC login, organization/workspace membership tables, and ACL checks on `/api/projects/:id` and `/ws` `join` / `op`.
3. **Phase 3 — Distributed Collaboration & Snapshots:** Add Redis Pub/Sub room fan-out, persistent op-log compaction to S3/GCS, and named version history checkpoints.
4. **Phase 4 — Media Assets & Observability:** Introduce pre-signed asset uploads (explicitly separate asset CDN domain), OpenTelemetry instrumentation, and automated backup verification.
