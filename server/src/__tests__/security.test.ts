import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startCraftPadServer, type CraftPadServerInstance } from '../app.js';

describe('craftPadDesign security controls', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function boot(): Promise<{ srv: CraftPadServerInstance; baseUrl: string }> {
    const dir = await mkdtemp(join(tmpdir(), 'craftpad-sec-'));
    const srv = await startCraftPadServer({ port: 0, host: '127.0.0.1', dataDir: dir });
    cleanups.push(async () => {
      await srv.close();
      await rm(dir, { recursive: true, force: true });
    });
    return { srv, baseUrl: `http://127.0.0.1:${srv.port}` };
  }

  it('rejects unauthenticated access to project APIs and WebSocket upgrades', async () => {
    const { baseUrl, srv } = await boot();

    const listRes = await fetch(`${baseUrl}/api/projects`);
    expect(listRes.status).toBe(401);

    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized' }),
    });
    expect(createRes.status).toBe(401);

    const forgedRes = await fetch(`${baseUrl}/api/projects`, {
      headers: { Authorization: 'Bearer forged.token' },
    });
    expect(forgedRes.status).toBe(401);

    await expect(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
        ws.once('open', () => {
          ws.close();
          reject(new Error('Unauthenticated WebSocket should not open'));
        });
        ws.once('unexpected-response', (_req, res) => {
          expect(res.statusCode).toBe(401);
          resolve();
        });
        ws.once('error', () => resolve());
      }),
    ).resolves.toBeUndefined();
  });

  it('enforces CSRF tokens on cookie auth, strict CORS, and security headers', async () => {
    const { baseUrl } = await boot();

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Security Auditor' }),
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(loginRes.headers.get('x-frame-options')).toBe('DENY');
    expect(loginRes.headers.get('x-powered-by')).toBeNull();

    const setCookie = loginRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    const cookiePair = setCookie.split(';')[0];
    const { csrfToken, token } = (await loginRes.json()) as { csrfToken: string; token: string };

    // Cookie mutation without CSRF must be blocked (403)
    const noCsrfRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { Cookie: cookiePair, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'CSRF Attack' }),
    });
    expect(noCsrfRes.status).toBe(403);

    // Cookie mutation WITH valid CSRF token succeeds (201)
    const withCsrfRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        'X-CSRF-Token': csrfToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Authorized Project' }),
    });
    expect(withCsrfRes.status).toBe(201);

    // Cross-origin request from untrusted origin is rejected by CORS
    const evilCors = await fetch(`${baseUrl}/api/projects`, {
      headers: { Origin: 'https://evil.example', Authorization: `Bearer ${token}` },
    });
    expect(evilCors.status).toBe(403);
  });

  it('blocks Cross-Site WebSocket Hijacking (CSWSH) and query-string tokens', async () => {
    const { baseUrl, srv } = await boot();
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'WS User' }),
    });
    const { token } = (await loginRes.json()) as { token: string };

    // Query-string token must be rejected (401) to prevent URL log leakage
    await expect(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(
          `ws://127.0.0.1:${srv.port}/ws?token=${encodeURIComponent(token)}`,
        );
        ws.once('open', () => {
          ws.close();
          reject(new Error('Query-string token WebSocket should be rejected'));
        });
        ws.once('unexpected-response', (_req, res) => {
          expect(res.statusCode).toBe(401);
          resolve();
        });
        ws.once('error', () => resolve());
      }),
    ).resolves.toBeUndefined();

    await expect(
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, {
          headers: { Authorization: `Bearer ${token}` },
          origin: 'https://evil.example',
        });
        ws.once('open', () => {
          ws.close();
          reject(new Error('Untrusted origin WebSocket should be rejected'));
        });
        ws.once('unexpected-response', (_req, res) => {
          expect(res.statusCode).toBe(403);
          resolve();
        });
        ws.once('error', () => resolve());
      }),
    ).resolves.toBeUndefined();
  });

  it('rejects path traversal IDs and sanitizes malicious .craftpad imports', async () => {
    const { baseUrl } = await boot();
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Tester' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const traversal = await fetch(`${baseUrl}/api/projects/..%2F..%2Fetc%2Fpasswd`, { headers });
    expect(traversal.status).toBe(400);

    // Invalid document without pages array is rejected
    const invalidImport = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ document: { malicious: true } }),
    });
    expect(invalidImport.status).toBe(400);

    // Document with prototype pollution key & CSS injection color is sanitized
    const pollutedJson = JSON.stringify({
      document: {
        id: 'proj_x',
        name: 'Safe Import',
        version: 1,
        updatedAt: new Date().toISOString(),
        activePageId: 'page_1',
        pages: [{ id: 'page_1', name: 'P1', rootIds: ['rect_1'], backgroundColor: 'url(javascript:alert(1))' }],
        nodes: {
          rect_1: {
            id: 'rect_1',
            type: 'rect',
            name: 'Box',
            parentId: null,
            x: 10,
            y: 10,
            width: 100,
            height: 100,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fills: [{ type: 'solid', color: 'expression(alert(1))', opacity: 1, visible: true }],
            strokes: [],
            effects: [],
          },
        },
        components: {},
        comments: [],
      },
    });
    const sanitizedRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers,
      body: pollutedJson,
    });
    expect(sanitizedRes.status).toBe(201);
    const { project } = (await sanitizedRes.json()) as { project: { pages: Array<{ backgroundColor: string }>; nodes: Record<string, { fills: Array<{ color?: string }> }> } };
    expect(project.pages[0].backgroundColor).toBe('#18181f');
    expect(project.nodes['rect_1'].fills[0].color).toBe('#6366f1');
  });
});
