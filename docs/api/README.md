# HTTP REST & WebSocket API Reference

All endpoints and WebSocket messages documented here reflect the actual implementation in `server/src/app.ts`, `server/src/auth.ts`, `server/src/collab.ts`, and `shared/src/types.ts`.

## Authentication & CSRF Model

- **Session Cookie (`craftpad_session`):** Issued by `POST /api/auth/login` with `HttpOnly; SameSite=Strict; Path=/; Max-Age=86400` (and `; Secure` when served over HTTPS).
- **CSRF Protection:** Cookie-authenticated mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) must supply the matching `X-CSRF-Token` header returned by `/api/auth/login` or `/api/auth/me`.
- **Bearer Tokens:** Programmatic API and WebSocket clients can alternatively pass `Authorization: Bearer <token>`.
- **Origin Enforcement:** CORS and WebSocket upgrades validate the `Origin` header via `isAllowedOrigin()` (`localhost`/`127.0.0.1` ports matching the active server, `5173`, `4310`, plus `CRAFTPAD_ALLOWED_ORIGINS`).

## HTTP REST Endpoints

| Method | Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ ok: true, name: "craftPadDesign", tagline: "Design. Create. Collaborate." }` |
| `POST` | `/api/auth/login` | Public | Body `{ name, email?, color? }`; sets `craftpad_session` cookie and returns `{ user, csrfToken, token }` |
| `GET` | `/api/auth/me` | Required | Returns `{ user, csrfToken }` |
| `POST` | `/api/auth/logout` | Public | Clears `craftpad_session` cookie and returns `{ ok: true }` |
| `GET` | `/api/templates` | Public | Returns starter templates (`SaaS Landing & Pricing Flow`, `Mobile Wallet App`, `Blank Design File`) |
| `GET` | `/api/projects` | Required | Lists `{ projects: ProjectSummary[] }` sorted by `updatedAt` descending |
| `POST` | `/api/projects` | Required + CSRF | Creates project from `{ name?, templateId?, document? }`; validates `.craftpad` imports with `validateDesignDocument()` (`201`) |
| `GET` | `/api/projects/:id` | Required | Returns full `{ project: DesignDocument }` (`400` if unsafe ID, `404` if missing) |
| `PUT` | `/api/projects/:id` | Required + CSRF | Validates full document update and bumps `version` (`200`) |
| `DELETE` | `/api/projects/:id` | Required + CSRF | Deletes project JSON file from disk (`200`) |
| `GET` | `/api/projects/:id/export` | Required | Downloads project as `<name>.craftpad` JSON with `Content-Disposition: attachment` |

## WebSocket Collaboration Protocol (`/ws`)

- **Upgrade Authentication:** Requires valid `craftpad_session` cookie or `Authorization: Bearer <token>` header AND allowed `Origin`. Query-string `?token=` is rejected (`401`).
- **Limits:** `1 MB` max payload (`MAX_WS_PAYLOAD_BYTES`), `120` messages/second (`MAX_WS_MSGS_PER_SEC`).

### Client → Server (`CollabClientMessage`)

- `join`: `{ type: "join", projectId, name, color, pageId? }`
- `presence`: `{ type: "presence", pageId, cursor: { x, y } | null, selection: string[] }`
- `op`: `{ type: "op", opId, baseVersion, op }` (validated via `validateDesignOperation`)

### Supported `DesignOperation` Types (`op.type`)

`add_node`, `add_subtree`, `update_node`, `batch_update_nodes`, `delete_nodes`, `reparent_node`, `add_page`, `rename_page`, `create_component`, `add_comment`, `toggle_comment_resolved`, `delete_comment`, `rename_document`.

### Server → Client (`CollabServerMessage`)

- `init`: `{ type: "init", clientId, document, peers }`
- `presence_update`: `{ type: "presence_update", peers }`
- `op_applied`: `{ type: "op_applied", opId, authorId, version, op }`
