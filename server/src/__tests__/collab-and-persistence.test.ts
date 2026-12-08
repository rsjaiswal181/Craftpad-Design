import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { CollabServerMessage, DesignDocument } from '@craftpad/shared';
import { startCraftPadServer, type CraftPadServerInstance } from '../app.js';
import { ProjectStore } from '../store.js';

describe('craftPadDesign persistence, recovery & WebSocket edge cases', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function bootServer(
    dir?: string,
    secret = 'qa-deterministic-secret',
  ): Promise<{
    srv: CraftPadServerInstance;
    baseUrl: string;
    dir: string;
  }> {
    const dataDir = dir ?? (await mkdtemp(join(tmpdir(), 'craftpad-qa-')));
    const srv = await startCraftPadServer({
      port: 0,
      host: '127.0.0.1',
      dataDir,
      sessionSecret: secret,
    });
    cleanups.push(async () => {
      await srv.close();
      if (!dir) await rm(dataDir, { recursive: true, force: true });
    });
    return { srv, baseUrl: `http://127.0.0.1:${srv.port}`, dir: dataDir };
  }

  it('recovers persisted projects across server restarts and ignores corrupt files safely', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'craftpad-restart-'));
    cleanups.push(() => rm(dataDir, { recursive: true, force: true }));

    // Boot 1: create & modify a project
    const first = await startCraftPadServer({
      port: 0,
      host: '127.0.0.1',
      dataDir,
      sessionSecret: 'restart-secret',
    });
    const base1 = `http://127.0.0.1:${first.port}`;
    const loginRes = await fetch(`${base1}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'PersistenceQA' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const createRes = await fetch(`${base1}/api/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Persistent Design File' }),
    });
    const { project } = (await createRes.json()) as { project: DesignDocument };

    const putRes = await fetch(`${base1}/api/projects/${project.id}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ ...project, name: 'Saved Before Restart' }),
    });
    expect(putRes.status).toBe(200);
    await first.close();

    // Drop a corrupt JSON artifact to verify store resilience on restart
    await writeFile(join(dataDir, 'projects', 'corrupt_file.json'), '{not-valid-json', 'utf8');

    // Boot 2: fresh ProjectStore + Server against same directory
    const store = new ProjectStore(dataDir);
    await store.init();
    const loaded = await store.getProject(project.id);
    expect(loaded?.name).toBe('Saved Before Restart');

    const { baseUrl: base2 } = await bootServer(dataDir, 'restart-secret');
    const meRes = await fetch(`${base2}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(meRes.status).toBe(200);

    const logoutRes = await fetch(`${base2}/api/auth/logout`, { method: 'POST' });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('syncs comments, ignores invalid WS ops cleanly, and enforces WS message rate limits', async () => {
    const { srv, baseUrl } = await bootServer();
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'CollabTester', color: '#10b981' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'WS QA Room' }),
    });
    const { project } = (await createRes.json()) as { project: DesignDocument };

    const ws1 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const ws2 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    cleanups.push(async () => {
      ws1.close();
      ws2.close();
    });

    const waitMsg = (ws: WebSocket, pred: (m: CollabServerMessage) => boolean) =>
      new Promise<CollabServerMessage>((resolve) => {
        const fn = (raw: WebSocket.RawData) => {
          const parsed = JSON.parse(raw.toString()) as CollabServerMessage;
          if (pred(parsed)) {
            ws.off('message', fn);
            resolve(parsed);
          }
        };
        ws.on('message', fn);
      });

    await Promise.all([
      new Promise<void>((r) => ws1.once('open', () => r())),
      new Promise<void>((r) => ws2.once('open', () => r())),
    ]);

    const p1 = waitMsg(ws1, (m) => m.type === 'init');
    const p2 = waitMsg(ws2, (m) => m.type === 'init');
    ws1.send(JSON.stringify({ type: 'join', projectId: project.id, name: 'Peer1', color: '#6366f1' }));
    ws2.send(JSON.stringify({ type: 'join', projectId: project.id, name: 'Peer2', color: '#ec4899' }));
    await Promise.all([p1, p2]);

    // Invalid op (bad opId / prototype key) should be safely ignored
    ws1.send('{malformed');
    ws1.send(JSON.stringify({ type: 'op', opId: '../bad', baseVersion: 1, op: { type: 'delete_comment', commentId: 'x' } }));

    // Valid add_comment op syncs to ws2
    const cmtSynced = waitMsg(ws2, (m) => m.type === 'op_applied' && m.opId === 'op_cmt_1');
    ws1.send(
      JSON.stringify({
        type: 'op',
        opId: 'op_cmt_1',
        baseVersion: 1,
        op: {
          type: 'add_comment',
          comment: {
            id: 'cmt_qa_1',
            pageId: project.activePageId,
            x: 150,
            y: 180,
            author: 'Peer1',
            color: '#6366f1',
            text: 'Synced comment',
            createdAt: new Date().toISOString(),
            resolved: false,
          },
        },
      }),
    );
    const applied = await cmtSynced;
    expect(applied.type).toBe('op_applied');

    // Burst > 120 messages in <1s triggers rate limit close code 1008
    const closedPromise = new Promise<number>((resolve) => {
      ws1.once('close', (code) => resolve(code));
    });
    for (let i = 0; i < 130; i++) {
      ws1.send(
        JSON.stringify({
          type: 'presence',
          pageId: project.activePageId,
          cursor: { x: i, y: i },
          selection: [],
        }),
      );
    }
    const closeCode = await closedPromise;
    expect(closeCode).toBe(1008);
  });

  it('rejects malformed JSON cleanly without leaking stack traces', async () => {
    const { baseUrl } = await bootServer();
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken":',
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe('Invalid request');
  });
});
