import { describe, expect, it } from 'vitest';
import { applyOperation, createEmptyDocument } from '@craftpad/shared';
import {
  computeAutoLayoutPatches,
  computeResizeSnap,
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

    // Deleting Page 2 removes its nodes & switches active page back cleanly
    const deleted = applyOperation({ ...next, activePageId: 'page_2' }, {
      type: 'delete_page',
      pageId: 'page_2',
    });
    expect(deleted.pages).toHaveLength(1);
    expect(deleted.activePageId).toBe('page_1');
    expect(deleted.nodes['frame_p2']).toBeUndefined();
  });

  it('computes rotated AABB bounds, rotated hit-testing, and resize-handle snapping', () => {
    let doc = createEmptyDocument('doc_rot', 'RotTest');
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId: doc.activePageId,
      node: {
        id: 'rot_rect',
        type: 'rect',
        name: 'Rotated',
        parentId: null,
        x: 100,
        y: 100,
        width: 200,
        height: 40,
        rotation: 90,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
      },
    });
    // 200x40 centered at (200, 120) rotated 90deg -> visual AABB is 40x200 at (180, 20)
    const rotBounds = getAbsoluteBounds(doc.nodes, 'rot_rect', true)!;
    expect(Math.round(rotBounds.x)).toBe(180);
    expect(Math.round(rotBounds.y)).toBe(20);
    expect(Math.round(rotBounds.width)).toBe(40);
    expect(Math.round(rotBounds.height)).toBe(200);

    // Hit inside rotated top extension (200, 30) hits rot_rect; unrotated wing (130, 120) misses rot_rect & hits frame_main!
    expect(hitTestPage(doc, doc.activePageId, 200, 30)).toBe('rot_rect');
    expect(hitTestPage(doc, doc.activePageId, 130, 120)).toBe('frame_main');
    expect(hitTestPage(doc, doc.activePageId, 110, 120)).toBeNull();

    const snappedResize = computeResizeSnap(
      { x: 100, y: 100, width: 196, height: 80 },
      'e',
      [{ x: 300, y: 220, width: 100, height: 50 }],
      6,
    );
    expect(snappedResize.box.width).toBe(200);
    expect(snappedResize.guides[0]?.position).toBe(300);
  });
});
