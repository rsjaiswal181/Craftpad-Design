import type {
  DesignComment,
  DesignDocument,
  DesignGuide,
  DesignNode,
  DesignOperation,
  DesignPage,
  NodeType,
  Paint,
  PathPoint,
  Stroke,
} from './types.js';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{1,2000000}$/;

const VALID_NODE_TYPES = new Set<NodeType>([
  'frame',
  'rect',
  'ellipse',
  'line',
  'arrow',
  'polygon',
  'star',
  'image',
  'text',
  'path',
  'group',
  'component',
  'instance',
]);

export function sanitizeImageDataUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return SAFE_IMAGE_DATA_URL_RE.test(value) ? value : undefined;
}

export const MAX_DOCUMENT_NODES = 5000;
export const MAX_DOCUMENT_PAGES = 100;

export function isSafeIdentifier(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export function sanitizeColor(value: unknown, fallback = '#6366f1'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed) || RGB_COLOR_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function stripUnsafeKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = stripUnsafeKeys(v);
    }
    return out as T;
  }
  return input;
}

function finiteNumber(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function sanitizePaint(raw: unknown): Paint | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const opacity = Math.max(0, Math.min(1, finiteNumber(p.opacity, 1)));
  const visible = p.visible !== false;
  if (p.type === 'linear-gradient') {
    return {
      type: 'linear-gradient',
      startColor: sanitizeColor(p.startColor, '#6366f1'),
      endColor: sanitizeColor(p.endColor, '#06b6d4'),
      angle: finiteNumber(p.angle, 135),
      opacity,
      visible,
    };
  }
  return {
    type: 'solid',
    color: sanitizeColor(p.color, '#6366f1'),
    opacity,
    visible,
  };
}

function sanitizePathPoints(raw: unknown): PathPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 2000)
    .filter((pt): pt is Record<string, unknown> => Boolean(pt && typeof pt === 'object'))
    .map((pt) => {
      const out: PathPoint = { x: finiteNumber(pt.x, 0), y: finiteNumber(pt.y, 0) };
      if (typeof pt.cp1x === 'number' && Number.isFinite(pt.cp1x)) out.cp1x = pt.cp1x;
      if (typeof pt.cp1y === 'number' && Number.isFinite(pt.cp1y)) out.cp1y = pt.cp1y;
      if (typeof pt.cp2x === 'number' && Number.isFinite(pt.cp2x)) out.cp2x = pt.cp2x;
      if (typeof pt.cp2y === 'number' && Number.isFinite(pt.cp2y)) out.cp2y = pt.cp2y;
      return out;
    });
}

function sanitizeGuides(raw: unknown): DesignGuide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 100)
    .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
    .map((g, idx) => ({
      id: isSafeIdentifier(g.id) ? g.id : `guide_${idx}`,
      orientation: g.orientation === 'horizontal' ? ('horizontal' as const) : ('vertical' as const),
      position: finiteNumber(g.position, 0),
    }));
}

function sanitizeStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  return {
    color: sanitizeColor(s.color, '#94a3b8'),
    width: Math.max(0, Math.min(64, finiteNumber(s.width, 1))),
    opacity: Math.max(0, Math.min(1, finiteNumber(s.opacity, 1))),
    visible: s.visible !== false,
    ...(Array.isArray(s.dash)
      ? { dash: s.dash.slice(0, 8).map((n) => Math.max(0, finiteNumber(n, 4))) }
      : {}),
  };
}

