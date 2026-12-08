# Deployment & Hosting Guide

**craftPadDesign** supports single-user Desktop packaging and self-hosted single-node Browser deployment.

## Self-Hosting Browser Studio

1. Build shared, server, and client artifacts:
   ```bash
   npm ci
   npm run build:server
   npm run build:client
   ```
2. Configure environment variables (`server/src/server.ts`):
   - `PORT`: Listening HTTP/WebSocket port (default: `4310`)
   - `HOST`: Bind address (default: `127.0.0.1`; set `0.0.0.0` behind a TLS reverse proxy)
   - `CRAFTPAD_DATA_DIR`: Project storage folder (default: `~/.craftpaddesign`)
   - `CLIENT_DIST_DIR`: Absolute path to `client/dist` so Express serves the built SPA
   - `CRAFTPAD_SESSION_SECRET`: Persistent random secret (`openssl rand -hex 32`) so sessions survive server restarts
   - `CRAFTPAD_ALLOWED_ORIGINS`: Comma-separated list of HTTPS origins (e.g. `https://design.example.com`)
3. Run the server behind HTTPS termination (Nginx, Caddy, or Cloudflare Tunnel):
   ```bash
   CLIENT_DIST_DIR=./client/dist \
   CRAFTPAD_SESSION_SECRET="$(openssl rand -hex 32)" \
   HOST=127.0.0.1 PORT=4310 \
   npm --workspace=server run start
   ```

## Related Architecture Reviews

- **[Cloud Readiness Review (Multi-Tenant SaaS Assessment)](cloud-readiness.md)** — gap analysis and target architecture for moving from local file storage to multi-tenant cloud infrastructure.
- **[Release Audit & Roadmap](release-audit-and-roadmap.md)** — verification of `v1.0.1`, `v1.0.2`, `v1.0.3` installers and upcoming milestones.
