import type {
  DesignDocument,
  DesignNode,
  ImportQualityReport,
  ImportWarning,
  Paint,
  PathPoint,
  Stroke,
} from '../types.js';
import { createId } from '../ops.js';

export interface ParsedSvgPath {
  points: PathPoint[];
  closed: boolean;
  bounds: { x: number; y: number; width: number; height: number };
}

/**
 * Parses an SVG `d` attribute string (`M/m`, `L/l`, `H/h`, `V/v`, `C/c`, `Q/q`, `Z/z`)
 * into normalized craftPadDesign `PathPoint[]` coordinates relative to the path's own
 * bounding box `(0, 0, width, height)`, along with its bounding box in parent space.
 */
export function parseSvgPathData(d: string): ParsedSvgPath {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const rawPoints: PathPoint[] = [];
  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let closed = false;

  const nextNum = () => {
    const val = Number(tokens[idx] ?? '0');
    idx += 1;
    return Number.isFinite(val) ? val : 0;
  };
  const isNumNext = () => idx < tokens.length && !/^[a-zA-Z]$/.test(tokens[idx]!);

  while (idx < tokens.length) {
    const tok = tokens[idx]!;
    if (/^[a-zA-Z]$/.test(tok)) {
      cmd = tok;
      idx += 1;
      if (cmd === 'Z' || cmd === 'z') {
        closed = true;
        cx = sx;
        cy = sy;
      }
      continue;
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        const rel = cmd === 'm';
        const nx = (rel ? cx : 0) + nextNum();
        const ny = (rel ? cy : 0) + nextNum();
        cx = nx;
        cy = ny;
        sx = nx;
        sy = ny;
        rawPoints.push({ x: cx, y: cy });
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        const rel = cmd === 'l';
        cx = (rel ? cx : 0) + nextNum();
        cy = (rel ? cy : 0) + nextNum();
        rawPoints.push({ x: cx, y: cy });
        break;
      }
      case 'H':
      case 'h': {
        const rel = cmd === 'h';
        cx = (rel ? cx : 0) + nextNum();
        rawPoints.push({ x: cx, y: cy });
        break;
      }
      case 'V':
      case 'v': {
        const rel = cmd === 'v';
        cy = (rel ? cy : 0) + nextNum();
        rawPoints.push({ x: cx, y: cy });
        break;
      }
      case 'C':
      case 'c': {
        const rel = cmd === 'c';
        const bx = rel ? cx : 0;
        const by = rel ? cy : 0;
        const cp1x = bx + nextNum();
        const cp1y = by + nextNum();
        const cp2x = bx + nextNum();
        const cp2y = by + nextNum();
        const ex = bx + nextNum();
        const ey = by + nextNum();
        if (rawPoints.length > 0) {
          const prev = rawPoints[rawPoints.length - 1]!;
          prev.cp2x = cp1x;
          prev.cp2y = cp1y;
        }
        rawPoints.push({ x: ex, y: ey, cp1x: cp2x, cp1y: cp2y });
        cx = ex;
        cy = ey;
        break;
      }
      case 'Q':
      case 'q': {
        const rel = cmd === 'q';
        const bx = rel ? cx : 0;
        const by = rel ? cy : 0;
        const qx = bx + nextNum();
        const qy = by + nextNum();
        const ex = bx + nextNum();
        const ey = by + nextNum();
        const cp1x = cx + (2 / 3) * (qx - cx);
        const cp1y = cy + (2 / 3) * (qy - cy);
        const cp2x = ex + (2 / 3) * (qx - ex);
        const cp2y = ey + (2 / 3) * (qy - ey);
        if (rawPoints.length > 0) {
          const prev = rawPoints[rawPoints.length - 1]!;
          prev.cp2x = cp1x;
          prev.cp2y = cp1y;
        }
        rawPoints.push({ x: ex, y: ey, cp1x: cp2x, cp1y: cp2y });
        cx = ex;
        cy = ey;
        break;
      }
      default: {
        // Skip unsupported curve commands gracefully while keeping stream synced
        if (isNumNext()) idx += 1;
        else idx += 1;
        break;
      }
    }
  }

  if (rawPoints.length === 0) {
    return { points: [], closed: false, bounds: { x: 0, y: 0, width: 100, height: 100 } };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of rawPoints) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
    if (pt.cp1x !== undefined && pt.cp1y !== undefined) {
      minX = Math.min(minX, pt.cp1x);
      minY = Math.min(minY, pt.cp1y);
      maxX = Math.max(maxX, pt.cp1x);
      maxY = Math.max(maxY, pt.cp1y);
    }
    if (pt.cp2x !== undefined && pt.cp2y !== undefined) {
      minX = Math.min(minX, pt.cp2x);
      minY = Math.min(minY, pt.cp2y);
      maxX = Math.max(maxX, pt.cp2x);
      maxY = Math.max(maxY, pt.cp2y);
    }
  }

  const width = Math.max(4, Math.round((maxX - minX) * 100) / 100);
  const height = Math.max(4, Math.round((maxY - minY) * 100) / 100);

  const normalized: PathPoint[] = rawPoints.map((pt) => ({
    x: pt.x - minX,
    y: pt.y - minY,
    ...(pt.cp1x !== undefined && pt.cp1y !== undefined
      ? { cp1x: pt.cp1x - minX, cp1y: pt.cp1y - minY }
      : {}),
    ...(pt.cp2x !== undefined && pt.cp2y !== undefined
      ? { cp2x: pt.cp2x - minX, cp2y: pt.cp2y - minY }
      : {}),
  }));

  return {
    points: normalized,
    closed,
    bounds: { x: minX, y: minY, width, height },
  };
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrText)) !== null) {
    attrs[m[1]!] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

function normalizeCssColor(raw: string | undefined, fallback = '#6366f1'): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === 'none' || trimmed === 'transparent') return null;
  if (/^#([0-9a-fA-F]{3,8})$/.test(trimmed) || /^rgba?\(/.test(trimmed)) return trimmed;
  const named: Record<string, string> = {
    white: '#ffffff',
    black: '#000000',
    red: '#ef4444',
    green: '#22c55e',
    blue: '#3b82f6',
    yellow: '#eab308',
    orange: '#f97316',
    purple: '#a855f7',
    gray: '#6b7280',
    grey: '#6b7280',
  };
  return named[trimmed.toLowerCase()] ?? fallback;
}

