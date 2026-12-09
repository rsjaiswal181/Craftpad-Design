import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCraftpadInterchange, validateDesignDocument } from '@craftpad/shared';
import { parseClipboardStrings } from '../clipboardParser.js';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const extractorPath = join(here, '../../../../figma-plugin/dist/extractor.js');

describe('Figma Clipboard Parser & Bridge Plugin Round-Trip', () => {
  it('reconstructs editable SVG layers from Figma HTML clipboard payloads', () => {
    const figmaHtml =
      `<meta charset="utf-8"><span data-metadata="<!--(figmeta)abc(/figmeta)-->"></span>` +
      `<svg width="240" height="80" viewBox="0 0 240 80"><rect id="Pill" x="0" y="0" width="240" height="80" rx="16" fill="#4f46e5"/><text id="BtnLabel" x="40" y="48" font-size="16" fill="#ffffff">Continue</text></svg>`;

    const res = parseClipboardStrings({ html: figmaHtml, text: '' }, { x: 100, y: 150 });
    expect(res.kind).toBe('editable-subtrees');
    expect(res.subtrees).toHaveLength(1);
    const nodes = res.subtrees[0]!.nodes;
    expect(nodes.some((n) => n.name === 'Pill' && n.type === 'rect' && n.cornerRadius === 16)).toBe(true);
    expect(nodes.some((n) => n.name === 'BtnLabel' && n.type === 'text' && n.characters === 'Continue')).toBe(true);
    expect(res.notice).toContain('Figma vector');
  });

  it('inserts raster fallback images with an explicit non-editable warning notice', () => {
    const res = parseClipboardStrings({
      html: '<span data-metadata="<!--(figmeta)binary(/figmeta)-->"></span>',
      imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      imageWidth: 300,
      imageHeight: 200,
    });
    expect(res.kind).toBe('raster-image');
    expect(res.isWarning).toBe(true);
    expect(res.notice).toContain('not individually editable');
    expect(res.subtrees[0]!.nodes[0]!.type).toBe('image');
  });

  it('extracts Figma plugin scenes into .craftpad.json and round-trips through parseCraftpadInterchange', async () => {
    const { extractFigmaNodesToInterchange } = require(extractorPath) as {
      extractFigmaNodesToInterchange: (opts: unknown) => Promise<{
        format: string;
        stats: { nodesExported: number; imagesExported: number; warningsCount: number };
        warnings: Array<{ code: string }>;
      }>;
    };

    const bundle = await extractFigmaNodesToInterchange({
      fileName: 'Bridge Kit',
      scope: 'selection',
      page: {
        id: '1:0',
        name: 'Desktop Screen',
        children: [],
        selection: [
          {
            id: '10:1',
            name: 'Pricing Card',
            type: 'FRAME',
            absoluteBoundingBox: { x: 0, y: 0, width: 320, height: 220 },
            layoutMode: 'VERTICAL',
            itemSpacing: 12,
            paddingTop: 20,
            paddingRight: 20,
            paddingBottom: 20,
            paddingLeft: 20,
            cornerRadius: 14,
            fills: [{ type: 'SOLID', color: { r: 0.12, g: 0.14, b: 0.22 }, opacity: 1 }],
            effects: [{ type: 'INNER_SHADOW', radius: 6 }],
            children: [
              {
                id: '10:2',
                name: 'Plan Name',
                type: 'TEXT',
                characters: 'Pro Team',
                fontSize: 20,
                fontName: { family: 'Inter', style: 'Bold' },
                absoluteBoundingBox: { x: 20, y: 20, width: 160, height: 28 },
                fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 }, opacity: 1 }],
              },
              {
                id: '10:3',
                name: 'Checkmark',
                type: 'VECTOR',
                absoluteBoundingBox: { x: 20, y: 64, width: 24, height: 24 },
                fillPaths: [{ data: 'M 2 12 L 9 19 L 22 4' }],
                strokes: [{ type: 'SOLID', color: { r: 0.13, g: 0.77, b: 0.37 }, opacity: 1 }],
                strokeWeight: 2,
              },
              {
                id: '10:4',
                name: 'Thumbnail',
                type: 'RECTANGLE',
                absoluteBoundingBox: { x: 20, y: 100, width: 120, height: 80 },
                fills: [{ type: 'IMAGE', imageHash: 'hash_01' }],
                exportAsync: async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
              },
            ],
          },
        ],
      },
    });

    expect(bundle.format).toBe('craftpad-interchange');
    expect(bundle.stats.nodesExported).toBe(4);
    expect(bundle.stats.imagesExported).toBe(1);
    expect(bundle.warnings.some((w) => w.code === 'EFFECT_NOTICE')).toBe(true);

    const parsed = parseCraftpadInterchange(bundle);
    expect(parsed).not.toBeNull();
    expect(validateDesignDocument(parsed!.document).ok).toBe(true);
    const nodes = Object.values(parsed!.document.nodes);
    const card = nodes.find((n) => n.name === 'Pricing Card')!;
    expect(card.layoutMode).toBe('vertical');
    expect(card.cornerRadius).toBe(14);
    expect(nodes.find((n) => n.name === 'Plan Name')?.fontWeight).toBe(700);
    expect(nodes.find((n) => n.name === 'Checkmark')?.type).toBe('path');
    expect(nodes.find((n) => n.name === 'Thumbnail')?.imageUrl).toMatch(/^data:image\/png;base64,/);
  });
});
