import { describe, expect, it } from 'vitest';
import { applyOperation, createEmptyDocument } from '@craftpad/shared';
import {
  computeAutoLayoutPatches,
  computeSnapGuides,
  getAbsoluteBounds,
  hitTestPage,
} from '../geometry.js';
import { exportNodeToCss, exportPageToSvg } from '../export.js';

describe('craftPadDesign canvas engine', () => {
  it('computes nested absolute bounds and hit-tests deepest unlocked child', () => {
    const doc = createEmptyDocument('doc_1', 'Demo');
    const pageId = doc.activePageId;
    const frameId = doc.pages[0].rootIds[0];

    const updated = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'btn_1',
        type: 'rect',
        name: 'Primary Button',
        parentId: frameId,
        x: 40,
        y: 200,
        width: 160,
        height: 48,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        cornerRadius: 10,
      },
    });

    const abs = getAbsoluteBounds(updated.nodes, 'btn_1');
    expect(abs).toEqual({ x: 160, y: 280, width: 160, height: 48 });

    const hit = hitTestPage(updated, pageId, 200, 300);
    expect(hit).toBe('btn_1');
  });

  it('computes smart snap guides and auto-layout reflow patches', () => {
    const snap = computeSnapGuides(
      { x: 103, y: 50, width: 100, height: 80 },
      [{ x: 100, y: 200, width: 100, height: 80 }],
      6,
    );
    expect(snap.dx).toBe(-3);
    expect(snap.guides.some((g) => g.orientation === 'vertical' && g.position === 100)).toBe(true);

    const doc = createEmptyDocument('doc_2', 'Layout');
    const frameId = doc.pages[0].rootIds[0];
    let next = applyOperation(doc, {
      type: 'update_node',
      nodeId: frameId,
      patch: { layoutMode: 'horizontal', itemSpacing: 16, paddingLeft: 24, paddingTop: 24 },
    });
    next = applyOperation(next, {
      type: 'add_node',
      pageId: doc.activePageId,
      node: {
        id: 'box_a',
        type: 'rect',
        name: 'Box A',
        parentId: frameId,
        x: 0,
        y: 0,
        width: 120,
        height: 40,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [],
        effects: [],
      },
    });
    const patches = computeAutoLayoutPatches(next.nodes, frameId);
    expect(patches.length).toBeGreaterThanOrEqual(3);
    const welcomePatch = patches.find((p) => p.nodeId === 'text_welcome');
    const boxAPatch = patches.find((p) => p.nodeId === 'box_a');
    expect(welcomePatch?.patch.x).toBe(24);
    expect(boxAPatch?.patch.x).toBe(24 + 560 + 16);
  });

  it('exports valid SVG and CSS inspect output', () => {
    const doc = createEmptyDocument('doc_3', 'ExportTest');
    const svg = exportPageToSvg(doc, doc.activePageId);
    expect(svg).toContain('<svg');
    expect(svg).toContain('ExportTest — Start Designing');

    const css = exportNodeToCss(doc.nodes['frame_main']);
    expect(css).toContain('width: 1440px;');
    expect(css).toContain('border-radius: 8px;');
  });

  it('adds a new page and populates its starter frame cleanly', () => {
    const doc = createEmptyDocument('doc_4', 'PagesTest');
    let next = applyOperation(doc, {
      type: 'add_page',
      page: {
        id: 'page_2',
        name: 'Page 2',
        rootIds: [],
        backgroundColor: '#18181f',
      },
    });
    next = applyOperation(next, {
      type: 'add_node',
      pageId: 'page_2',
      node: {
        id: 'frame_p2',
        type: 'frame',
        name: 'Page 2 Frame',
        parentId: null,
        x: 120,
        y: 80,
        width: 1440,
        height: 900,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        children: [],
      },
    });
    const page2 = next.pages.find((p) => p.id === 'page_2');
    expect(page2?.rootIds).toEqual(['frame_p2']);
    expect(next.nodes['frame_p2']?.width).toBe(1440);
  });
});