export function sanitizeNodePatch(raw: unknown): Partial<DesignNode> {
  if (!raw || typeof raw !== 'object') return {};
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  const patch: Partial<DesignNode> = {};

  if (typeof src.name === 'string') patch.name = src.name.slice(0, 120);
  if (typeof src.x === 'number' && Number.isFinite(src.x)) patch.x = src.x;
  if (typeof src.y === 'number' && Number.isFinite(src.y)) patch.y = src.y;
  if (typeof src.width === 'number' && Number.isFinite(src.width)) {
    patch.width = Math.max(-50000, Math.min(50000, src.width));
  }
  if (typeof src.height === 'number' && Number.isFinite(src.height)) {
    patch.height = Math.max(-50000, Math.min(50000, src.height));
  }
  if (typeof src.rotation === 'number' && Number.isFinite(src.rotation)) patch.rotation = src.rotation;
  if (typeof src.opacity === 'number' && Number.isFinite(src.opacity)) {
    patch.opacity = Math.max(0, Math.min(1, src.opacity));
  }
  if (typeof src.visible === 'boolean') patch.visible = src.visible;
  if (typeof src.locked === 'boolean') patch.locked = src.locked;
  if (typeof src.cornerRadius === 'number' && Number.isFinite(src.cornerRadius)) {
    patch.cornerRadius = Math.max(0, Math.min(2000, src.cornerRadius));
  }
  if (typeof src.clipsContent === 'boolean') patch.clipsContent = src.clipsContent;
  if (typeof src.flipX === 'boolean') patch.flipX = src.flipX;
  if (typeof src.flipY === 'boolean') patch.flipY = src.flipY;
  if (typeof src.sides === 'number' && Number.isFinite(src.sides)) {
    patch.sides = Math.max(3, Math.min(12, Math.round(src.sides)));
  }
  if (typeof src.innerRadiusRatio === 'number' && Number.isFinite(src.innerRadiusRatio)) {
    patch.innerRadiusRatio = Math.max(0.15, Math.min(0.85, src.innerRadiusRatio));
  }
  const safeImg = sanitizeImageDataUrl(src.imageUrl);
  if (safeImg) patch.imageUrl = safeImg;
  if (src.layoutMode === 'none' || src.layoutMode === 'horizontal' || src.layoutMode === 'vertical') {
    patch.layoutMode = src.layoutMode;
  }
  if (typeof src.itemSpacing === 'number' && Number.isFinite(src.itemSpacing)) {
    patch.itemSpacing = Math.max(0, Math.min(1000, src.itemSpacing));
  }
  if (typeof src.paddingTop === 'number' && Number.isFinite(src.paddingTop)) {
    patch.paddingTop = Math.max(0, Math.min(500, src.paddingTop));
  }
  if (typeof src.paddingRight === 'number' && Number.isFinite(src.paddingRight)) {
    patch.paddingRight = Math.max(0, Math.min(500, src.paddingRight));
  }
  if (typeof src.paddingBottom === 'number' && Number.isFinite(src.paddingBottom)) {
    patch.paddingBottom = Math.max(0, Math.min(500, src.paddingBottom));
  }
  if (typeof src.paddingLeft === 'number' && Number.isFinite(src.paddingLeft)) {
    patch.paddingLeft = Math.max(0, Math.min(500, src.paddingLeft));
  }
  if (
    src.primaryAxisAlign === 'start' ||
    src.primaryAxisAlign === 'center' ||
    src.primaryAxisAlign === 'end' ||
    src.primaryAxisAlign === 'space-between'
  ) {
    patch.primaryAxisAlign = src.primaryAxisAlign;
  }
  if (src.counterAxisAlign === 'start' || src.counterAxisAlign === 'center' || src.counterAxisAlign === 'end') {
    patch.counterAxisAlign = src.counterAxisAlign;
  }
  if (src.sizingHorizontal === 'fixed' || src.sizingHorizontal === 'hug' || src.sizingHorizontal === 'fill') {
    patch.sizingHorizontal = src.sizingHorizontal;
  }
  if (src.sizingVertical === 'fixed' || src.sizingVertical === 'hug' || src.sizingVertical === 'fill') {
    patch.sizingVertical = src.sizingVertical;
  }
  if (typeof src.characters === 'string') patch.characters = src.characters.slice(0, 10000);
  if (typeof src.fontFamily === 'string' && src.fontFamily.trim()) {
    patch.fontFamily = src.fontFamily.replace(/[<>;{}]/g, '').slice(0, 120);
  }
  if (typeof src.fontSize === 'number' && Number.isFinite(src.fontSize)) {
    patch.fontSize = Math.max(4, Math.min(400, src.fontSize));
  }
  if (typeof src.fontWeight === 'number' && Number.isFinite(src.fontWeight)) {
    patch.fontWeight = Math.max(100, Math.min(900, src.fontWeight));
  }
  if (typeof src.lineHeight === 'number' && Number.isFinite(src.lineHeight)) {
    patch.lineHeight = Math.max(0.8, Math.min(4, src.lineHeight));
  }
  if (typeof src.letterSpacing === 'number' && Number.isFinite(src.letterSpacing)) {
    patch.letterSpacing = Math.max(-10, Math.min(40, src.letterSpacing));
  }
  if (src.textAlign === 'left' || src.textAlign === 'center' || src.textAlign === 'right') {
    patch.textAlign = src.textAlign;
  }
  if (src.textDecoration === 'none' || src.textDecoration === 'underline' || src.textDecoration === 'line-through') {
    patch.textDecoration = src.textDecoration;
  }
  if (typeof src.closed === 'boolean') patch.closed = src.closed;
  if (Array.isArray(src.points)) {
    patch.points = sanitizePathPoints(src.points);
  }
  if (Array.isArray(src.contours)) {
    patch.contours = src.contours
      .slice(0, 64)
      .map((ring) => sanitizePathPoints(ring))
      .filter((ring) => ring.length >= 2);
  }
  if (src.fillRule === 'nonzero' || src.fillRule === 'evenodd') {
    patch.fillRule = src.fillRule;
  }
  if (isSafeIdentifier(src.sourceNodeId)) {
    patch.sourceNodeId = src.sourceNodeId;
  }
  if (Array.isArray(src.overriddenFields)) {
    patch.overriddenFields = src.overriddenFields
      .filter((f): f is string => isSafeIdentifier(f))
      .slice(0, 40);
  }
  if (Array.isArray(src.fills)) {
    patch.fills = src.fills.slice(0, 8).map(sanitizePaint).filter((p): p is Paint => Boolean(p));
  }
  if (Array.isArray(src.strokes)) {
    patch.strokes = src.strokes.slice(0, 8).map(sanitizeStroke).filter((s): s is Stroke => Boolean(s));
  }
  if (Array.isArray(src.effects)) {
    patch.effects = src.effects
      .slice(0, 4)
      .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
      .map((e) => ({
        type: 'drop-shadow' as const,
        color: sanitizeColor(e.color, 'rgba(15, 23, 42, 0.25)'),
        offsetX: finiteNumber(e.offsetX, 0),
        offsetY: finiteNumber(e.offsetY, 12),
        blur: Math.max(0, Math.min(200, finiteNumber(e.blur, 24))),
        visible: e.visible !== false,
      }));
  }
  if (Array.isArray(src.interactions)) {
    patch.interactions = src.interactions
      .slice(0, 12)
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i, idx) => ({
        id: isSafeIdentifier(i.id) ? i.id : `int_${idx}`,
        trigger: i.trigger === 'on-hover' ? ('on-hover' as const) : ('on-click' as const),
        action:
          i.action === 'back'
            ? ('back' as const)
            : i.action === 'overlay'
              ? ('overlay' as const)
              : ('navigate' as const),
        targetFrameId: isSafeIdentifier(i.targetFrameId) ? i.targetFrameId : null,
        transition:
          i.transition === 'dissolve' || i.transition === 'slide-left'
            ? i.transition
            : ('instant' as const),
      }));
  }
  return patch;
}