function parseTransformTranslate(transform: string | undefined): { dx: number; dy: number } {
  if (!transform) return { dx: 0, dy: 0 };
  const m = /translate\(\s*([-+]?\d*\.?\d+)(?:[\s,]+([-+]?\d*\.?\d+))?\s*\)/.exec(transform);
  if (!m) return { dx: 0, dy: 0 };
  return {
    dx: Number(m[1] ?? '0') || 0,
    dy: Number(m[2] ?? '0') || 0,
  };
}

/**
 * Converts raw SVG markup into an editable craftPadDesign document with native
 * vectors (`path`), rectangles, ellipses, lines, groups, and text layers.
 */
export function parseSvgToDocument(
  svgContent: string,
  options: { projectName?: string; sourceName?: string } = {},
): { document: DesignDocument; report: ImportQualityReport } {
  const pageId = createId('page');
  const rootFrameId = createId('node');
  const warnings: ImportWarning[] = [];
  const nodes: Record<string, DesignNode> = {};

  const svgOpenMatch = /<svg\b([^>]*)>/i.exec(svgContent);
  const svgAttrs = svgOpenMatch ? parseAttributes(svgOpenMatch[1]!) : {};
  const vb = (svgAttrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  const width =
    Number.isFinite(vb[2]) && vb[2]! > 0
      ? vb[2]!
      : Math.max(16, Number.parseFloat(svgAttrs.width ?? '800') || 800);
  const height =
    Number.isFinite(vb[3]) && vb[3]! > 0
      ? vb[3]!
      : Math.max(16, Number.parseFloat(svgAttrs.height ?? '600') || 600);

  const projectName =
    options.projectName?.trim() ||
    options.sourceName?.replace(/\.svg$/i, '').trim() ||
    'Imported SVG';

  const rootChildren: string[] = [];
  let textCount = 0;
  let preservedCount = 0;
  let unsupportedCount = 0;

  if (/<filter\b/i.test(svgContent)) {
    unsupportedCount += 1;
    warnings.push({
      code: 'SVG_FILTER_UNSUPPORTED',
      severity: 'warning',
      message: 'SVG <filter> definitions are not automatically converted; inspect shadows after import.',
    });
  }
  if (/<linearGradient\b|<radialGradient\b/i.test(svgContent)) {
    unsupportedCount += 1;
    warnings.push({
      code: 'SVG_GRADIENT_FALLBACK',
      severity: 'info',
      message: 'SVG gradient paint references default to solid fallback fills unless specified inline.',
    });
  }
  if (/<foreignObject\b/i.test(svgContent)) {
    unsupportedCount += 1;
    warnings.push({
      code: 'SVG_FOREIGN_OBJECT_SKIPPED',
      severity: 'warning',
      message: 'SVG <foreignObject> HTML blocks cannot be converted to native vector layers.',
    });
  }

  // Strip comments & match drawable tags + group stack
  const cleaned = svgContent.replace(/<!--[\s\S]*?-->/g, '');
  const tagRe =
    /<text\b([^>]*)>([\s\S]*?)<\/text>|<(\/?)(g|rect|circle|ellipse|line|polygon|polyline|path)\b([^>]*?)(\/?)>/gi;

  const groupStack: Array<{ id: string; dx: number; dy: number; children: string[] }> = [];
  const pushChild = (nodeId: string) => {
    const top = groupStack[groupStack.length - 1];
    if (top) top.children.push(nodeId);
    else rootChildren.push(nodeId);
  };

  let match: RegExpExecArray | null;
  let shapeCounter = 0;
  while ((match = tagRe.exec(cleaned)) !== null) {
    const isTextMatch = match[1] !== undefined;
    const isClosing = !isTextMatch && match[3] === '/';
    const tag = isTextMatch ? 'text' : match[4]!.toLowerCase();
    const attrs = parseAttributes((isTextMatch ? match[1] : match[5]) ?? '');
    const selfClosing = !isTextMatch && match[6] === '/';
    const textInner = isTextMatch ? (match[2] ?? '') : '';

    if (tag === 'g') {
      if (isClosing) {
        groupStack.pop();
      } else {
        const { dx, dy } = parseTransformTranslate(attrs.transform);
        const gid = createId('node');
        const parentTop = groupStack[groupStack.length - 1];
        const children: string[] = [];
        nodes[gid] = {
          id: gid,
          type: 'group',
          name: attrs.id || `Group ${++shapeCounter}`,
          parentId: parentTop?.id ?? rootFrameId,
          x: dx,
          y: dy,
          width: 100,
          height: 100,
          rotation: 0,
          opacity: Number.parseFloat(attrs.opacity ?? '1') || 1,
          visible: attrs.display !== 'none' && attrs.visibility !== 'hidden',
          locked: false,
          fills: [],
          strokes: [],
          effects: [],
          children,
        };
        pushChild(gid);
        preservedCount += 2;
        if (!selfClosing) {
          groupStack.push({ id: gid, dx: 0, dy: 0, children });
        }
      }
      continue;
    }

    if (isClosing) continue;

    const id = createId('node');
    const parentId = groupStack[groupStack.length - 1]?.id ?? rootFrameId;
    const { dx, dy } = parseTransformTranslate(attrs.transform);
    const fillColor =
      attrs.fill === 'none'
        ? null
        : attrs.fill
          ? normalizeCssColor(attrs.fill, '#6366f1')
          : tag === 'line'
            ? null
            : '#0f172a';
    const fills: Paint[] = fillColor
      ? [{ type: 'solid', color: fillColor, opacity: Number.parseFloat(attrs['fill-opacity'] ?? '1') || 1, visible: true }]
      : [];
    const strokeColor = attrs.stroke && attrs.stroke !== 'none' ? normalizeCssColor(attrs.stroke, '#64748b') : null;
    const strokes: Stroke[] = strokeColor
      ? [
          {
            color: strokeColor,
            width: Math.max(1, Number.parseFloat(attrs['stroke-width'] ?? '1.5') || 1.5),
            opacity: Number.parseFloat(attrs['stroke-opacity'] ?? '1') || 1,
            visible: true,
          },
        ]
      : [];
    const opacity = Number.parseFloat(attrs.opacity ?? '1') || 1;
    shapeCounter += 1;

    if (tag === 'rect') {
      const w = Math.max(1, Number.parseFloat(attrs.width ?? '100') || 100);
      const h = Math.max(1, Number.parseFloat(attrs.height ?? '100') || 100);
      nodes[id] = {
        id,
        type: 'rect',
        name: attrs.id || `Rectangle ${shapeCounter}`,
        parentId,
        x: (Number.parseFloat(attrs.x ?? '0') || 0) + dx,
        y: (Number.parseFloat(attrs.y ?? '0') || 0) + dy,
        width: w,
        height: h,
        rotation: 0,
        opacity,
        visible: attrs.display !== 'none',
        locked: false,
        fills,
        strokes,
        effects: [],
        cornerRadius: Number.parseFloat(attrs.rx ?? attrs.ry ?? '0') || 0,
      };
      pushChild(id);
      preservedCount += 4;
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = Number.parseFloat(attrs.cx ?? '50') || 50;
      const cy = Number.parseFloat(attrs.cy ?? '50') || 50;
      const rx = Number.parseFloat(attrs.rx ?? attrs.r ?? '40') || 40;
      const ry = Number.parseFloat(attrs.ry ?? attrs.r ?? '40') || 40;
      nodes[id] = {
        id,
        type: 'ellipse',
        name: attrs.id || `Ellipse ${shapeCounter}`,
        parentId,
        x: cx - rx + dx,
        y: cy - ry + dy,
        width: Math.max(2, rx * 2),
        height: Math.max(2, ry * 2),
        rotation: 0,
        opacity,
        visible: attrs.display !== 'none',
        locked: false,
        fills,
        strokes,
        effects: [],
      };
      pushChild(id);
      preservedCount += 3;
    } else if (tag === 'line') {
      const x1 = Number.parseFloat(attrs.x1 ?? '0') || 0;
      const y1 = Number.parseFloat(attrs.y1 ?? '0') || 0;
      const x2 = Number.parseFloat(attrs.x2 ?? '100') || 100;
      const y2 = Number.parseFloat(attrs.y2 ?? '0') || 0;
      const minX = Math.min(x1, x2);
      const minY = Math.min(y1, y2);
      nodes[id] = {
        id,
        type: 'line',
        name: attrs.id || `Line ${shapeCounter}`,
        parentId,
        x: minX + dx,
        y: minY + dy,
        width: Math.max(2, Math.abs(x2 - x1)),
        height: Math.max(2, Math.abs(y2 - y1)),
        rotation: 0,
        opacity,
        visible: attrs.display !== 'none',
        locked: false,
        fills: [],
        strokes: strokes.length > 0 ? strokes : [{ color: '#94a3b8', width: 2, opacity: 1, visible: true }],
        effects: [],
      };
      pushChild(id);
      preservedCount += 3;
    } else if (tag === 'polygon' || tag === 'polyline') {
      const nums = (attrs.points ?? '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts: PathPoint[] = [];
      for (let i = 0; i + 1 < nums.length; i += 2) {
        pts.push({ x: nums[i]!, y: nums[i + 1]! });
      }
      if (pts.length >= 2) {
        const minX = Math.min(...pts.map((p) => p.x));
        const minY = Math.min(...pts.map((p) => p.y));
        const maxX = Math.max(...pts.map((p) => p.x));
        const maxY = Math.max(...pts.map((p) => p.y));
        nodes[id] = {
          id,
          type: 'path',
          name: attrs.id || `Polygon ${shapeCounter}`,
          parentId,
          x: minX + dx,
          y: minY + dy,
          width: Math.max(4, maxX - minX),
          height: Math.max(4, maxY - minY),
          rotation: 0,
          opacity,
          visible: true,
          locked: false,
          fills,
          strokes,
          effects: [],
          points: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),
          closed: tag === 'polygon',
        };
        pushChild(id);
        preservedCount += 3;
      }
    } else if (tag === 'path' && attrs.d) {
      const parsed = parseSvgPathData(attrs.d);
      if (parsed.points.length > 0) {
        nodes[id] = {
          id,
          type: 'path',
          name: attrs.id || `Vector ${shapeCounter}`,
          parentId,
          x: parsed.bounds.x + dx,
          y: parsed.bounds.y + dy,
          width: parsed.bounds.width,
          height: parsed.bounds.height,
          rotation: 0,
          opacity,
          visible: attrs.display !== 'none',
          locked: false,
          fills,
          strokes,
          effects: [],
          points: parsed.points,
          closed: parsed.closed,
        };
        pushChild(id);
        preservedCount += 4;
      }
    } else if (tag === 'text') {
      const textContent = textInner.replace(/<[^>]+>/g, '').trim() || 'SVG Text';
      const fontSize = Math.max(8, Number.parseFloat(attrs['font-size'] ?? '16') || 16);
      const x = (Number.parseFloat(attrs.x ?? '0') || 0) + dx;
      const y = (Number.parseFloat(attrs.y ?? String(fontSize)) || fontSize) - fontSize * 0.8 + dy;
      nodes[id] = {
        id,
        type: 'text',
        name: attrs.id || `Text ${shapeCounter}`,
        parentId,
        x,
        y,
        width: Math.max(40, textContent.length * fontSize * 0.65),
        height: Math.max(20, fontSize * 1.4),
        rotation: 0,
        opacity,
        visible: attrs.display !== 'none',
        locked: false,
        fills: fills.length > 0 ? fills : [{ type: 'solid', color: '#f8fafc', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        characters: textContent,
        fontSize,
        fontFamily: attrs['font-family'] || 'Inter, system-ui, sans-serif',
        fontWeight: Number.parseInt(attrs['font-weight'] ?? '500', 10) || 500,
      };
      pushChild(id);
      textCount += 1;
      preservedCount += 5;
    }
  }

  // Recompute group bounds from children
  for (const node of Object.values(nodes)) {
    if (node.type === 'group' && node.children && node.children.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const cid of node.children) {
        const c = nodes[cid];
        if (!c) continue;
        minX = Math.min(minX, c.x);
        minY = Math.min(minY, c.y);
        maxX = Math.max(maxX, c.x + c.width);
        maxY = Math.max(maxY, c.y + c.height);
      }
      if (Number.isFinite(minX)) {
        node.x = minX;
        node.y = minY;
        node.width = Math.max(16, maxX - minX);
        node.height = Math.max(16, maxY - minY);
        for (const cid of node.children) {
          const c = nodes[cid];
          if (c) {
            c.x -= minX;
            c.y -= minY;
          }
        }
      }
    }
  }

  nodes[rootFrameId] = {
    id: rootFrameId,
    type: 'frame',
    name: projectName,
    parentId: null,
    x: 120,
    y: 80,
    width: Math.max(32, Math.round(width)),
    height: Math.max(32, Math.round(height)),
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
    strokes: [],
    effects: [],
    clipsContent: true,
    children: rootChildren,
  };

  if (rootChildren.length === 0) {
    warnings.push({
      code: 'SVG_EMPTY',
      severity: 'warning',
      message: 'No supported geometric or text primitives (<rect>, <circle>, <ellipse>, <line>, <polygon>, <path>, <text>) were found in this SVG.',
    });
  }

  const report: ImportQualityReport = {
    source: 'svg',
    sourceName: options.sourceName ?? `${projectName}.svg`,
    importedAt: new Date().toISOString(),
    pages: 1,
    frames: 1,
    layers: Object.keys(nodes).length,
    components: 0,
    textElements: textCount,
    images: 0,
    preservedProperties: preservedCount,
    unsupportedProperties: unsupportedCount,
    warnings,
    failedAssets: [],
  };

  return {
    document: {
      id: createId('proj'),
      name: projectName,
      version: 1,
      updatedAt: report.importedAt,
      activePageId: pageId,
      pages: [
        {
          id: pageId,
          name: 'SVG Import',
          rootIds: [rootFrameId],
          backgroundColor: '#16161d',
        },
      ],
      nodes,
      components: {},
      comments: [],
      importReport: report,
    },
    report,
  };
}
