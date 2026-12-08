import type {
  CollaboratorPresence,
  DesignDocument,
  DesignNode,
  Paint,
} from '@craftpad/shared';
import {
  getAbsoluteBounds,
  getHandlePositions,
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
  draftPathPoints: Array<{ x: number; y: number }>;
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
  } else if (node.type === 'path' && node.points && node.points.length > 0) {
    ctx.moveTo(x + node.points[0].x, y + node.points[0].y);
    for (let i = 1; i < node.points.length; i++) {
      ctx.lineTo(x + node.points[i].x, y + node.points[i].y);
    }
    if (node.closed) ctx.closePath();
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

  // Frame / Component header label above root containers
  if (isRoot && (node.type === 'frame' || node.type === 'component')) {
    ctx.save();
    ctx.font = `${12 / zoom}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = node.type === 'component' ? '#c084fc' : '#94a3b8';
    const prefix = node.type === 'component' ? '❖ ' : '';
    ctx.fillText(`${prefix}${node.name}`, absX, absY - 8 / zoom);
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
        ctx.drawImage(img, absX, absY, node.width, node.height);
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
        ctx.fill();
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

  if (page) {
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

    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(sb.x, sb.y, sb.width, sb.height);

    if (selectedIds.length === 1) {
      const handles = getHandlePositions(sb);
      const size = 8 / zoom;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5 / zoom;
      for (const pt of Object.values(handles)) {
        ctx.fillRect(pt.x - size / 2, pt.y - size / 2, size, size);
        ctx.strokeRect(pt.x - size / 2, pt.y - size / 2, size, size);
      }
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

  // Draft Pen Path
  if (opts.draftPathPoints.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.moveTo(opts.draftPathPoints[0].x, opts.draftPathPoints[0].y);
    for (let i = 1; i < opts.draftPathPoints.length; i++) {
      ctx.lineTo(opts.draftPathPoints[i].x, opts.draftPathPoints[i].y);
    }
    ctx.stroke();
    for (const pt of opts.draftPathPoints) {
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
