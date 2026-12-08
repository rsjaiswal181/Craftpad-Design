import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  createEmptyDocument,
  createStarterTemplates,
  MAX_DOCUMENT_NODES,
  validateDesignDocument,
  validateDesignOperation,
} from '@craftpad/shared';
import { buildPdfFromJpeg, exportNodeToCss, exportPageToSvg } from '../export.js';
import {
  computeAutoLayoutPatches,
  computeSnapGuides,
  getAbsoluteBounds,
  hitTestPage,
  hitTestResizeHandle,
  screenToWorld,
  worldToScreen,
} from '../geometry.js';

describe('craftPadDesign shared ops, geometry & export coverage', () => {
  it('handles full operation lifecycle: add_subtree, reparent, delete cascade, components & comments', () => {
    let doc = createEmptyDocument('doc_full', 'Full Ops');
    const pageId = doc.activePageId;
    const frameId = doc.pages[0].rootIds[0];

    // Convert frame_main to a component definition
    doc = applyOperation(doc, {
      type: 'create_component',
      pageId,
      nodeId: frameId,
      component: {
        id: 'cmp_card',
        name: 'HeroCard',
        masterNodeId: frameId,
        pageId,
      },
    });
    expect(doc.components['cmp_card']?.name).toBe('HeroCard');
    expect(doc.nodes[frameId]?.type).toBe('component');

    // Add subtree (container + nested child)
    doc = applyOperation(doc, {
      type: 'add_subtree',
      pageId,
      rootId: 'grp_1',
      parentId: frameId,
      nodes: [
        {
          id: 'grp_1',
          type: 'group',
          name: 'CardGroup',
          parentId: frameId,
          x: 20,
          y: 20,
          width: 300,
          height: 180,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [],
          strokes: [],
          effects: [],
          children: ['rect_inner'],
        },
        {
          id: 'rect_inner',
          type: 'rect',
          name: 'Inner',
          parentId: 'grp_1',
          x: 10,
          y: 12,
          width: 100,
          height: 40,
          rotation: 0,
          opacity: 0.85,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: '#22c55e', opacity: 1, visible: true }],
          strokes: [{ color: '#0f172a', width: 2, opacity: 1, visible: true }],
          effects: [],
        },
      ],
    });
    expect(getAbsoluteBounds(doc.nodes, 'rect_inner')).toEqual({
      x: 150,
      y: 112,
      width: 100,
      height: 40,
    });

    // Reparent rect_inner directly under page root
    doc = applyOperation(doc, {
      type: 'reparent_node',
      pageId,
      nodeId: 'rect_inner',
      newParentId: null,
      newX: 50,
      newY: 60,
    });
    expect(doc.pages[0].rootIds).toContain('rect_inner');
    expect(doc.nodes['grp_1'].children).not.toContain('rect_inner');

    // Comments lifecycle
    doc = applyOperation(doc, {
      type: 'add_comment',
      comment: {
        id: 'cmt_1',
        pageId,
        x: 90,
        y: 90,
        author: 'QA',
        color: '#6366f1',
        text: 'Check padding',
        createdAt: new Date().toISOString(),
        resolved: false,
      },
    });
    doc = applyOperation(doc, { type: 'toggle_comment_resolved', commentId: 'cmt_1' });
    expect(doc.comments[0].resolved).toBe(true);
    doc = applyOperation(doc, { type: 'delete_comment', commentId: 'cmt_1' });
    expect(doc.comments).toHaveLength(0);

    // Rename document & page
    doc = applyOperation(doc, { type: 'rename_page', pageId, name: 'Landing Page' });
    doc = applyOperation(doc, { type: 'rename_document', name: 'Renamed Deck' });
    expect(doc.pages[0].name).toBe('Landing Page');
    expect(doc.name).toBe('Renamed Deck');

    // Deleting master node removes its component registration too
    doc = applyOperation(doc, { type: 'delete_nodes', pageId, nodeIds: [frameId] });
    expect(doc.nodes[frameId]).toBeUndefined();
    expect(doc.nodes['grp_1']).toBeUndefined();
    expect(doc.components['cmp_card']).toBeUndefined();
  });

  it('computes vertical auto-layout, centered cross-alignment, coordinate transforms & resize handles', () => {
    let doc = createEmptyDocument('doc_al', 'AutoLayout');
    const fid = doc.pages[0].rootIds[0];
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: fid,
      patch: {
        width: 400,
        height: 500,
        layoutMode: 'vertical',
        itemSpacing: 20,
        paddingTop: 30,
        paddingLeft: 20,
        paddingRight: 20,
        counterAxisAlign: 'center',
      },
    });
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: 'text_welcome',
      patch: { width: 200, height: 40 },
    });

    const patches = computeAutoLayoutPatches(doc.nodes, fid);
    const pText = patches.find((p) => p.nodeId === 'text_welcome');
    expect(pText?.patch).toEqual({ x: 100, y: 30 });

    const screenPt = worldToScreen(100, 200, { x: 40, y: 20 }, 2);
    expect(screenPt).toEqual({ x: 240, y: 420 });
    expect(screenToWorld(240, 420, { x: 40, y: 20 }, 2)).toEqual({ x: 100, y: 200 });

    const handle = hitTestResizeHandle({ x: 100, y: 100, width: 200, height: 100 }, 300, 200, 1);
    expect(handle).toBe('se');

    const hSnap = computeSnapGuides(
      { x: 50, y: 102, width: 80, height: 60 },
      [{ x: 200, y: 100, width: 80, height: 60 }],
      6,
    );
    expect(hSnap.dy).toBe(-2);
    expect(hSnap.guides.some((g) => g.orientation === 'horizontal')).toBe(true);
  });

  it('exports gradients, ellipses, paths, lines & flex CSS tokens accurately', () => {
    const templates = createStarterTemplates();
    expect(templates.length).toBe(3);
    const studioDoc = templates[0].create('proj_studio');

    // Also add vector path & line onto active page
    let doc = applyOperation(studioDoc, {
      type: 'add_node',
      pageId: studioDoc.activePageId,
      node: {
        id: 'path_1',
        type: 'path',
        name: 'VectorLine',
        parentId: null,
        x: 10,
        y: 10,
        width: 100,
        height: 40,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [{ color: '#38bdf8', width: 3, opacity: 1, visible: true }],
        effects: [],
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 40 },
        ],
        closed: false,
      },
    });
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: Object.keys(doc.nodes)[0],
      patch: { layoutMode: 'horizontal', itemSpacing: 16 },
    });

    const svg = exportPageToSvg(doc, doc.activePageId);
    expect(svg).toContain('<linearGradient');
    expect(svg).toContain('<ellipse');
    expect(svg).toContain('<path d="M 10 10 L 110 50"');

    const rootNode = doc.nodes[Object.keys(doc.nodes)[0]];
    const css = exportNodeToCss(rootNode);
    expect(css).toContain('display: flex;');
    expect(css).toContain('gap: 16px;');
  });

  it('enforces document node caps and component entry sanitization', () => {
    const nodes: Record<string, unknown> = {};
    for (let i = 0; i <= MAX_DOCUMENT_NODES; i++) {
      nodes[`n_${i}`] = { id: `n_${i}`, type: 'rect' };
    }
    const overCap = validateDesignDocument({
      id: 'd1',
      name: 'TooBig',
      version: 1,
      updatedAt: new Date().toISOString(),
      activePageId: 'page_1',
      pages: [{ id: 'page_1', name: 'P1', rootIds: [], backgroundColor: '#18181f' }],
      nodes,
      components: {},
      comments: [],
    });
    expect(overCap.ok).toBe(false);

    const doc = createEmptyDocument('d_cmp', 'ComponentValidation');
    const check = validateDesignDocument({
      ...doc,
      components: {
        cmp_valid: {
          id: 'cmp_valid',
          name: 'ValidBtn',
          masterNodeId: 'frame_main',
          pageId: 'page_1',
        },
        bad_key: { id: 'mismatch', masterNodeId: '../etc', pageId: 'page_1' },
      },
    });
    expect(check.ok).toBe(true);
    if (check.ok) {
      expect(check.document.components['cmp_valid']?.name).toBe('ValidBtn');
      expect(check.document.components['bad_key']).toBeUndefined();
    }

    expect(hitTestPage(doc, 'missing_page', 10, 10)).toBeNull();
    expect(validateDesignOperation({ type: 'unsupported_op' }).ok).toBe(false);
  });

  it('supports grouping, ungrouping, reordering, detaching, hug/fill auto-layout & PDF/polygon export', () => {
    let doc = createEmptyDocument('doc_adv', 'Advanced');
    const pageId = doc.activePageId;
    const frameId = doc.pages[0].rootIds[0];

    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'poly_1',
        type: 'polygon',
        name: 'Tri',
        parentId: frameId,
        x: 20,
        y: 20,
        width: 80,
        height: 80,
        sides: 3,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#10b981', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
      },
    });
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'star_1',
        type: 'star',
        name: 'BadgeStar',
        parentId: frameId,
        x: 140,
        y: 30,
        width: 60,
        height: 60,
        sides: 5,
        innerRadiusRatio: 0.45,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#f59e0b', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
      },
    });

    // Group & Ungroup
    doc = applyOperation(doc, {
      type: 'group_nodes',
      pageId,
      groupId: 'grp_mix',
      name: 'ShapesGroup',
      nodeIds: ['poly_1', 'star_1'],
    });
    expect(doc.nodes['grp_mix']?.children).toEqual(['poly_1', 'star_1']);
    doc = applyOperation(doc, { type: 'reorder_layer', pageId, nodeId: 'poly_1', direction: 'up' });
    expect(doc.nodes['grp_mix']?.children).toEqual(['star_1', 'poly_1']);
    doc = applyOperation(doc, { type: 'ungroup_node', pageId, groupId: 'grp_mix' });
    expect(doc.nodes['grp_mix']).toBeUndefined();
    expect(doc.nodes['poly_1']?.parentId).toBe(frameId);

    // Hug & Fill Auto Layout (text_welcome is 560px wide, so a 700px container gives inner width 652px)
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: frameId,
      patch: { layoutMode: 'vertical', width: 700, paddingLeft: 24, paddingRight: 24, sizingVertical: 'hug' },
    });
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: 'poly_1',
      patch: { sizingHorizontal: 'fill' },
    });
    const alPatches = computeAutoLayoutPatches(doc.nodes, frameId);
    const polyPatch = alPatches.find((p) => p.nodeId === 'poly_1');
    expect(polyPatch?.patch.width).toBe(652);

    // SVG & PDF bytes
    const svg = exportPageToSvg(doc, pageId);
    expect(svg).toContain('<polygon points=');
    const pdfBytes = buildPdfFromJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 800, 600);
    const pdfHeader = new TextDecoder().decode(pdfBytes.subarray(0, 8));
    expect(pdfHeader).toBe('%PDF-1.4');
    expect(new TextDecoder().decode(pdfBytes.subarray(pdfBytes.length - 6))).toContain('%%EOF');
  });
});
