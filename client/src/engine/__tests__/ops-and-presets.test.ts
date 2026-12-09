import { describe, expect, it } from 'vitest';
import {
  applyOperation,
  createEmptyDocument,
  createStarterTemplates,
  MAX_DOCUMENT_NODES,
  validateDesignDocument,
  validateDesignOperation,
} from '@craftpad/shared';
import { buildPdfFromJpeg, exportNodeToCss, exportNodeToSvg, exportPageToSvg } from '../export.js';
import { formatCssUnit } from '../../components/DevInspectPanel.js';
import { booleanCombineNodes } from '../boolean.js';
import {
  computeAutoLayoutPatches,
  computeConstraintPatches,
  computeRecursiveAutoLayoutPatches,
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
    expect(templates.length).toBe(4);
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

  it('performs Boolean Union/Subtract/Intersect/Exclude, Bézier SVG curves & Guide snapping', () => {
    let doc = createEmptyDocument('doc_bool', 'BooleanBezierGuides');
    const pageId = doc.activePageId;

    const makeRect = (id: string, x: number, y: number, w: number, h: number) => ({
      id,
      type: 'rect' as const,
      name: id,
      parentId: null,
      x,
      y,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid' as const, color: '#6366f1', opacity: 1, visible: true }],
      strokes: [],
      effects: [],
    });

    doc = applyOperation(doc, { type: 'add_node', pageId, node: makeRect('rA', 0, 0, 100, 100) });
    doc = applyOperation(doc, { type: 'add_node', pageId, node: makeRect('rB', 50, 50, 100, 100) });
    doc = applyOperation(doc, { type: 'add_node', pageId, node: makeRect('rHole', 25, 25, 40, 40) });

    const unionRes = booleanCombineNodes(doc.nodes, ['rA', 'rB'], 'union');
    expect(unionRes).not.toBeNull();
    expect(unionRes?.x).toBe(0);
    expect(unionRes?.y).toBe(0);
    expect(unionRes?.width).toBe(150);
    expect(unionRes?.height).toBe(150);
    expect(unionRes?.contours.length).toBe(1);

    const intersectRes = booleanCombineNodes(doc.nodes, ['rA', 'rB'], 'intersect');
    expect(intersectRes?.x).toBe(50);
    expect(intersectRes?.y).toBe(50);
    expect(intersectRes?.width).toBe(50);
    expect(intersectRes?.height).toBe(50);

    // Subtracting a strictly interior hole yields 2 evenodd contours cleanly
    const holeSub = booleanCombineNodes(doc.nodes, ['rA', 'rHole'], 'subtract');
    expect(holeSub?.contours.length).toBe(2);
    expect(holeSub?.fillRule).toBe('evenodd');

    const excludeRes = booleanCombineNodes(doc.nodes, ['rA', 'rB'], 'exclude');
    expect(excludeRes?.contours.length).toBe(2);

    // Replace nodes atomically via replace_nodes_with
    doc = applyOperation(doc, {
      type: 'replace_nodes_with',
      pageId,
      removeIds: ['rA', 'rHole'],
      node: {
        id: 'bool_donut',
        type: 'path',
        name: 'Subtract',
        parentId: null,
        x: holeSub!.x,
        y: holeSub!.y,
        width: holeSub!.width,
        height: holeSub!.height,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#ef4444', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        points: [
          { x: 0, y: 0, cp2x: 40, cp2y: -20 },
          { x: 100, y: 0, cp1x: 60, cp1y: 20 },
        ],
        contours: holeSub!.contours,
        fillRule: 'evenodd',
        closed: true,
      },
    });
    expect(doc.nodes['rA']).toBeUndefined();
    expect(doc.nodes['rHole']).toBeUndefined();
    expect(doc.nodes['bool_donut']?.fillRule).toBe('evenodd');

    // Verify Bézier curve path SVG C commands
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'curve_1',
        type: 'path',
        name: 'BezierCurve',
        parentId: null,
        x: 10,
        y: 10,
        width: 120,
        height: 80,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [{ color: '#38bdf8', width: 2, opacity: 1, visible: true }],
        effects: [],
        points: [
          { x: 0, y: 40, cp2x: 40, cp2y: -10 },
          { x: 120, y: 40, cp1x: 80, cp1y: 90 },
        ],
        closed: false,
      },
    });
    const svg = exportPageToSvg(doc, pageId);
    expect(svg).toContain('fill-rule="evenodd"');
    expect(svg).toContain('C 50 0 90 100 130 50');

    // Persistent page guides + snapping
    doc = applyOperation(doc, {
      type: 'set_page_guides',
      pageId,
      guides: [{ id: 'g1', orientation: 'vertical', position: 300 }],
    });
    expect(doc.pages[0].guides).toEqual([{ id: 'g1', orientation: 'vertical', position: 300 }]);
    const snapped = computeSnapGuides(
      { x: 296, y: 40, width: 100, height: 80 },
      [],
      6,
      doc.pages[0].guides,
    );
    expect(snapped.dx).toBe(4);
    expect(snapped.guides.some((g) => g.orientation === 'vertical' && g.position === 300)).toBe(true);
  });

  it('supports Design System styles, theme variable modes, component props, variants & instance swapping while preserving v1.0.x compatibility', () => {
    // 1. Backward compatibility with a v1.0.4 document lacking styles/variableCollections/variables
    const legacy = createEmptyDocument('legacy_v104', 'Legacy Doc');
    const validatedLegacy = validateDesignDocument(JSON.parse(JSON.stringify(legacy)));
    expect(validatedLegacy.ok).toBe(true);
    if (!validatedLegacy.ok) throw new Error(validatedLegacy.error);

    let doc = validatedLegacy.document;
    const pageId = doc.activePageId;
    const frameId = doc.pages[0].rootIds[0];

    // Add rectangle & text node
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'rect_token',
        type: 'rect',
        name: 'Surface Box',
        parentId: frameId,
        x: 20,
        y: 20,
        width: 140,
        height: 48,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        cornerRadius: 8,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
      },
    });
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'txt_token',
        type: 'text',
        name: 'Label',
        parentId: frameId,
        x: 32,
        y: 34,
        width: 100,
        height: 20,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        characters: 'Save',
        fontSize: 14,
        fontWeight: 500,
      },
    });

    // 2. Color & Text styles propagate globally on update
    doc = applyOperation(doc, {
      type: 'upsert_style',
      style: {
        id: 'sty_brand',
        name: 'Brand/Primary',
        kind: 'color',
        paint: { type: 'solid', color: '#6366f1', opacity: 1, visible: true },
      },
    });
    doc = applyOperation(doc, {
      type: 'apply_style',
      nodeId: 'rect_token',
      kind: 'color',
      styleId: 'sty_brand',
    });
    expect(doc.nodes['rect_token'].fills[0]).toMatchObject({ color: '#6366f1' });

    doc = applyOperation(doc, {
      type: 'upsert_style',
      style: {
        id: 'sty_brand',
        name: 'Brand/Primary',
        kind: 'color',
        paint: { type: 'solid', color: '#ec4899', opacity: 1, visible: true },
      },
    });
    expect(doc.nodes['rect_token'].fills[0]).toMatchObject({ color: '#ec4899' });

    // 3. Variables with Light / Dark mode collection switch
    doc = applyOperation(doc, {
      type: 'upsert_variable_collection',
      collection: {
        id: 'col_theme',
        name: 'Theme',
        modes: [
          { id: 'mode_light', name: 'Light' },
          { id: 'mode_dark', name: 'Dark' },
        ],
        activeModeId: 'mode_light',
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable',
      variable: {
        id: 'var_text',
        collectionId: 'col_theme',
        name: 'text/primary',
        type: 'color',
        valuesByMode: { mode_light: '#0f172a', mode_dark: '#f8fafc' },
      },
    });
    doc = applyOperation(doc, {
      type: 'bind_variable',
      nodeId: 'txt_token',
      field: 'fillColor',
      variableId: 'var_text',
    });
    expect(doc.nodes['txt_token'].fills[0]).toMatchObject({ color: '#0f172a' });

    doc = applyOperation(doc, {
      type: 'set_collection_mode',
      collectionId: 'col_theme',
      modeId: 'mode_dark',
    });
    expect(doc.nodes['txt_token'].fills[0]).toMatchObject({ color: '#f8fafc' });

    // 4. Component with exposed Text + Boolean props, instance propagation & variant swap
    doc = applyOperation(doc, {
      type: 'create_component',
      pageId,
      nodeId: frameId,
      component: {
        id: 'cmp_primary',
        name: 'Button / Primary',
        masterNodeId: frameId,
        pageId,
        variantGroup: 'Button',
        variantProperties: { Variant: 'Primary' },
        props: [
          { id: 'p_label', name: 'Label', type: 'text', defaultValue: 'Save', targetNodeId: 'txt_token' },
          { id: 'p_show', name: 'Show BG', type: 'boolean', defaultValue: true, targetNodeId: 'rect_token' },
        ],
      },
    });
    doc = applyOperation(doc, {
      type: 'update_component_def',
      componentId: 'cmp_primary',
      patch: {
        variantGroup: 'Button',
        variantProperties: { Variant: 'Primary' },
        props: [
          { id: 'p_label', name: 'Label', type: 'text', defaultValue: 'Save', targetNodeId: 'txt_token' },
          { id: 'p_show', name: 'Show BG', type: 'boolean', defaultValue: true, targetNodeId: 'rect_token' },
        ],
      },
    });
    doc = applyOperation(doc, {
      type: 'add_subtree',
      pageId,
      rootId: 'inst_btn',
      parentId: null,
      nodes: [
        {
          id: 'inst_btn',
          type: 'instance',
          name: 'Button / Primary',
          parentId: null,
          sourceNodeId: frameId,
          componentId: 'cmp_primary',
          x: 600,
          y: 80,
          width: 200,
          height: 60,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
          children: ['inst_rect', 'inst_txt'],
        },
        {
          id: 'inst_rect',
          type: 'rect',
          name: 'BG',
          parentId: 'inst_btn',
          sourceNodeId: 'rect_token',
          x: 0,
          y: 0,
          width: 140,
          height: 48,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: '#ec4899', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
        },
        {
          id: 'inst_txt',
          type: 'text',
          name: 'Label',
          parentId: 'inst_btn',
          sourceNodeId: 'txt_token',
          x: 10,
          y: 10,
          width: 100,
          height: 20,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
          characters: 'Save',
        },
      ],
    });

    doc = applyOperation(doc, {
      type: 'set_instance_prop',
      nodeId: 'inst_btn',
      propId: 'p_label',
      value: 'Publish',
    });
    doc = applyOperation(doc, {
      type: 'set_instance_prop',
      nodeId: 'inst_btn',
      propId: 'p_show',
      value: false,
    });
    expect(doc.nodes['inst_txt'].characters).toBe('Publish');
    expect(doc.nodes['inst_rect'].visible).toBe(false);

    // Swap instance to secondary variant
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'cmp_sec_master',
        type: 'frame',
        name: 'Button / Secondary',
        parentId: null,
        x: 900,
        y: 80,
        width: 180,
        height: 48,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#0ea5e9', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        children: [],
      },
    });
    doc = applyOperation(doc, {
      type: 'create_component',
      pageId,
      nodeId: 'cmp_sec_master',
      component: {
        id: 'cmp_secondary',
        name: 'Button / Secondary',
        masterNodeId: 'cmp_sec_master',
        pageId,
        variantGroup: 'Button',
        variantProperties: { Variant: 'Secondary' },
      },
    });
    doc = applyOperation(doc, {
      type: 'swap_instance',
      nodeId: 'inst_btn',
      targetComponentId: 'cmp_secondary',
      childSeed: 'sw1',
    });
    expect(doc.nodes['inst_btn'].componentId).toBe('cmp_secondary');
    expect(doc.nodes['inst_btn'].fills[0]).toMatchObject({ color: '#0ea5e9' });
    expect(doc.nodes['inst_btn'].x).toBe(600);
    expect(doc.nodes['inst_btn'].y).toBe(80);
    expect(doc.nodes['inst_rect']).toBeUndefined();

    // Ensure full document passes schema validation & operation round-trip
    const revalidated = validateDesignDocument(JSON.parse(JSON.stringify(doc)));
    expect(revalidated.ok).toBe(true);
    const opCheck = validateDesignOperation({
      type: 'swap_instance',
      nodeId: 'inst_btn',
      targetComponentId: 'cmp_secondary',
    });
    expect(opCheck.ok).toBe(true);
  });

  it('calculates Grid Auto Layout, Wrap, Absolute exclusion, Min/Max clamping, Recursive Nested Reflow & Constraints', () => {
    const baseNode = (id: string, parentId: string | null, w: number, h: number) => ({
      id,
      type: 'rect' as const,
      name: id,
      parentId,
      x: 0,
      y: 0,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid' as const, color: '#6366f1', opacity: 1, visible: true }],
      strokes: [],
      effects: [],
    });

    // 1. Grid Auto Layout with 2 columns + Fill children + Absolute pinned badge
    const gridNodes = {
      grid_box: {
        ...baseNode('grid_box', null, 340, 200),
        type: 'frame' as const,
        layoutMode: 'grid' as const,
        gridColumns: 2,
        gridColumnGap: 20,
        itemSpacing: 16,
        paddingTop: 20,
        paddingRight: 20,
        paddingBottom: 20,
        paddingLeft: 20,
        sizingVertical: 'hug' as const,
        children: ['g1', 'g2', 'g3', 'g_abs'],
      },
      g1: { ...baseNode('g1', 'grid_box', 80, 50), sizingHorizontal: 'fill' as const },
      g2: { ...baseNode('g2', 'grid_box', 80, 70), sizingHorizontal: 'fill' as const },
      g3: { ...baseNode('g3', 'grid_box', 60, 40), sizingHorizontal: 'fill' as const },
      g_abs: {
        ...baseNode('g_abs', 'grid_box', 24, 24),
        layoutPositioning: 'absolute' as const,
        x: 310,
        y: 8,
      },
    };
    const gPatches = computeAutoLayoutPatches(gridNodes, 'grid_box');
    const byId = Object.fromEntries(gPatches.map((p) => [p.nodeId, p.patch]));
    // Track width = (340 - 40 - 20) / 2 = 140
    expect(byId['g1']).toEqual({ x: 20, y: 20, width: 140 });
    expect(byId['g2']).toEqual({ x: 180, y: 20, width: 140 });
    expect(byId['g3']).toEqual({ x: 20, y: 106, width: 140 }); // 20 + rowMaxH(70) + gap(16)
    expect(byId['g_abs']).toBeUndefined();
    expect(byId['grid_box'].height).toBe(166); // 106 + 40 + 20

    // 2. Wrap Horizontal Auto Layout across 2 rows
    const wrapNodes = {
      wrap_row: {
        ...baseNode('wrap_row', null, 240, 120),
        type: 'frame' as const,
        layoutMode: 'horizontal' as const,
        layoutWrap: 'wrap' as const,
        itemSpacing: 10,
        paddingTop: 10,
        paddingRight: 10,
        paddingBottom: 10,
        paddingLeft: 10,
        sizingVertical: 'hug' as const,
        children: ['w1', 'w2', 'w3'],
      },
      w1: baseNode('w1', 'wrap_row', 100, 40),
      w2: baseNode('w2', 'wrap_row', 100, 40),
      w3: baseNode('w3', 'wrap_row', 100, 50),
    };
    const wPatches = Object.fromEntries(
      computeAutoLayoutPatches(wrapNodes, 'wrap_row').map((p) => [p.nodeId, p.patch]),
    );
    expect(wPatches['w1']).toEqual({ x: 10, y: 10 });
    expect(wPatches['w2']).toEqual({ x: 120, y: 10 });
    expect(wPatches['w3']).toEqual({ x: 10, y: 60 }); // wrapped onto second line
    expect(wPatches['wrap_row'].height).toBe(120); // 10 + 40 + 10 + 50 + 10

    // 3. Bottom-up nested Auto Layout propagation
    const nestedNodes = {
      outer: {
        ...baseNode('outer', null, 300, 100),
        type: 'frame' as const,
        layoutMode: 'vertical' as const,
        paddingTop: 16,
        paddingRight: 16,
        paddingBottom: 16,
        paddingLeft: 16,
        itemSpacing: 12,
        sizingHorizontal: 'hug' as const,
        sizingVertical: 'hug' as const,
        children: ['inner'],
      },
      inner: {
        ...baseNode('inner', 'outer', 120, 40),
        type: 'frame' as const,
        layoutMode: 'horizontal' as const,
        paddingTop: 10,
        paddingRight: 10,
        paddingBottom: 10,
        paddingLeft: 10,
        itemSpacing: 10,
        sizingHorizontal: 'hug' as const,
        sizingVertical: 'hug' as const,
        children: ['leaf_a', 'leaf_b'],
      },
      leaf_a: baseNode('leaf_a', 'inner', 150, 50),
      leaf_b: baseNode('leaf_b', 'inner', 150, 50),
    };
    const nestedPatches = Object.fromEntries(
      computeRecursiveAutoLayoutPatches(nestedNodes, 'inner').map((p) => [p.nodeId, p.patch]),
    );
    expect(nestedPatches['inner'].width).toBe(330); // 10 + 150 + 10 + 150 + 10
    expect(nestedPatches['outer'].width).toBe(362); // 16 + 330 + 16
    expect(nestedPatches['outer'].height).toBe(102); // 16 + 70 + 16

    // 4. Responsive Constraints when parent Freeform Frame resizes from 400x300 -> 500x360
    const freeformNodes = {
      free: {
        ...baseNode('free', null, 400, 300),
        type: 'frame' as const,
        layoutMode: 'none' as const,
        children: ['pin_tr', 'stretch_bar'],
      },
      pin_tr: {
        ...baseNode('pin_tr', 'free', 40, 40),
        x: 340,
        y: 20,
        constraints: { horizontal: 'max' as const, vertical: 'center' as const },
      },
      stretch_bar: {
        ...baseNode('stretch_bar', 'free', 200, 100),
        x: 40,
        y: 50,
        maxWidth: 260,
        constraints: { horizontal: 'stretch' as const, vertical: 'stretch' as const },
      },
    };
    const cPatches = Object.fromEntries(
      computeConstraintPatches(freeformNodes, 'free', 400, 300, 500, 360).map((p) => [p.nodeId, p.patch]),
    );
    expect(cPatches['pin_tr']).toEqual({ x: 440, y: 50 });
    expect(cPatches['stretch_bar']).toEqual({ width: 260, height: 160 }); // width clamped to maxWidth 260
  });

  it('validates and persists extended P3 prototyping interactions, flows, scroll modes & conditional variables', () => {
    let doc = createEmptyDocument('proto_p3', 'Prototype P3');
    const pageId = doc.activePageId;
    const frameA = doc.pages[0].rootIds[0];

    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: frameA,
      patch: {
        prototypeFlowName: 'Checkout Flow',
        overflowScroll: 'vertical',
        interactions: [
          {
            id: 'int_drag',
            trigger: 'on-drag',
            action: 'set-variable',
            targetFrameId: null,
            transition: 'smart-animate',
            durationMs: 350,
            easing: 'spring',
            variableId: 'var_step',
            variableValue: 'paid',
          },
          {
            id: 'int_key',
            trigger: 'on-key',
            keyTrigger: 'ArrowRight',
            action: 'navigate',
            targetFrameId: 'frame_next',
            transition: 'smart-animate',
            durationMs: 420,
            easing: 'ease-in-out',
            conditionVarId: 'var_step',
            conditionValue: 'paid',
          },
        ],
      },
    });

    const roundTrip = validateDesignDocument(JSON.parse(JSON.stringify(doc)));
    expect(roundTrip.ok).toBe(true);
    if (!roundTrip.ok) throw new Error(roundTrip.error);
    const updated = roundTrip.document.nodes[frameA];
    expect(updated.prototypeFlowName).toBe('Checkout Flow');
    expect(updated.overflowScroll).toBe('vertical');
    expect(updated.interactions).toHaveLength(2);
    expect(updated.interactions?.[0]).toMatchObject({
      trigger: 'on-drag',
      action: 'set-variable',
      variableId: 'var_step',
      variableValue: 'paid',
      easing: 'spring',
    });
    expect(updated.interactions?.[1]).toMatchObject({
      trigger: 'on-key',
      keyTrigger: 'ArrowRight',
      transition: 'smart-animate',
      durationMs: 420,
      conditionVarId: 'var_step',
      conditionValue: 'paid',
    });
  });

  it('generates accurate Developer Handoff CSS, single-node SVG & dev annotations', () => {
    let doc = createEmptyDocument('handoff_p4', 'Handoff P4');
    const pageId = doc.activePageId;
    const frameId = doc.pages[0].rootIds[0];
    doc = applyOperation(doc, {
      type: 'upsert_variable_collection',
      collection: {
        id: 'col_sys',
        name: 'System',
        modes: [{ id: 'm_def', name: 'Default' }],
        activeModeId: 'm_def',
      },
    });
    doc = applyOperation(doc, {
      type: 'upsert_variable',
      variable: {
        id: 'var_brand',
        collectionId: 'col_sys',
        name: 'brand/primary',
        type: 'color',
        valuesByMode: { m_def: '#4f46e5' },
      },
    });
    doc = applyOperation(doc, {
      type: 'update_node',
      nodeId: frameId,
      patch: {
        layoutMode: 'grid',
        gridColumns: 3,
        gridColumnGap: 20,
        itemSpacing: 16,
        paddingTop: 24,
        paddingRight: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        devStatus: 'ready',
        devNote: 'Use 12-col responsive breakpoint',
      },
    });
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'card_btn',
        type: 'rect',
        name: 'PrimaryCTA',
        parentId: frameId,
        x: 32,
        y: 48,
        width: 220,
        height: 44,
        rotation: 5,
        opacity: 0.95,
        visible: true,
        locked: false,
        cornerRadius: 10,
        fills: [{ type: 'solid', color: '#4f46e5', opacity: 1, visible: true }],
        strokes: [{ color: '#312e81', width: 2, opacity: 1, visible: true, dash: [4, 2] }],
        effects: [],
        variableBindings: { fillColor: 'var_brand' },
        devStatus: 'ready',
        devNote: 'Primary button focus ring 2px',
      },
    });

    const cssFrame = exportNodeToCss(doc.nodes[frameId], doc);
    expect(cssFrame).toContain('display: grid;');
    expect(cssFrame).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(cssFrame).toContain('padding: 24px 24px 24px 24px;');

    const cssBtn = exportNodeToCss(doc.nodes['card_btn'], doc);
    expect(cssBtn).toContain('transform: rotate(5deg);');
    expect(cssBtn).toContain('border: 2px dashed #312e81;');
    expect(cssBtn).toContain('var(--brand-primary)');

    const cssFrameRem = exportNodeToCss(doc.nodes[frameId], doc, 'rem');
    expect(cssFrameRem).toContain('padding: 1.5rem 1.5rem 1.5rem 1.5rem;');
    const cssBtnRem = exportNodeToCss(doc.nodes['card_btn'], doc, 'rem');
    expect(cssBtnRem).toContain('width: 13.75rem;');
    expect(cssBtnRem).toContain('height: 2.75rem;');
    expect(cssBtnRem).toContain('border-radius: 0.625rem;');

    const singleSvg = exportNodeToSvg(doc, 'card_btn');
    expect(singleSvg).toContain('viewBox="0 0 220 44"');
    expect(singleSvg).toContain('rx="10"');
    expect(singleSvg).not.toContain('Desktop 1440');

    const checked = validateDesignDocument(JSON.parse(JSON.stringify(doc)));
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.document.nodes['card_btn'].devStatus).toBe('ready');
      expect(checked.document.nodes['card_btn'].devNote).toBe('Primary button focus ring 2px');
    }
  });

  it('validates all 4 starter templates including Design System Starter and v1.0.x migration compatibility', () => {
    const templates = createStarterTemplates();
    expect(templates.map((t) => t.templateId)).toContain('design-system-starter');
    for (const tpl of templates) {
      const generated = tpl.create(`proj_${tpl.templateId}`);
      const validated = validateDesignDocument(JSON.parse(JSON.stringify(generated)));
      expect(validated.ok).toBe(true);
    }

    const ds = templates.find((t) => t.templateId === 'design-system-starter')!.create('proj_ds');
    expect(Object.keys(ds.styles ?? {}).length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(ds.variableCollections ?? {})).toHaveLength(1);
    expect(Object.keys(ds.components)).toHaveLength(2);
  });

  it('supports section container nodes and clamped normalized image crop metadata', () => {
    let doc = createEmptyDocument('sec_crop', 'Section & Crop');
    const pageId = doc.activePageId;
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'sec_1',
        type: 'section',
        name: 'Checkout Flow Section',
        parentId: null,
        x: 50,
        y: 50,
        width: 800,
        height: 500,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: 'rgba(100, 116, 139, 0.14)', opacity: 1, visible: true }],
        strokes: [{ color: '#64748b', width: 1.5, opacity: 1, visible: true }],
        effects: [],
        children: ['img_crop'],
      },
    });
    doc = applyOperation(doc, {
      type: 'add_node',
      pageId,
      node: {
        id: 'img_crop',
        type: 'image',
        name: 'Hero Photo',
        parentId: 'sec_1',
        x: 20,
        y: 20,
        width: 300,
        height: 200,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [],
        effects: [],
        crop: { x: 0.25, y: 0.1, width: 0.6, height: 0.8 },
      },
    });
    const validated = validateDesignDocument(JSON.parse(JSON.stringify(doc)));
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.document.nodes['sec_1'].type).toBe('section');
      expect(validated.document.nodes['img_crop'].crop).toEqual({ x: 0.25, y: 0.1, width: 0.6, height: 0.8 });
    }
  });

  it('converts CSS inspection units accurately and validates 5-stage Dev Mode statuses', () => {
    expect(formatCssUnit(32, 'px')).toBe('32px');
    expect(formatCssUnit(32, 'rem')).toBe('2rem');
    expect(formatCssUnit(24, 'rem')).toBe('1.5rem');
    expect(formatCssUnit(360, '%', 1440)).toBe('25%');

    const stages = ['draft', 'in-progress', 'ready-for-dev', 'in-development', 'completed'] as const;
    for (const status of stages) {
      const check = validateDesignOperation({
        type: 'update_node',
        nodeId: 'frame_main',
        patch: { devStatus: status },
      });
      expect(check.ok).toBe(true);
    }
  });
});
