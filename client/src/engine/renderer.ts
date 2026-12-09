import type {
  CollaboratorPresence,
  DesignDocument,
  DesignNode,
  Paint,
  PathPoint,
} from '@craftpad/shared';
import {
  getAbsoluteBounds,
  getHandlePositions,
  getRotationHandlePosition,
  type SnapGuide,
  type WorldBox,
} from './geometry.js';

export interface RenderOptions {
  doc: DesignDocument;
  pageId: string;
  selectedIds: string[];
  hoveredId: string | null;
  pan: { x: number; y: number };
  zoom: number;
  width: number;
  height: number;
  dpr: number;
  theme?: 'dark' | 'light';
  showGrid?: boolean;
  showRulers?: boolean;
  onImageLoad?: () => void;
  mode: 'design' | 'prototype' | 'inspect';
  snapGuides: SnapGuide[];
  marqueeBox: WorldBox | null;
  draftPathPoints: PathPoint[];
  editingPathNodeId?: string | null;
  focusNodeId?: string | null;
  peers: CollaboratorPresence[];
}

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const cached = IMAGE_CACHE.get(src);
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null;
  }
  const img = new Image();
  img.onload = () => onLoad?.();
  img.src = src;
  IMAGE_CACHE.set(src, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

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

function createFillStyle(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  x: number,
  y: number,
  w: number,
  h: number,
): string | CanvasGradient {
  if (paint.type === 'solid') {
    return paint.color;
  }
  const rad = ((paint.angle - 90) * Math.PI) / 180;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const len = Math.max(w, h) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len,
  );
  grad.addColorStop(0, paint.startColor);
  grad.addColorStop(1, paint.endColor);
  return grad;
}

function tracePathPoints(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pts: PathPoint[],
  closed?: boolean,
): void {
  if (pts.length === 0) return;
  ctx.moveTo(x + pts[0].x, y + pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    if (
      prev.cp2x !== undefined ||
      prev.cp2y !== undefined ||
      curr.cp1x !== undefined ||
      curr.cp1y !== undefined
    ) {
      ctx.bezierCurveTo(
        x + (prev.cp2x ?? prev.x),
        y + (prev.cp2y ?? prev.y),
        x + (curr.cp1x ?? curr.x),
        y + (curr.cp1y ?? curr.y),
        x + curr.x,
        y + curr.y,
      );
    } else {
      ctx.lineTo(x + curr.x, y + curr.y);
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
      ctx.bezierCurveTo(
        x + (last.cp2x ?? last.x),
        y + (last.cp2y ?? last.y),
        x + (first.cp1x ?? first.x),
        y + (first.cp1y ?? first.y),
        x + first.x,
        y + first.y,
      );
    }
    ctx.closePath();
  }
}

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  node: DesignNode,
  x: number,
  y: number,
): void {
  const r = Math.min(node.cornerRadius ?? 0, Math.min(node.width, node.height) / 2);
  ctx.beginPath();
  if (node.type === 'ellipse') {
    ctx.ellipse(
      x + node.width / 2,
      y + node.height / 2,
      Math.max(1, node.width / 2),
      Math.max(1, node.height / 2),
      0,
      0,
      Math.PI * 2,
    );
  } else if (node.type === 'line' || node.type === 'arrow') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + node.width, y + node.height);
    if (node.type === 'arrow') {
      const angle = Math.atan2(node.height, node.width);
      const headLen = 14;
      const ex = x + node.width;
      const ey = y + node.height;
      ctx.moveTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
    }
  } else if (node.type === 'polygon') {
    const pts = getPolygonVertices(x, y, node.width, node.height, node.sides ?? 3);
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  } else if (node.type === 'star') {
    const pts = getStarVertices(x, y, node.width, node.height, node.sides ?? 5, node.innerRadiusRatio ?? 0.45);
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  } else if (node.type === 'path' && node.contours && node.contours.length > 0) {
    for (const contour of node.contours) {
      tracePathPoints(ctx, x, y, contour, true);
    }
  } else if (node.type === 'path' && node.points && node.points.length > 0) {
    tracePathPoints(ctx, x, y, node.points, node.closed);
  } else if (r > 0) {
    ctx.roundRect(x, y, node.width, node.height, r);
  } else {
    ctx.rect(x, y, node.width, node.height);
  }
}

