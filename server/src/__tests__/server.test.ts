import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { CollabServerMessage, DesignDocument, ProjectSummary } from '@craftpad/shared';
import { startCraftPadServer, type CraftPadServerInstance } from '../app.js';

describe('craftPadDesign backend & collaboration server', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function boot(): Promise<{
    srv: CraftPadServerInstance;
    baseUrl: string;
    wsUrl: string;
    token: string;
  }> {
    const dir = await mkdtemp(join(tmpdir(), 'craftpad-test-'));
    const srv = await startCraftPadServer({ port: 0, host: '127.0.0.1', dataDir: dir });
    cleanups.push(async () => {
      await srv.close();
      await rm(dir, { recursive: true, force: true });
    });
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test Designer', color: '#6366f1' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    return {
      srv,
      baseUrl,
      wsUrl: `ws://127.0.0.1:${srv.port}/ws`,
      token,
    };
  }

  it('seeds starter templates and supports project CRUD and .craftpad export', async () => {
    const { baseUrl, token } = await boot();
    const authHeaders = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const listRes = await fetch(`${baseUrl}/api/projects`, { headers: authHeaders });
    expect(listRes.status).toBe(200);
    const listData = (await listRes.json()) as { projects: ProjectSummary[] };
    expect(listData.projects.length).toBeGreaterThanOrEqual(2);

    const createRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ name: 'Test App UI', templateId: 'blank-canvas' }),
    });
    expect(createRes.status).toBe(201);
    const { project } = (await createRes.json()) as { project: DesignDocument };
    expect(project.name).toBe('Test App UI');

    const exportRes = await fetch(`${baseUrl}/api/projects/${project.id}/export`, {
      headers: authHeaders,
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('content-disposition')).toContain('.craftpad');
    const exported = (await exportRes.json()) as DesignDocument;
    expect(exported.id).toBe(project.id);

    const delRes = await fetch(`${baseUrl}/api/projects/${project.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    expect(delRes.status).toBe(200);
  });

  it('synchronizes real-time operations and cursor presence across two WebSocket clients', async () => {
    const { baseUrl, wsUrl, token } = await boot();
    const listRes = await fetch(`${baseUrl}/api/projects`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { projects } = (await listRes.json()) as { projects: ProjectSummary[] };
    const projectId = projects[0].id;

    const loginBob = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Bob', color: '#ec4899' }),
    });
    const { token: bobToken } = (await loginBob.json()) as { token: string };

    const ws1 = new WebSocket(wsUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const ws2 = new WebSocket(`ws://127.0.0.1:${new URL(baseUrl).port}/ws`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    cleanups.push(async () => {
      ws1.close();
      ws2.close();
    });

    const waitMsg = (ws: WebSocket, predicate: (msg: CollabServerMessage) => boolean) =>
      new Promise<CollabServerMessage>((resolve) => {
        const handler = (raw: WebSocket.RawData) => {
          const parsed = JSON.parse(raw.toString()) as CollabServerMessage;
          if (predicate(parsed)) {
            ws.off('message', handler);
            resolve(parsed);
          }
        };
        ws.on('message', handler);
      });

    await Promise.all([
      new Promise<void>((r) => ws1.once('open', () => r())),
      new Promise<void>((r) => ws2.once('open', () => r())),
    ]);

    const init1Promise = waitMsg(ws1, (m) => m.type === 'init');
    const init2Promise = waitMsg(ws2, (m) => m.type === 'init');

    ws1.send(JSON.stringify({ type: 'join', projectId, name: 'Test Designer', color: '#6366f1' }));
    ws2.send(JSON.stringify({ type: 'join', projectId, name: 'Bob', color: '#ec4899' }));

    const init1 = await init1Promise;
    const init2 = await init2Promise;
    expect(init1.type).toBe('init');
    expect(init2.type).toBe('init');

    const opReceivedBy2 = waitMsg(ws2, (m) => m.type === 'op_applied' && m.opId === 'op_sync_1');
    const presenceOn1 = waitMsg(
      ws1,
      (m) => m.type === 'presence_update' && m.peers.some((p) => p.name === 'Bob' && p.cursor !== null),
    );

    ws2.send(
      JSON.stringify({
        type: 'presence',
        pageId: init2.type === 'init' ? init2.document.activePageId : 'page_1',
        cursor: { x: 240, y: 310 },
        selection: [],
      }),
    );

    ws1.send(
      JSON.stringify({
        type: 'op',
        opId: 'op_sync_1',
        baseVersion: init1.type === 'init' ? init1.document.version : 1,
        op: {
          type: 'add_node',
          pageId: init1.type === 'init' ? init1.document.activePageId : 'page_1',
          node: {
            id: 'rect_collab_test',
            type: 'rect',
            name: 'Synced Card',
            parentId: null,
            x: 50,
            y: 60,
            width: 180,
            height: 120,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fills: [{ type: 'solid', color: '#38bdf8', opacity: 1, visible: true }],
            strokes: [],
            effects: [],
            cornerRadius: 12,
          },
        },
      }),
    );

    const [syncedOp, syncedPresence] = await Promise.all([opReceivedBy2, presenceOn1]);
    expect(syncedOp.type).toBe('op_applied');
    expect(syncedPresence.type).toBe('presence_update');

    const persistedRes = await fetch(`${baseUrl}/api/projects/${projectId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { project } = (await persistedRes.json()) as { project: DesignDocument };
    expect(project.nodes['rect_collab_test']?.name).toBe('Synced Card');
  });
});