function validateNode(raw: unknown): DesignNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(r.id) || typeof r.type !== 'string' || !VALID_NODE_TYPES.has(r.type as NodeType)) {
    return null;
  }
  const patch = sanitizeNodePatch(r);
  return {
    id: r.id,
    type: r.type as NodeType,
    name: patch.name ?? 'Layer',
    parentId: isSafeIdentifier(r.parentId) ? r.parentId : null,
    x: patch.x ?? 0,
    y: patch.y ?? 0,
    width: patch.width ?? 100,
    height: patch.height ?? 100,
    rotation: patch.rotation ?? 0,
    opacity: patch.opacity ?? 1,
    visible: patch.visible ?? true,
    locked: patch.locked ?? false,
    fills: patch.fills ?? [],
    strokes: patch.strokes ?? [],
    effects: patch.effects ?? [],
    ...(patch.cornerRadius !== undefined ? { cornerRadius: patch.cornerRadius } : {}),
    ...(patch.clipsContent !== undefined ? { clipsContent: patch.clipsContent } : {}),
    ...(patch.flipX ? { flipX: true } : {}),
    ...(patch.flipY ? { flipY: true } : {}),
    ...(patch.sides !== undefined ? { sides: patch.sides } : {}),
    ...(patch.innerRadiusRatio !== undefined ? { innerRadiusRatio: patch.innerRadiusRatio } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
    ...(Array.isArray(r.children)
      ? { children: r.children.filter((c): c is string => isSafeIdentifier(c)) }
      : {}),
    ...(patch.layoutMode ? { layoutMode: patch.layoutMode } : {}),
    ...(patch.itemSpacing !== undefined ? { itemSpacing: patch.itemSpacing } : {}),
    ...(patch.paddingTop !== undefined ? { paddingTop: patch.paddingTop } : {}),
    ...(patch.paddingRight !== undefined ? { paddingRight: patch.paddingRight } : {}),
    ...(patch.paddingBottom !== undefined ? { paddingBottom: patch.paddingBottom } : {}),
    ...(patch.paddingLeft !== undefined ? { paddingLeft: patch.paddingLeft } : {}),
    ...(patch.primaryAxisAlign ? { primaryAxisAlign: patch.primaryAxisAlign } : {}),
    ...(patch.counterAxisAlign ? { counterAxisAlign: patch.counterAxisAlign } : {}),
    ...(patch.sizingHorizontal ? { sizingHorizontal: patch.sizingHorizontal } : {}),
    ...(patch.sizingVertical ? { sizingVertical: patch.sizingVertical } : {}),
    ...(patch.characters !== undefined ? { characters: patch.characters } : {}),
    ...(patch.fontFamily !== undefined ? { fontFamily: patch.fontFamily } : {}),
    ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
    ...(patch.fontWeight !== undefined ? { fontWeight: patch.fontWeight } : {}),
    ...(patch.lineHeight !== undefined ? { lineHeight: patch.lineHeight } : {}),
    ...(patch.letterSpacing !== undefined ? { letterSpacing: patch.letterSpacing } : {}),
    ...(patch.textAlign ? { textAlign: patch.textAlign } : {}),
    ...(patch.textDecoration ? { textDecoration: patch.textDecoration } : {}),
    ...(patch.points ? { points: patch.points } : {}),
    ...(patch.contours ? { contours: patch.contours } : {}),
    ...(patch.fillRule ? { fillRule: patch.fillRule } : {}),
    ...(patch.closed !== undefined ? { closed: patch.closed } : {}),
    ...(isSafeIdentifier(r.componentId) ? { componentId: r.componentId } : {}),
    ...(patch.sourceNodeId ? { sourceNodeId: patch.sourceNodeId } : {}),
    ...(patch.overriddenFields ? { overriddenFields: patch.overriddenFields } : {}),
    ...(patch.interactions ? { interactions: patch.interactions } : {}),
  };
}

