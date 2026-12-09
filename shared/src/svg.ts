import type { DesignNode, NodeType, Paint, PathPoint } from './types.js';

export function getPolygonVertices(
  x: number,
  y: number,
  width: number,
  height: number,
  sides = 3,
): Array<{ x: number; y: number }> {
  const n = Math.max(3, Math.min(12, Math.round(sides)));
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / n;
    pts.push({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
  }
  return pts;
}

export function getStarVertices(
  x: number,
  y: number,
  width: number,
  height: number,
  points = 5,
  innerRatio = 0.45,
): Array<{ x: number; y: number }> {
  const spikes = Math.max(3, Math.min(12, Math.round(points)));
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 1 : innerRatio;
    const angle = -Math.PI / 2 + (i * Math.PI) / spikes;
    pts.push({ x: cx + Math.cos(angle) * rx * r, y: cy + Math.sin(angle) * ry * r });
  }
  return pts;
}

export function contourToSvgD(
  pts: PathPoint[],
  x: number,
  y: number,
  closed?: boolean,
): string {
  if (pts.length === 0) return '';
  const segs: string[] = [`M ${x + pts[0].x} ${y + pts[0].y}`];
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    if (
      prev.cp2x !== undefined ||
      prev.cp2y !== undefined ||
      curr.cp1x !== undefined ||
      curr.cp1y !== undefined
    ) {
      segs.push(
        `C ${x + (prev.cp2x ?? prev.x)} ${y + (prev.cp2y ?? prev.y)} ${x + (curr.cp1x ?? curr.x)} ${y + (curr.cp1y ?? curr.y)} ${x + curr.x} ${y + curr.y}`,
      );
    } else {
      segs.push(`L ${x + curr.x} ${y + curr.y}`);
    }
  }
  if (closed) {
    const last = pts[pts.length - 1];
    const first = pts[0];
    if (
      last.cp2x !== undefined ||
      last.cp2y !== undefined ||
      first.cp1x !== undefined ||
      first.cp1y !== undefined
    ) {
      segs.push(
        `C ${x + (last.cp2x ?? last.x)} ${y + (last.cp2y ?? last.y)} ${x + (first.cp1x ?? first.x)} ${y + (first.cp1y ?? first.y)} ${x + first.x} ${y + first.y}`,
      );
    }
    segs.push('Z');
  }
  return segs.join(' ');
}

export function isInlineVectorNodeType(type: NodeType): boolean {
  return type === 'path' || type === 'polygon' || type === 'star' || type === 'line' || type === 'arrow';
}

