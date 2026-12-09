import { describe, expect, it } from 'vitest';
import {
  convertFigmaFileToDocument,
  parseCraftpadInterchange,
  parseFigmaFileKey,
  parseSvgPathData,
  parseSvgToDocument,
  validateDesignDocument,
  type FigmaFileInput,
} from '@craftpad/shared';

describe('Figma Import, Interchange & SVG Parser', () => {
  it('extracts valid Figma file keys and rejects non-Figma URLs (SSRF guard)', () => {
    expect(parseFigmaFileKey('https://www.figma.com/design/AbCdEf1234567890/App-UI')).toBe('AbCdEf1234567890');
    expect(parseFigmaFileKey('https://figma.com/file/Zx9876543210Xy/Tokens?node-id=1-2')).toBe('Zx9876543210Xy');
    expect(parseFigmaFileKey('QwErTy1234567890')).toBe('QwErTy1234567890');
    expect(parseFigmaFileKey('https://evil.example.com/design/AbCdEf1234567890')).toBeNull();
    expect(parseFigmaFileKey('http://127.0.0.1:4310/api/health')).toBeNull();
  });

  it('converts a complex Figma file fixture with Auto Layout, Component Variants, Vector Geometry, Reactions, and Warnings', () => {
    const fixture: FigmaFileInput = {
      name: 'Mobile Checkout Kit',
      document: {
        id: '0:0',
        type: 'DOCUMENT',
        children: [
          {
            id: '0:1',
            name: 'Checkout Screens',
            type: 'CANVAS',
            backgroundColor: { r: 0.08, g: 0.08, b: 0.12, a: 1 },
            children: [
              {
                id: '10:1',
                name: 'Button Variants',
                type: 'COMPONENT_SET',
                absoluteBoundingBox: { x: 40, y: 40, width: 220, height: 140 },
                children: [
                  {
                    id: '10:2',
                    name: 'Variant=Primary',
                    type: 'COMPONENT',
                    absoluteBoundingBox: { x: 60, y: 60, width: 180, height: 48 },
                    cornerRadius: 12,
                    layoutMode: 'HORIZONTAL',
                    itemSpacing: 8,
                    paddingTop: 12,
                    paddingRight: 20,
                    paddingBottom: 12,
                    paddingLeft: 20,
                    primaryAxisAlignItems: 'CENTER',
                    counterAxisAlignItems: 'CENTER',
                    layoutSizingHorizontal: 'HUG',
                    layoutSizingVertical: 'FIXED',
                    fills: [
                      {
                        type: 'GRADIENT_LINEAR',
                        gradientStops: [
                          { color: { r: 0.39, g: 0.4, b: 0.95, a: 1 }, position: 0 },
                          { color: { r: 0.55, g: 0.36, b: 0.96, a: 1 }, position: 1 },
                        ],
                      },
                    ],
                    effects: [
                      {
                        type: 'DROP_SHADOW',
                        color: { r: 0, g: 0, b: 0, a: 0.3 },
                        offset: { x: 0, y: 6 },
                        radius: 14,
                      },
                    ],
                    children: [
                      {
                        id: '10:3',
                        name: 'Label',
                        type: 'TEXT',
                        characters: 'Pay Now',
                        absoluteBoundingBox: { x: 100, y: 74, width: 80, height: 20 },
                        style: {
                          fontFamily: 'Inter',
                          fontSize: 15,
                          fontWeight: 600,
                          lineHeightPx: 20,
                          textAlignHorizontal: 'CENTER',
                        },
                        fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1, a: 1 } }],
                      },
                    ],
                  },
                ],
              },
              {
                id: '20:1',
                name: 'Screen A',
                type: 'FRAME',
                absoluteBoundingBox: { x: 320, y: 40, width: 390, height: 844 },
                layoutMode: 'VERTICAL',
                itemSpacing: 16,
                paddingTop: 24,
                paddingRight: 20,
                paddingBottom: 24,
                paddingLeft: 20,
                fills: [{ type: 'SOLID', color: { r: 1, g: 1, b: 1, a: 1 } }],
                children: [
                  {
                    id: '20:2',
                    name: 'Pay CTA',
                    type: 'INSTANCE',
                    componentId: '10:2',
                    absoluteBoundingBox: { x: 340, y: 120, width: 350, height: 48 },
                    reactions: [
                      {
                        trigger: { type: 'ON_CLICK' },
                        action: { type: 'NODE', destinationId: '30:1', navigation: 'NAVIGATE' },
                      },
                    ],
                  },
                  {
                    id: '20:3',
                    name: 'Wave Badge',
                    type: 'VECTOR',
                    absoluteBoundingBox: { x: 340, y: 200, width: 48, height: 48 },
                    fillGeometry: [{ path: 'M 0 24 C 12 0 36 0 48 24 L 24 48 Z' }],
                    fills: [{ type: 'GRADIENT_RADIAL', gradientStops: [{ color: { r: 0.2, g: 0.7, b: 0.9, a: 1 }, position: 0 }] }],
                  },
                  {
                    id: '20:4',
                    name: 'Hero Photo',
                    type: 'RECTANGLE',
                    absoluteBoundingBox: { x: 340, y: 270, width: 200, height: 120 },
                    fills: [{ type: 'IMAGE', imageRef: 'img_missing_001' }],
                    effects: [{ type: 'INNER_SHADOW', radius: 8 }],
                  },
                ],
              },
              {
                id: '30:1',
                name: 'Confirmation Screen',
                type: 'FRAME',
                absoluteBoundingBox: { x: 760, y: 40, width: 390, height: 844 },
                fills: [{ type: 'SOLID', color: { r: 0.96, g: 0.98, b: 1, a: 1 } }],
                children: [],
              },
            ],
          },
        ],
      },
    };

    const { document, report } = convertFigmaFileToDocument(fixture, { fileKey: 'AbCdEf1234567890' });
    const validation = validateDesignDocument(document);
    expect(validation.ok).toBe(true);
    expect(report.pages).toBe(1);
    expect(report.components).toBe(1);
    expect(report.textElements).toBe(1);
    expect(report.images).toBe(1);
    expect(report.failedAssets).toHaveLength(1);
    expect(report.failedAssets[0]!.assetId).toBe('img_missing_001');
    expect(report.unsupportedProperties).toBeGreaterThanOrEqual(2);
    expect(report.warnings.some((w) => w.code === 'FIGMA_FILL_UNSUPPORTED')).toBe(true);
    expect(report.warnings.some((w) => w.code === 'FIGMA_EFFECT_UNSUPPORTED')).toBe(true);

    const nodes = Object.values(document.nodes);
    const comp = Object.values(document.components)[0]!;
    expect(comp.variantGroup).toBe('Button Variants');
    expect(comp.variantProperties).toEqual({ Variant: 'Primary' });

    const inst = nodes.find((n) => n.name === 'Pay CTA')!;
    expect(inst.type).toBe('instance');
    expect(inst.componentId).toBe(comp.id);
    expect(inst.interactions?.[0]?.action).toBe('navigate');
    expect(nodes.find((n) => n.id === inst.interactions?.[0]?.targetFrameId)?.name).toBe('Confirmation Screen');

    const vectorNode = nodes.find((n) => n.name === 'Wave Badge')!;
    expect(vectorNode.type).toBe('path');
    expect(vectorNode.closed).toBe(true);
    expect(vectorNode.points?.length).toBeGreaterThanOrEqual(3);
  });

  it('parses SVG markup into editable paths, shapes, groups, and text with filter warnings', () => {
    const svg = `
      <svg viewBox="0 0 320 200">
        <defs><filter id="blur1"/></defs>
        <g id="CardGroup" transform="translate(16, 24)">
          <rect id="Bg" x="0" y="0" width="200" height="120" rx="12" fill="#4f46e5" stroke="#ffffff" stroke-width="2" />
          <circle id="Dot" cx="170" cy="30" r="10" fill="#22c55e" />
          <path id="Wave" d="M 10 90 C 40 60 80 110 120 80 Z" fill="none" stroke="#f8fafc" stroke-width="3" />
          <text id="Title" x="20" y="42" font-size="18" fill="#ffffff">SVG Vector Ready</text>
        </g>
      </svg>`;
    const { document, report } = parseSvgToDocument(svg, { projectName: 'Hero SVG' });
    expect(validateDesignDocument(document).ok).toBe(true);
    expect(report.source).toBe('svg');
    expect(report.textElements).toBe(1);
    expect(report.warnings.some((w) => w.code === 'SVG_FILTER_UNSUPPORTED')).toBe(true);

    const nodes = Object.values(document.nodes);
    expect(nodes.some((n) => n.name === 'Bg' && n.type === 'rect' && n.cornerRadius === 12)).toBe(true);
    expect(nodes.some((n) => n.name === 'Dot' && n.type === 'ellipse')).toBe(true);
    expect(nodes.some((n) => n.name === 'Wave' && n.type === 'path' && (n.points?.length ?? 0) >= 2)).toBe(true);
    expect(nodes.some((n) => n.name === 'Title' && n.type === 'text' && n.characters === 'SVG Vector Ready')).toBe(true);

    const pathParsed = parseSvgPathData('M 10 20 L 60 20 L 60 80 Z');
    expect(pathParsed.closed).toBe(true);
    expect(pathParsed.bounds).toEqual({ x: 10, y: 20, width: 50, height: 60 });
  });

  it('loads craftpad-interchange bundles from the Figma Bridge Plugin format', () => {
    const bundle = {
      format: 'craftpad-interchange',
      version: '1.2',
      figmaFile: {
        name: 'Plugin Bridge Bundle',
        document: {
          id: '0:0',
          type: 'DOCUMENT',
          children: [
            {
              id: '0:1',
              name: 'Main Page',
              type: 'CANVAS',
              children: [
                {
                  id: '1:2',
                  name: 'Card Frame',
                  type: 'FRAME',
                  absoluteBoundingBox: { x: 0, y: 0, width: 320, height: 240 },
                  layoutMode: 'VERTICAL',
                  children: [],
                },
              ],
            },
          ],
        },
      },
    };
    const parsed = parseCraftpadInterchange(bundle);
    expect(parsed).not.toBeNull();
    expect(parsed!.report.source).toBe('figma-plugin');
    expect(Object.values(parsed!.document.nodes).some((n) => n.name === 'Card Frame')).toBe(true);
  });
});