export function validateDesignDocument(
  raw: unknown,
): { ok: true; document: DesignDocument } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Document must be a JSON object' };
  }
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!Array.isArray(src.pages) || src.pages.length === 0 || src.pages.length > MAX_DOCUMENT_PAGES) {
    return { ok: false, error: 'Document must contain between 1 and 100 pages' };
  }
  if (!src.nodes || typeof src.nodes !== 'object' || Array.isArray(src.nodes)) {
    return { ok: false, error: 'Document nodes must be an object map' };
  }
  const rawNodes = Object.entries(src.nodes as Record<string, unknown>);
  if (rawNodes.length > MAX_DOCUMENT_NODES) {
    return { ok: false, error: `Document exceeds max node limit (${MAX_DOCUMENT_NODES})` };
  }

  const nodes: Record<string, DesignNode> = {};
  for (const [key, val] of rawNodes) {
    if (!isSafeIdentifier(key)) continue;
    const node = validateNode(val);
    if (!node || node.id !== key) {
      return { ok: false, error: `Invalid node entry: ${key}` };
    }
    nodes[key] = node;
  }

  const pages: DesignPage[] = [];
  for (const p of src.pages) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'Invalid page entry' };
    const pr = p as Record<string, unknown>;
    if (!isSafeIdentifier(pr.id)) return { ok: false, error: 'Invalid page id' };
    const sanitizedGuides = sanitizeGuides(pr.guides);
    pages.push({
      id: pr.id,
      name: typeof pr.name === 'string' ? pr.name.slice(0, 80) : 'Page',
      rootIds: Array.isArray(pr.rootIds)
        ? pr.rootIds.filter((id): id is string => isSafeIdentifier(id) && Boolean(nodes[id]))
        : [],
      backgroundColor: sanitizeColor(pr.backgroundColor, '#18181f'),
      ...(sanitizedGuides.length > 0 ? { guides: sanitizedGuides } : {}),
    });
  }

  const comments: DesignComment[] = Array.isArray(src.comments)
    ? src.comments
        .slice(0, 500)
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .filter((c) => isSafeIdentifier(c.id) && isSafeIdentifier(c.pageId))
        .map((c) => ({
          id: c.id as string,
          pageId: c.pageId as string,
          x: finiteNumber(c.x, 0),
          y: finiteNumber(c.y, 0),
          author: typeof c.author === 'string' ? c.author.slice(0, 40) : 'Designer',
          color: sanitizeColor(c.color, '#f59e0b'),
          text: typeof c.text === 'string' ? c.text.slice(0, 1000) : '',
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
          resolved: Boolean(c.resolved),
        }))
    : [];

  const docId = isSafeIdentifier(src.id) ? src.id : 'proj_imported';
  const activePageId =
    isSafeIdentifier(src.activePageId) && pages.some((p) => p.id === src.activePageId)
      ? src.activePageId
      : pages[0].id;

  const components: DesignDocument['components'] = {};
  if (src.components && typeof src.components === 'object' && !Array.isArray(src.components)) {
    for (const [key, val] of Object.entries(src.components as Record<string, unknown>).slice(0, 500)) {
      if (!isSafeIdentifier(key) || !val || typeof val !== 'object') continue;
      const comp = val as Record<string, unknown>;
      if (
        !isSafeIdentifier(comp.id) ||
        comp.id !== key ||
        !isSafeIdentifier(comp.masterNodeId) ||
        !isSafeIdentifier(comp.pageId)
      ) {
        continue;
      }
      components[key] = {
        id: comp.id,
        name: typeof comp.name === 'string' && comp.name.trim() ? comp.name.slice(0, 80) : 'Component',
        masterNodeId: comp.masterNodeId,
        pageId: comp.pageId,
      };
    }
  }

  return {
    ok: true,
    document: {
      id: docId,
      name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 120) : 'Untitled Design',
      version: Math.max(1, Math.floor(finiteNumber(src.version, 1))),
      updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
      activePageId,
      pages,
      nodes,
      components,
      comments,
    },
  };
}

