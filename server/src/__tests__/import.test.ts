import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startCraftPadServer } from '../app.js';
import type { FetchLike } from '../figma.js';

describe('Figma API & Interchange Import Endpoints', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function bootWithMockFigma(figmaFetch: FetchLike) {
    const dir = await mkdtemp(join(tmpdir(), 'craftpad-import-test-'));
    const srv = await startCraftPadServer({ port: 0, host: '127.0.0.1', dataDir: dir, figmaFetch });
    cleanups.push(async () => {
      await srv.close();
      await rm(dir, { recursive: true, force: true });
    });
    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Import Tester' }),
    });
    const { token } = (await loginRes.json()) as { token: string };
    return { baseUrl, token };
  }

  it('imports a Figma file over /api/import/figma and resolves image fills + supports asset retry', async () => {
    const samplePngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    let imageCallCount = 0;

    const mockFetch: FetchLike = async (input) => {
      const url = String(input);
      if (url.startsWith('https://api.figma.com/v1/files/')) {
        return new Response(
          JSON.stringify({
            name: 'Figma SaaS Landing',
            document: {
              id: '0:0',
              type: 'DOCUMENT',
              children: [
                {
                  id: '0:1',
                  name: 'Landing',
                  type: 'CANVAS',
                  children: [
                    {
                      id: '5:1',
                      name: 'Hero Banner',
                      type: 'FRAME',
                      absoluteBoundingBox: { x: 0, y: 0, width: 1200, height: 640 },
                      fills: [{ type: 'SOLID', color: { r: 0.1, g: 0.1, b: 0.15, a: 1 } }],
                      children: [
                        {
                          id: '5:2',
                          name: 'Hero Title',
                          type: 'TEXT',
                          characters: 'Ship Faster with craftPad',
                          absoluteBoundingBox: { x: 40, y: 40, width: 420, height: 48 },
                          style: { fontSize: 36, fontWeight: 700, fontFamily: 'Inter' },
                        },
                        {
                          id: '5:3',
                          name: 'Product Preview',
                          type: 'RECTANGLE',
                          absoluteBoundingBox: { x: 40, y: 120, width: 320, height: 200 },
                          fills: [{ type: 'IMAGE', imageRef: 'img_preview_1' }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.startsWith('https://api.figma.com/v1/images/')) {
        imageCallCount += 1;
        if (imageCallCount === 1) {
          // Simulate initial image CDN fetch failure so retry path is verified
          return new Response(JSON.stringify({ images: { '5:3': null } }), { status: 200 });
        }
        return new Response(
          JSON.stringify({ images: { '5:3': 'https://s3-us-west-2.amazonaws.com/figma-alpha/hero.png' } }),
          { status: 200 },
        );
      }
      if (url.startsWith('https://s3-us-west-2.amazonaws.com/')) {
        return new Response(samplePngBytes, { status: 200, headers: { 'Content-Type': 'image/png' } });
      }
      return new Response('Not found', { status: 404 });
    };

    const { baseUrl, token } = await bootWithMockFigma(mockFetch);

    const importRes = await fetch(`${baseUrl}/api/import/figma`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fileUrlOrKey: 'https://www.figma.com/design/AbCdEf1234567890/SaaS-Landing',
        token: 'figd_test_ephemeral_token_001',
      }),
    });

    expect(importRes.status).toBe(201);
    const imported = (await importRes.json()) as {
      project: { id: string; nodes: Record<string, { name: string; imageUrl?: string }> };
      report: { frames: number; textElements: number; failedAssets: Array<{ nodeId: string }> };
    };
    expect(imported.report.frames).toBe(1);
    expect(imported.report.textElements).toBe(1);
    expect(imported.report.failedAssets).toHaveLength(1);

    // Retry missing image asset and confirm persistence
    const retryRes = await fetch(`${baseUrl}/api/import/figma/retry-assets`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        projectId: imported.project.id,
        fileUrlOrKey: 'AbCdEf1234567890',
        token: 'figd_test_ephemeral_token_001',
      }),
    });
    expect(retryRes.status).toBe(200);
    const retried = (await retryRes.json()) as {
      recoveredCount: number;
      report: { failedAssets: unknown[] };
      project: { nodes: Record<string, { name: string; imageUrl?: string }> };
    };
    expect(retried.recoveredCount).toBe(1);
    expect(retried.report.failedAssets).toHaveLength(0);
    const heroImg = Object.values(retried.project.nodes).find((n) => n.name === 'Product Preview');
    expect(heroImg?.imageUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('rejects invalid Figma URLs and surfaces upstream rate limit errors safely', async () => {
    const mockFetch: FetchLike = async () =>
      new Response('Rate limited', { status: 429, headers: { 'retry-after': '30' } });

    const { baseUrl, token } = await bootWithMockFigma(mockFetch);

    const badUrlRes = await fetch(`${baseUrl}/api/import/figma`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileUrlOrKey: 'https://evil.site/file/123', token: 'figd_secret_token_999' }),
    });
    expect(badUrlRes.status).toBe(400);

    const rateRes = await fetch(`${baseUrl}/api/import/figma`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileUrlOrKey: 'AbCdEf1234567890', token: 'figd_secret_token_999' }),
    });
    expect(rateRes.status).toBe(429);
    const bodyText = await rateRes.text();
    expect(bodyText).not.toContain('figd_secret_token_999');
  });
});