function escapeXmlAttr(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function paintToSvgFill(paint: Paint | undefined, gradId: string): { fillAttr: string; defs: string } {
  if (!paint || !paint.visible) return { fillAttr: 'none', defs: '' };
  if (paint.type === 'solid') {
    const op = paint.opacity < 0.999 ? paint.opacity : undefined;
    return {
      fillAttr: escapeXmlAttr(paint.color),
      defs: op !== undefined ? `op:${op}` : '',
    };
  }
  const defs = `<defs><linearGradient id="${escapeXmlAttr(gradId)}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="${escapeXmlAttr(paint.startColor)}" /><stop offset="100%" stopColor="${escapeXmlAttr(paint.endColor)}" /></linearGradient></defs>`;
  return { fillAttr: `url(#${escapeXmlAttr(gradId)})`, defs };
}

/**
 * Generates an inline `<svg>` element string (HTML or JSX-compatible) for vector primitives.
 */
export function buildInlineSvgMarkup(
  node: DesignNode,
  opts: {
    jsx?: boolean;
    classAttr?: string;
    className?: string;
    omitClass?: boolean;
  } = {},
): string {
  const jsx = Boolean(opts.jsx);
  const w = Math.max(1, Math.round(node.width));
  const h = Math.max(1, Math.round(node.height));
  const gradId = `svg-grad-${node.id.replace(/[^a-zA-Z0-9_-]/g, '') || 'fill'}`;
  const activeFill = node.fills.find((f) => f.visible);
  const activeStroke = node.strokes.find((s) => s.visible);

  const strokeWidth = Number.isFinite(Number(activeStroke?.width))
    ? Math.max(0, Number(activeStroke?.width))
    : 2;
  const strokeColor = activeStroke?.color ?? '#94a3b8';

  const attrStrokeWidth = jsx ? 'strokeWidth' : 'stroke-width';
  const attrStrokeDash = jsx ? 'strokeDasharray' : 'stroke-dasharray';
  const attrStrokeLinecap = jsx ? 'strokeLinecap' : 'stroke-linecap';
  const attrFillOpacity = jsx ? 'fillOpacity' : 'fill-opacity';
  const attrFillRule = jsx ? 'fillRule' : 'fill-rule';

  let fillAttr = 'none';
  let fillOpacityAttr = '';
  let defsHtml = '';
  if (activeFill) {
    if (activeFill.type === 'solid') {
      fillAttr = escapeXmlAttr(activeFill.color);
      if (activeFill.opacity < 0.999) {
        fillOpacityAttr = ` ${attrFillOpacity}="${activeFill.opacity}"`;
      }
    } else {
      const resolved = paintToSvgFill(activeFill, gradId);
      fillAttr = resolved.fillAttr;
      defsHtml = jsx
        ? resolved.defs
        : resolved.defs.replaceAll('stopColor', 'stop-color');
    }
  }

  const dashAttr = activeStroke?.dash?.length
    ? ` ${attrStrokeDash}="${activeStroke.dash.join(' ')}"`
    : '';
  const strokeAttr = activeStroke
    ? ` stroke="${escapeXmlAttr(strokeColor)}" ${attrStrokeWidth}="${strokeWidth}" ${attrStrokeLinecap}="round"${dashAttr}`
    : '';
  const fallbackLineStroke = activeStroke
    ? strokeAttr.trim()
    : `stroke="#94a3b8" ${attrStrokeWidth}="2" ${attrStrokeLinecap}="round"`;

  let shapeMarkup = '';
  if (node.type === 'line' || node.type === 'arrow') {
    const x2 = node.width;
    const y2 = node.height;
    const lineEl = `<line x1="0" y1="0" x2="${x2}" y2="${y2}" ${fallbackLineStroke} />`;
    if (node.type === 'arrow') {
      const angle = Math.atan2(y2, x2);
      const headLen = 14;
      const p1x = (x2 - headLen * Math.cos(angle - Math.PI / 6)).toFixed(2);
      const p1y = (y2 - headLen * Math.sin(angle - Math.PI / 6)).toFixed(2);
      const p2x = (x2 - headLen * Math.cos(angle + Math.PI / 6)).toFixed(2);
      const p2y = (y2 - headLen * Math.sin(angle + Math.PI / 6)).toFixed(2);
      shapeMarkup = `${lineEl}<polyline points="${p1x},${p1y} ${x2},${y2} ${p2x},${p2y}" fill="none" ${fallbackLineStroke} />`;
    } else {
      shapeMarkup = lineEl;
    }
  } else if (node.type === 'polygon') {
    const pts = getPolygonVertices(0, 0, node.width, node.height, node.sides ?? 3)
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    shapeMarkup = `<polygon points="${pts}" fill="${fillAttr}"${fillOpacityAttr}${strokeAttr} />`;
  } else if (node.type === 'star') {
    const pts = getStarVertices(0, 0, node.width, node.height, node.sides ?? 5, node.innerRadiusRatio ?? 0.45)
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    shapeMarkup = `<polygon points="${pts}" fill="${fillAttr}"${fillOpacityAttr}${strokeAttr} />`;
  } else if (node.type === 'path') {
    const rule = node.fillRule ? ` ${attrFillRule}="${node.fillRule}"` : '';
    let d = '';
    if (node.contours && node.contours.length > 0) {
      d = node.contours.map((c) => contourToSvgD(c, 0, 0, true)).join(' ');
    } else if (node.points && node.points.length > 0) {
      d = contourToSvgD(node.points, 0, 0, node.closed);
    } else {
      d = `M 0 0 L ${w} ${h}`;
    }
    shapeMarkup = `<path d="${escapeXmlAttr(d)}" fill="${fillAttr}"${fillOpacityAttr}${rule}${strokeAttr} />`;
  }

  const clsAttrName = opts.classAttr ?? (jsx ? 'className' : 'class');
  const clsPart = !opts.omitClass && opts.className ? ` ${clsAttrName}="${escapeXmlAttr(opts.className)}"` : '';
  const xmlns = jsx ? '' : ' xmlns="http://www.w3.org/2000/svg"';
  const sizeAttrs = opts.omitClass ? ' width="100%" height="100%"' : ` width="${w}" height="${h}"`;
  return `<svg${xmlns}${clsPart} viewBox="0 0 ${w} ${h}"${sizeAttrs} role="img" aria-label="${escapeXmlAttr(node.name)}">${defsHtml}${shapeMarkup}</svg>`;
}