function renderNode(
  ctx: CanvasRenderingContext2D,
  doc: DesignDocument,
  nodeId: string,
  offsetX: number,
  offsetY: number,
  zoom: number,
  isRoot: boolean,
  onImageLoad?: () => void,
): void {
  const node = doc.nodes[nodeId];
  if (!node || !node.visible) return;

  const absX = offsetX + node.x;
  const absY = offsetY + node.y;

  ctx.save();
  ctx.globalAlpha *= node.opacity;

  if (node.rotation !== 0 || node.flipX || node.flipY) {
    const cx = absX + node.width / 2;
    const cy = absY + node.height / 2;
    ctx.translate(cx, cy);
    if (node.rotation !== 0) {
      ctx.rotate((node.rotation * Math.PI) / 180);
    }
    if (node.flipX || node.flipY) {
      ctx.scale(node.flipX ? -1 : 1, node.flipY ? -1 : 1);
    }
    ctx.translate(-cx, -cy);
  }

  // Frame / Section / Component header label above root containers
  if (isRoot && (node.type === 'frame' || node.type === 'component' || node.type === 'section')) {
    ctx.save();
    ctx.font = `${12 / zoom}px Inter, system-ui, sans-serif`;
    if (node.type === 'section') {
      const label = node.name;
      const metrics = ctx.measureText(label);
      const padX = 8 / zoom;
      const pillH = 20 / zoom;
      ctx.fillStyle = 'rgba(51, 65, 85, 0.92)';
      ctx.fillRect(absX, absY - pillH - 4 / zoom, metrics.width + padX * 2, pillH);
      ctx.fillStyle = '#e2e8f0';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, absX + padX, absY - pillH / 2 - 4 / zoom);
    } else {
      ctx.fillStyle = node.type === 'component' ? '#c084fc' : '#94a3b8';
      const prefix = node.type === 'component' ? '❖ ' : '';
      ctx.fillText(`${prefix}${node.name}`, absX, absY - 8 / zoom);
    }
    ctx.restore();
  }

  // Drop shadow effects
  const activeShadow = node.effects.find((e) => e.visible);
  if (activeShadow) {
    ctx.save();
    ctx.shadowColor = activeShadow.color;
    ctx.shadowOffsetX = activeShadow.offsetX * zoom;
    ctx.shadowOffsetY = activeShadow.offsetY * zoom;
    ctx.shadowBlur = activeShadow.blur * zoom;
    if (node.type !== 'text' && node.type !== 'line' && node.type !== 'arrow') {
      traceShapePath(ctx, node, absX, absY);
      const firstFill = node.fills.find((f) => f.visible);
      ctx.fillStyle = firstFill
        ? createFillStyle(ctx, firstFill, absX, absY, node.width, node.height)
        : 'rgba(0,0,0,0.01)';
      ctx.fill();
    }
    ctx.restore();
  }

  if (node.type === 'text') {
    const fill = node.fills.find((f) => f.visible);
    ctx.fillStyle = fill
      ? createFillStyle(ctx, fill, absX, absY, node.width, node.height)
      : '#0f172a';
    const fontSize = node.fontSize ?? 16;
    const fontWeight = node.fontWeight ?? 400;
    const fontFamily = node.fontFamily ?? 'Inter, system-ui, sans-serif';
    const lineHeight = (node.lineHeight ?? 1.3) * fontSize;
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
    if (typeof (ctx as unknown as { letterSpacing?: string }).letterSpacing === 'string') {
      (ctx as unknown as { letterSpacing: string }).letterSpacing = `${node.letterSpacing ?? 0}px`;
    }
    ctx.textBaseline = 'top';

    const align = node.textAlign ?? 'left';
    ctx.textAlign = align;
    const textX =
      align === 'center' ? absX + node.width / 2 : align === 'right' ? absX + node.width : absX;

    const paragraphs = (node.characters ?? '').split('\n');
    let lineY = absY;
    const drawTextLine = (txt: string, yPos: number) => {
      ctx.fillText(txt, textX, yPos);
      if (node.textDecoration === 'underline' || node.textDecoration === 'line-through') {
        const tw = ctx.measureText(txt).width;
        const startX =
          align === 'center' ? textX - tw / 2 : align === 'right' ? textX - tw : textX;
        const lineOffset = node.textDecoration === 'underline' ? fontSize * 0.96 : fontSize * 0.52;
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = Math.max(1, fontSize / 14);
        ctx.beginPath();
        ctx.moveTo(startX, yPos + lineOffset);
        ctx.lineTo(startX + tw, yPos + lineOffset);
        ctx.stroke();
        ctx.restore();
      }
    };
    for (const para of paragraphs) {
      const words = para.split(' ');
      let current = '';
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > node.width && current) {
          drawTextLine(current, lineY);
          current = word;
          lineY += lineHeight;
        } else {
          current = test;
        }
      }
      drawTextLine(current, lineY);
      lineY += lineHeight;
    }
  } else {
    if (node.type === 'image' && node.imageUrl) {
      const img = getCachedImage(node.imageUrl, onImageLoad);
      if (img) {
        ctx.save();
        traceShapePath(ctx, node, absX, absY);
        ctx.clip();
        if (node.crop && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const sx = node.crop.x * img.naturalWidth;
          const sy = node.crop.y * img.naturalHeight;
          const sw = Math.max(1, node.crop.width * img.naturalWidth);
          const sh = Math.max(1, node.crop.height * img.naturalHeight);
          ctx.drawImage(img, sx, sy, sw, sh, absX, absY, node.width, node.height);
        } else {
          ctx.drawImage(img, absX, absY, node.width, node.height);
        }
        ctx.restore();
      }
    }
    // Fills
    for (const fill of node.fills) {
      if (!fill.visible) continue;
      ctx.save();
      ctx.globalAlpha *= fill.opacity;
      traceShapePath(ctx, node, absX, absY);
      ctx.fillStyle = createFillStyle(ctx, fill, absX, absY, node.width, node.height);
      if (node.type !== 'line' && node.type !== 'arrow') {
        ctx.fill(node.fillRule ?? 'nonzero');
      }
      ctx.restore();
    }

    // Instance text fallback when created from component
    if (node.type === 'instance' && node.characters) {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.font = `${node.fontWeight ?? 600} ${node.fontSize ?? 15}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.characters, absX + node.width / 2, absY + node.height / 2);
      ctx.restore();
    }

    // Strokes
    for (const stroke of node.strokes) {
      if (!stroke.visible) continue;
      ctx.save();
      ctx.globalAlpha *= stroke.opacity;
      traceShapePath(ctx, node, absX, absY);
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.dash) ctx.setLineDash(stroke.dash);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Children with optional clipping
  if (node.children && node.children.length > 0) {
    ctx.save();
    if (node.clipsContent) {
      traceShapePath(ctx, node, absX, absY);
      ctx.clip();
    }
    for (const childId of node.children) {
      renderNode(ctx, doc, childId, absX, absY, zoom, false, onImageLoad);
    }
    ctx.restore();
  }

  // Layout grid overlays (columns / rows / uniform grid) on frames/components
  if (node.layoutGrids && node.layoutGrids.length > 0) {
    ctx.save();
    traceShapePath(ctx, node, absX, absY);
    ctx.clip();
    for (const grid of node.layoutGrids) {
      if (!grid.visible) continue;
      ctx.fillStyle = grid.color || 'rgba(99, 102, 241, 0.14)';
      if (grid.pattern === 'columns') {
        const count = Math.max(1, Math.min(24, grid.count));
        const usableW = Math.max(1, node.width - grid.margin * 2 - grid.gutter * (count - 1));
        const colW = usableW / count;
        for (let i = 0; i < count; i++) {
          ctx.fillRect(absX + grid.margin + i * (colW + grid.gutter), absY, colW, node.height);
        }
      } else if (grid.pattern === 'rows') {
        const count = Math.max(1, Math.min(24, grid.count));
        const usableH = Math.max(1, node.height - grid.margin * 2 - grid.gutter * (count - 1));
        const rowH = usableH / count;
        for (let i = 0; i < count; i++) {
          ctx.fillRect(absX, absY + grid.margin + i * (rowH + grid.gutter), node.width, rowH);
        }
      } else {
        const step = Math.max(4, grid.gutter || 16);
        ctx.strokeStyle = grid.color || 'rgba(99, 102, 241, 0.2)';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        for (let gx = absX + step; gx < absX + node.width; gx += step) {
          ctx.moveTo(gx, absY);
          ctx.lineTo(gx, absY + node.height);
        }
        for (let gy = absY + step; gy < absY + node.height; gy += step) {
          ctx.moveTo(absX, gy);
          ctx.lineTo(absX + node.width, gy);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

export function renderDesignCanvas(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  const { doc, pageId, selectedIds, hoveredId, pan, zoom, width, height, dpr, theme } = opts;
  const showGrid = opts.showGrid !== false;
  const page = doc.pages.find((p) => p.id === pageId);
  const bg =
    theme === 'light' && (!page?.backgroundColor || page.backgroundColor === '#18181f' || page.backgroundColor === '#1e1e24')
      ? '#eef2f6'
      : (page?.backgroundColor ?? '#18181f');

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle infinite canvas dot grid so empty pages and workspace bounds remain visible
  if (showGrid && zoom >= 0.3 && zoom < 2.5) {
    const dotStep = Math.max(12, 24 * zoom);
    const startX = ((pan.x % dotStep) + dotStep) % dotStep;
    const startY = ((pan.y % dotStep) + dotStep) % dotStep;
    ctx.fillStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.09)';
    for (let x = startX; x < width; x += dotStep) {
      for (let y = startY; y < height; y += dotStep) {
        ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
      }
    }
  } else if (showGrid && zoom >= 2.5) {
    const step = 16 * zoom;
    ctx.strokeStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const startX = ((pan.x % step) + step) % step;
    const startY = ((pan.y % step) + step) % step;
    ctx.beginPath();
    for (let x = startX; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = startY; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(pan.x, pan.y);
  ctx.scale(zoom, zoom);

  if (opts.focusNodeId && doc.nodes[opts.focusNodeId]) {
    const fNode = doc.nodes[opts.focusNodeId];
    const pAbs = fNode.parentId ? getAbsoluteBounds(doc.nodes, fNode.parentId) : null;
    renderNode(
      ctx,
      doc,
      opts.focusNodeId,
      pAbs ? pAbs.x : 0,
      pAbs ? pAbs.y : 0,
      zoom,
      true,
      opts.onImageLoad,
    );
  } else if (page) {
    for (const rootId of page.rootIds) {
      renderNode(ctx, doc, rootId, 0, 0, zoom, true, opts.onImageLoad);
    }
  }

  // Hover highlight
  if (hoveredId && !selectedIds.includes(hoveredId)) {
    const hb = getAbsoluteBounds(doc.nodes, hoveredId);
    if (hb) {
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.75)';
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeRect(hb.x, hb.y, hb.width, hb.height);
    }
  }

  // Selection outlines & handles
  for (const id of selectedIds) {
    const node = doc.nodes[id];
    const sb = getAbsoluteBounds(doc.nodes, id);
    if (!sb || !node) continue;
    const isComponent = node.type === 'component' || node.type === 'instance';
    const accent = isComponent ? '#a855f7' : '#6366f1';

    ctx.strokeStyle = opts.mode === 'inspect' ? '#ec4899' : accent;
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(sb.x, sb.y, sb.width, sb.height);

    if (selectedIds.length === 1 && opts.mode !== 'inspect') {
      const handles = getHandlePositions(sb);
      const size = 8 / zoom;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5 / zoom;
      for (const pt of Object.values(handles)) {
        ctx.fillRect(pt.x - size / 2, pt.y - size / 2, size, size);
        ctx.strokeRect(pt.x - size / 2, pt.y - size / 2, size, size);
      }
      if (!node.locked) {
        const rot = getRotationHandlePosition(sb, zoom);
        ctx.beginPath();
        ctx.moveTo(sb.x + sb.width / 2, sb.y);
        ctx.lineTo(rot.x, rot.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rot.x, rot.y, 4.5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Enclosing multi-selection bounding box when 2+ layers selected
  if (selectedIds.length > 1) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of selectedIds) {
      const sb = getAbsoluteBounds(doc.nodes, id, true);
      if (!sb) continue;
      minX = Math.min(minX, sb.x);
      minY = Math.min(minY, sb.y);
      maxX = Math.max(maxX, sb.x + sb.width);
      maxY = Math.max(maxY, sb.y + sb.height);
    }
    if (Number.isFinite(minX)) {
      ctx.save();
      ctx.strokeStyle = '#6366f1';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([6 / zoom, 3 / zoom]);
      ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);
      ctx.restore();
    }
  }

  // Dev Mode measurement calipers between selected node and hovered sibling/parent
  if (opts.mode === 'inspect' && selectedIds.length === 1) {
    const a = getAbsoluteBounds(doc.nodes, selectedIds[0]);
    const refId =
      hoveredId && hoveredId !== selectedIds[0]
        ? hoveredId
        : doc.nodes[selectedIds[0]]?.parentId ?? null;
    const b = refId ? getAbsoluteBounds(doc.nodes, refId) : null;
    if (a && b) {
      ctx.save();
      ctx.strokeStyle = '#f43f5e';
      ctx.fillStyle = '#f43f5e';
      ctx.lineWidth = 1.2 / zoom;
      ctx.font = `600 ${10 / zoom}px Inter, system-ui, sans-serif`;
      const drawMeasure = (x1: number, y1: number, x2: number, y2: number, val: number) => {
        if (val <= 0) return;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const label = `${Math.round(val)}`;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const pad = 4 / zoom;
        const w = ctx.measureText(label).width + pad * 2;
        const h = 14 / zoom;
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(mx - w / 2, my - h / 2, w, h);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my);
      };

      const cy = a.y + a.height / 2;
      const cx = a.x + a.width / 2;
      if (b.x > a.x + a.width) {
        drawMeasure(a.x + a.width, cy, b.x, cy, b.x - (a.x + a.width));
      } else if (a.x > b.x + b.width) {
        drawMeasure(b.x + b.width, cy, a.x, cy, a.x - (b.x + b.width));
      } else if (a.x >= b.x && a.x + a.width <= b.x + b.width) {
        drawMeasure(b.x, cy, a.x, cy, a.x - b.x);
        drawMeasure(a.x + a.width, cy, b.x + b.width, cy, b.x + b.width - (a.x + a.width));
      }
      if (b.y > a.y + a.height) {
        drawMeasure(cx, a.y + a.height, cx, b.y, b.y - (a.y + a.height));
      } else if (a.y > b.y + b.height) {
        drawMeasure(cx, b.y + b.height, cx, a.y, a.y - (b.y + b.height));
      } else if (a.y >= b.y && a.y + a.height <= b.y + b.height) {
        drawMeasure(cx, b.y, cx, a.y, a.y - b.y);
        drawMeasure(cx, a.y + a.height, cx, b.y + b.height, b.y + b.height - (a.y + a.height));
      }
      ctx.restore();
    }
  }

  // Prototype flow wires
  if (opts.mode === 'prototype') {
    for (const node of Object.values(doc.nodes)) {
      if (!node.interactions || node.interactions.length === 0) continue;
      const from = getAbsoluteBounds(doc.nodes, node.id);
      if (!from) continue;
      for (const inter of node.interactions) {
        if (!inter.targetFrameId) continue;
        const to = getAbsoluteBounds(doc.nodes, inter.targetFrameId);
        if (!to) continue;
        const x1 = from.x + from.width;
        const y1 = from.y + from.height / 2;
        const x2 = to.x;
        const y2 = to.y + to.height / 2;
        const cpOffset = Math.max(60, Math.abs(x2 - x1) * 0.45);

        ctx.save();
        ctx.strokeStyle = '#0ea5e9';
        ctx.lineWidth = 2.5 / zoom;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo(x1 + cpOffset, y1, x2 - cpOffset, y2, x2, y2);
        ctx.stroke();

        // Arrowhead
        const arrow = 9 / zoom;
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - arrow, y2 - arrow * 0.6);
        ctx.lineTo(x2 - arrow, y2 + arrow * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // User Rulers & Persistent Canvas Guides
  if (page?.guides) {
    for (const guide of page.guides) {
      ctx.save();
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([5 / zoom, 3 / zoom]);
      ctx.beginPath();
      if (guide.orientation === 'vertical') {
        ctx.moveTo(guide.position, (-pan.y) / zoom - 100);
        ctx.lineTo(guide.position, (height - pan.y) / zoom + 100);
      } else {
        ctx.moveTo((-pan.x) / zoom - 100, guide.position);
        ctx.lineTo((width - pan.x) / zoom + 100, guide.position);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Vector node editing handles (anchors & Bézier cp1/cp2 control handles)
  if (opts.editingPathNodeId) {
    const pNode = doc.nodes[opts.editingPathNodeId];
    const pb = pNode ? getAbsoluteBounds(doc.nodes, pNode.id) : null;
    if (pNode && pb && pNode.points) {
      ctx.save();
      const ox = pb.x;
      const oy = pb.y;
      const r = 4.5 / zoom;
      for (const pt of pNode.points) {
        if (pt.cp1x !== undefined && pt.cp1y !== undefined) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1 / zoom;
          ctx.beginPath();
          ctx.moveTo(ox + pt.x, oy + pt.y);
          ctx.lineTo(ox + pt.cp1x, oy + pt.cp1y);
          ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(ox + pt.cp1x, oy + pt.cp1y, r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        if (pt.cp2x !== undefined && pt.cp2y !== undefined) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1 / zoom;
          ctx.beginPath();
          ctx.moveTo(ox + pt.x, oy + pt.y);
          ctx.lineTo(ox + pt.cp2x, oy + pt.cp2y);
          ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(ox + pt.cp2x, oy + pt.cp2y, r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 1.5 / zoom;
        ctx.fillRect(ox + pt.x - r, oy + pt.y - r, r * 2, r * 2);
        ctx.strokeRect(ox + pt.x - r, oy + pt.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }
  }

  // Smart snap guides
  for (const guide of opts.snapGuides) {
    ctx.save();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1 / zoom;
    ctx.setLineDash([4 / zoom, 4 / zoom]);
    ctx.beginPath();
    if (guide.orientation === 'vertical') {
      ctx.moveTo(guide.position, guide.start);
      ctx.lineTo(guide.position, guide.end);
    } else {
      ctx.moveTo(guide.start, guide.position);
      ctx.lineTo(guide.end, guide.position);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Marquee selection
  if (opts.marqueeBox) {
    ctx.save();
    ctx.fillStyle = 'rgba(99, 102, 241, 0.14)';
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 1 / zoom;
    ctx.fillRect(
      opts.marqueeBox.x,
      opts.marqueeBox.y,
      opts.marqueeBox.width,
      opts.marqueeBox.height,
    );
    ctx.strokeRect(
      opts.marqueeBox.x,
      opts.marqueeBox.y,
      opts.marqueeBox.width,
      opts.marqueeBox.height,
    );
    ctx.restore();
  }

  // Draft Pen Path (supports Bézier control handles)
  if (opts.draftPathPoints.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.moveTo(opts.draftPathPoints[0].x, opts.draftPathPoints[0].y);
    for (let i = 1; i < opts.draftPathPoints.length; i++) {
      const prev = opts.draftPathPoints[i - 1];
      const curr = opts.draftPathPoints[i];
      if (
        prev.cp2x !== undefined ||
        prev.cp2y !== undefined ||
        curr.cp1x !== undefined ||
        curr.cp1y !== undefined
      ) {
        ctx.bezierCurveTo(
          prev.cp2x ?? prev.x,
          prev.cp2y ?? prev.y,
          curr.cp1x ?? curr.x,
          curr.cp1y ?? curr.y,
          curr.x,
          curr.y,
        );
      } else {
        ctx.lineTo(curr.x, curr.y);
      }
    }
    ctx.stroke();
    for (const pt of opts.draftPathPoints) {
      if (pt.cp1x !== undefined && pt.cp1y !== undefined) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.cp1x, pt.cp1y);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pt.cp1x, pt.cp1y, 3 / zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      if (pt.cp2x !== undefined && pt.cp2y !== undefined) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1 / zoom;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.cp2x, pt.cp2y);
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pt.cp2x, pt.cp2y, 3 / zoom, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4 / zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Comment pins
  for (const comment of doc.comments) {
    if (comment.pageId !== pageId || comment.resolved) continue;
    ctx.save();
    const r = 13 / zoom;
    ctx.fillStyle = comment.color || '#f59e0b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(comment.x, comment.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${11 / zoom}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(comment.author[0]?.toUpperCase() ?? 'C', comment.x, comment.y);
    ctx.restore();
  }

  // Live collaborator cursors
  for (const peer of opts.peers) {
    if (peer.pageId !== pageId || !peer.cursor) continue;
    const { x, y } = peer.cursor;
    ctx.save();
    const s = 1 / zoom;
    ctx.translate(x, y);
    ctx.scale(s, s);

    ctx.fillStyle = peer.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(4.5, 12.5);
    ctx.lineTo(11, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 11px Inter, system-ui, sans-serif';
    const labelW = ctx.measureText(peer.name).width + 12;
    ctx.fillStyle = peer.color;
    ctx.beginPath();
    ctx.roundRect(10, 14, labelW, 20, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(peer.name, 16, 24);
    ctx.restore();
  }

  ctx.restore();

  if (opts.showRulers) {
    const rulerSize = 20;
    ctx.save();
    ctx.fillStyle = theme === 'light' ? 'rgba(241, 245, 249, 0.92)' : 'rgba(24, 24, 32, 0.92)';
    ctx.fillRect(0, 0, width, rulerSize);
    ctx.fillRect(0, rulerSize, rulerSize, height - rulerSize);
    ctx.strokeStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, rulerSize);
    ctx.lineTo(width, rulerSize);
    ctx.moveTo(rulerSize, 0);
    ctx.lineTo(rulerSize, height);
    ctx.stroke();

    const worldStep = zoom >= 1 ? 50 : zoom >= 0.4 ? 100 : 200;
    const pxStep = worldStep * zoom;
    ctx.fillStyle = theme === 'light' ? '#475569' : '#94a3b8';
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'top';

    const startWx = Math.floor((-pan.x) / pxStep) * worldStep;
    for (let wx = startWx; wx * zoom + pan.x < width; wx += worldStep) {
      const sx = wx * zoom + pan.x;
      if (sx < rulerSize) continue;
      ctx.fillRect(sx, rulerSize - 5, 1, 5);
      ctx.fillText(String(wx), sx + 3, 3);
    }

    const startWy = Math.floor((-pan.y) / pxStep) * worldStep;
    for (let wy = startWy; wy * zoom + pan.y < height; wy += worldStep) {
      const sy = wy * zoom + pan.y;
      if (sy < rulerSize) continue;
      ctx.fillRect(rulerSize - 5, sy, 5, 1);
      ctx.save();
      ctx.translate(3, sy + 18);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(String(wy), 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}