export function validateDesignOperation(
  raw: unknown,
): { ok: true; op: DesignOperation } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Operation must be an object' };
  }
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  switch (src.type) {
    case 'add_node': {
      if (!isSafeIdentifier(src.pageId)) return { ok: false, error: 'Invalid pageId' };
      const node = validateNode(src.node);
      if (!node) return { ok: false, error: 'Invalid node' };
      return { ok: true, op: { type: 'add_node', pageId: src.pageId, node } };
    }
    case 'add_subtree': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.rootId) || !Array.isArray(src.nodes)) {
        return { ok: false, error: 'Invalid add_subtree payload' };
      }
      const nodes = src.nodes.slice(0, 200).map(validateNode);
      if (nodes.some((n) => !n)) return { ok: false, error: 'Invalid node in subtree' };
      return {
        ok: true,
        op: {
          type: 'add_subtree',
          pageId: src.pageId,
          rootId: src.rootId,
          parentId: isSafeIdentifier(src.parentId) ? src.parentId : null,
          nodes: nodes as DesignNode[],
        },
      };
    }
    case 'update_node': {
      if (!isSafeIdentifier(src.nodeId)) return { ok: false, error: 'Invalid nodeId' };
      return {
        ok: true,
        op: { type: 'update_node', nodeId: src.nodeId, patch: sanitizeNodePatch(src.patch) },
      };
    }
    case 'batch_update_nodes': {
      if (!Array.isArray(src.updates)) return { ok: false, error: 'Invalid updates array' };
      const updates = src.updates
        .slice(0, 500)
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
        .filter((u) => isSafeIdentifier(u.nodeId))
        .map((u) => ({ nodeId: u.nodeId as string, patch: sanitizeNodePatch(u.patch) }));
      return { ok: true, op: { type: 'batch_update_nodes', updates } };
    }
    case 'delete_nodes': {
      if (!isSafeIdentifier(src.pageId) || !Array.isArray(src.nodeIds)) {
        return { ok: false, error: 'Invalid delete_nodes payload' };
      }
      return {
        ok: true,
        op: {
          type: 'delete_nodes',
          pageId: src.pageId,
          nodeIds: src.nodeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 500),
        },
      };
    }
    case 'reparent_node': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.nodeId)) {
        return { ok: false, error: 'Invalid reparent_node payload' };
      }
      return {
        ok: true,
        op: {
          type: 'reparent_node',
          pageId: src.pageId,
          nodeId: src.nodeId,
          newParentId: isSafeIdentifier(src.newParentId) ? src.newParentId : null,
          ...(typeof src.newX === 'number' && Number.isFinite(src.newX) ? { newX: src.newX } : {}),
          ...(typeof src.newY === 'number' && Number.isFinite(src.newY) ? { newY: src.newY } : {}),
        },
      };
    }
    case 'add_page': {
      if (!src.page || typeof src.page !== 'object') return { ok: false, error: 'Invalid page' };
      const p = src.page as Record<string, unknown>;
      if (!isSafeIdentifier(p.id)) return { ok: false, error: 'Invalid page id' };
      return {
        ok: true,
        op: {
          type: 'add_page',
          page: {
            id: p.id,
            name: typeof p.name === 'string' ? p.name.slice(0, 80) : 'Page',
            rootIds: [],
            backgroundColor: sanitizeColor(p.backgroundColor, '#18181f'),
          },
        },
      };
    }
    case 'rename_page': {
      if (!isSafeIdentifier(src.pageId) || typeof src.name !== 'string') {
        return { ok: false, error: 'Invalid rename_page' };
      }
      return { ok: true, op: { type: 'rename_page', pageId: src.pageId, name: src.name.slice(0, 80) } };
    }
    case 'delete_page': {
      if (!isSafeIdentifier(src.pageId)) {
        return { ok: false, error: 'Invalid delete_page' };
      }
      return { ok: true, op: { type: 'delete_page', pageId: src.pageId } };
    }
    case 'set_page_guides': {
      if (!isSafeIdentifier(src.pageId)) {
        return { ok: false, error: 'Invalid set_page_guides pageId' };
      }
      return {
        ok: true,
        op: {
          type: 'set_page_guides',
          pageId: src.pageId,
          guides: sanitizeGuides(src.guides),
        },
      };
    }
    case 'replace_nodes_with': {
      if (!isSafeIdentifier(src.pageId) || !Array.isArray(src.removeIds)) {
        return { ok: false, error: 'Invalid replace_nodes_with payload' };
      }
      const node = validateNode(src.node);
      if (!node) return { ok: false, error: 'Invalid replacement node' };
      return {
        ok: true,
        op: {
          type: 'replace_nodes_with',
          pageId: src.pageId,
          removeIds: src.removeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 500),
          node,
        },
      };
    }
    case 'create_component': {
      if (
        !isSafeIdentifier(src.pageId) ||
        !isSafeIdentifier(src.nodeId) ||
        !src.component ||
        typeof src.component !== 'object'
      ) {
        return { ok: false, error: 'Invalid create_component' };
      }
      const c = src.component as Record<string, unknown>;
      if (!isSafeIdentifier(c.id) || !isSafeIdentifier(c.masterNodeId)) {
        return { ok: false, error: 'Invalid component identifiers' };
      }
      return {
        ok: true,
        op: {
          type: 'create_component',
          pageId: src.pageId,
          nodeId: src.nodeId,
          component: {
            id: c.id,
            name: typeof c.name === 'string' ? c.name.slice(0, 80) : 'Component',
            masterNodeId: c.masterNodeId,
            pageId: src.pageId,
          },
        },
      };
    }
    case 'detach_instance': {
      if (!isSafeIdentifier(src.nodeId)) return { ok: false, error: 'Invalid nodeId' };
      return { ok: true, op: { type: 'detach_instance', nodeId: src.nodeId } };
    }
    case 'group_nodes': {
      if (
        !isSafeIdentifier(src.pageId) ||
        !isSafeIdentifier(src.groupId) ||
        !Array.isArray(src.nodeIds)
      ) {
        return { ok: false, error: 'Invalid group_nodes payload' };
      }
      return {
        ok: true,
        op: {
          type: 'group_nodes',
          pageId: src.pageId,
          groupId: src.groupId,
          name: typeof src.name === 'string' && src.name.trim() ? src.name.slice(0, 80) : 'Group',
          nodeIds: src.nodeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 200),
        },
      };
    }
    case 'ungroup_node': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.groupId)) {
        return { ok: false, error: 'Invalid ungroup_node payload' };
      }
      return { ok: true, op: { type: 'ungroup_node', pageId: src.pageId, groupId: src.groupId } };
    }
    case 'reorder_layer': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.nodeId)) {
        return { ok: false, error: 'Invalid reorder_layer payload' };
      }
      return {
        ok: true,
        op: {
          type: 'reorder_layer',
          pageId: src.pageId,
          nodeId: src.nodeId,
          direction: src.direction === 'down' ? 'down' : 'up',
        },
      };
    }
    case 'add_comment': {
      if (!src.comment || typeof src.comment !== 'object') return { ok: false, error: 'Invalid comment' };
      const c = src.comment as Record<string, unknown>;
      if (!isSafeIdentifier(c.id) || !isSafeIdentifier(c.pageId) || typeof c.text !== 'string') {
        return { ok: false, error: 'Invalid comment fields' };
      }
      return {
        ok: true,
        op: {
          type: 'add_comment',
          comment: {
            id: c.id,
            pageId: c.pageId,
            x: finiteNumber(c.x, 0),
            y: finiteNumber(c.y, 0),
            author: typeof c.author === 'string' ? c.author.slice(0, 40) : 'Designer',
            color: sanitizeColor(c.color, '#f59e0b'),
            text: c.text.slice(0, 1000),
            createdAt: new Date().toISOString(),
            resolved: false,
          },
        },
      };
    }
    case 'toggle_comment_resolved':
    case 'delete_comment': {
      if (!isSafeIdentifier(src.commentId)) return { ok: false, error: 'Invalid commentId' };
      return { ok: true, op: { type: src.type, commentId: src.commentId } };
    }
    case 'rename_document': {
      if (typeof src.name !== 'string') return { ok: false, error: 'Invalid document name' };
      return { ok: true, op: { type: 'rename_document', name: src.name.slice(0, 120) } };
    }
    default:
      return { ok: false, error: 'Unsupported operation type' };
  }
}
