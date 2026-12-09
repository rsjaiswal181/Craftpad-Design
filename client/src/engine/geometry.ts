import type { DesignDocument, DesignGuide, DesignNode, PathPoint } from '@craftpad/shared';

export interface WorldBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type HandleName = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number;
  start: number;
  end: number;
}

export function getRotatedAABB(box: WorldBox, rotationDeg: number): WorldBox {
  if (!rotationDeg) return box;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = box.width / 2;
  const hh = box.height / 2;
  const rx = Math.abs(hw * cos) + Math.abs(hh * sin);
  const ry = Math.abs(hw * sin) + Math.abs(hh * cos);
  return {
    x: cx - rx,
    y: cy - ry,
    width: rx * 2,
    height: ry * 2,
  };
}

export function getAbsoluteBounds(
  nodes: Record<string, DesignNode>,
  nodeId: string,
  includeRotation = false,
): WorldBox | null {
  const node = nodes[nodeId];
  if (!node) return null;
  let x = node.x;
  let y = node.y;
  let parentId = node.parentId;
  const visited = new Set<string>([nodeId]);
  while (parentId && nodes[parentId] && !visited.has(parentId)) {
    visited.add(parentId);
    const parent = nodes[parentId];
    x += parent.x;
    y += parent.y;
    parentId = parent.parentId;
  }
  const box = { x, y, width: node.width, height: node.height };
  return includeRotation && node.rotation ? getRotatedAABB(box, node.rotation) : box;
}

export function screenToWorld(
  sx: number,
  sy: number,
  pan: { x: number; y: number },
  zoom: number,
): { x: number; y: number } {
  return {
    x: (sx - pan.x) / zoom,
    y: (sy - pan.y) / zoom,
  };
}

export function worldToScreen(
  wx: number,
  wy: number,
  pan: { x: number; y: number },
  zoom: number,
): { x: number; y: number } {
  return {
    x: wx * zoom + pan.x,
    y: wy * zoom + pan.y,
  };
}

export function hitTestPage(
  doc: DesignDocument,
  pageId: string,
  wx: number,
  wy: number,
): string | null {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page) return null;

  const checkNode = (nodeId: string, offsetX: number, offsetY: number): string | null => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return null;

    const absX = offsetX + node.x;
    const absY = offsetY + node.y;

    let testX = wx;
    let testY = wy;
    if (node.rotation) {
      const cx = absX + node.width / 2;
      const cy = absY + node.height / 2;
      const rad = (-node.rotation * Math.PI) / 180;
      const dx = wx - cx;
      const dy = wy - cy;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      testX = cx + dx * cos - dy * sin;
      testY = cy + dx * sin + dy * cos;
    }

    if (node.children && node.children.length > 0) {
      const insideFrame =
        testX >= absX && testX <= absX + node.width && testY >= absY && testY <= absY + node.height;
      if (!node.clipsContent || insideFrame) {
        for (let i = node.children.length - 1; i >= 0; i--) {
          const hit = checkNode(node.children[i], absX, absY);
          if (hit) return hit;
        }
      }
    }

    if (node.locked) return null;

    if (node.type === 'line' || node.type === 'arrow') {
      const dist = pointToSegmentDistance(
        testX,
        testY,
        absX,
        absY,
        absX + node.width,
        absY + node.height,
      );
      return dist <= 8 ? node.id : null;
    }

    if (node.type === 'path') {
      const contours = node.contours && node.contours.length > 0 ? node.contours : node.points ? [node.points] : [];
      for (const pts of contours) {
        if (pts.length === 0) continue;
        const limit = node.closed ? pts.length : pts.length - 1;
        for (let i = 0; i < limit; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          if (
            a.cp2x !== undefined ||
            a.cp2y !== undefined ||
            b.cp1x !== undefined ||
            b.cp1y !== undefined
          ) {
            let prevX = absX + a.x;
            let prevY = absY + a.y;
            const c1x = absX + (a.cp2x ?? a.x);
            const c1y = absY + (a.cp2y ?? a.y);
            const c2x = absX + (b.cp1x ?? b.x);
            const c2y = absY + (b.cp1y ?? b.y);
            const endX = absX + b.x;
            const endY = absY + b.y;
            for (let s = 1; s <= 10; s++) {
              const t = s / 10;
              const mt = 1 - t;
              const cx =
                mt * mt * mt * (absX + a.x) +
                3 * mt * mt * t * c1x +
                3 * mt * t * t * c2x +
                t * t * t * endX;
              const cy =
                mt * mt * mt * (absY + a.y) +
                3 * mt * mt * t * c1y +
                3 * mt * t * t * c2y +
                t * t * t * endY;
              if (pointToSegmentDistance(testX, testY, prevX, prevY, cx, cy) <= 8) return node.id;
              prevX = cx;
              prevY = cy;
            }
          } else if (
            pointToSegmentDistance(testX, testY, absX + a.x, absY + a.y, absX + b.x, absY + b.y) <= 8
          ) {
            return node.id;
          }
        }
      }
      if (node.closed && node.fills.some((f) => f.visible) && contours.length > 0) {
        let inside = false;
        for (const pts of contours) {
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = absX + pts[i].x;
            const yi = absY + pts[i].y;
            const xj = absX + pts[j].x;
            const yj = absY + pts[j].y;
            if (yi > testY !== yj > testY && testX < ((xj - xi) * (testY - yi)) / (yj - yi + 1e-12) + xi) {
              inside = !inside;
            }
          }
        }
        if (inside) return node.id;
      }
    }

    if (testX >= absX && testX <= absX + node.width && testY >= absY && testY <= absY + node.height) {
      return node.id;
    }

    return null;
  };

  for (let i = page.rootIds.length - 1; i >= 0; i--) {
    const hit = checkNode(page.rootIds[i], 0, 0);
    if (hit) return hit;
  }
  return null;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function getHandlePositions(box: WorldBox): Record<HandleName, { x: number; y: number }> {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const r = box.x + box.width;
  const b = box.y + box.height;
  return {
    nw: { x: box.x, y: box.y },
    n: { x: cx, y: box.y },
    ne: { x: r, y: box.y },
    e: { x: r, y: cy },
    se: { x: r, y: b },
    s: { x: cx, y: b },
    sw: { x: box.x, y: b },
    w: { x: box.x, y: cy },
  };
}

export function getRotationHandlePosition(box: WorldBox, zoom: number): { x: number; y: number } {
  return {
    x: box.x + box.width / 2,
    y: box.y - 18 / zoom,
  };
}

export function hitTestRotationHandle(
  box: WorldBox,
  wx: number,
  wy: number,
  zoom: number,
): boolean {
  const knob = getRotationHandlePosition(box, zoom);
  return Math.hypot(wx - knob.x, wy - knob.y) <= 8 / zoom;
}

export function computeResizeSnap(
  box: WorldBox,
  handle: HandleName,
  siblings: WorldBox[],
  tolerance = 6,
  customGuides: DesignGuide[] = [],
): { box: WorldBox; guides: SnapGuide[] } {
  const targetX = [
    ...siblings.flatMap((s) => [s.x, s.x + s.width / 2, s.x + s.width]),
    ...customGuides.filter((g) => g.orientation === 'vertical').map((g) => g.position),
  ];
  const targetY = [
    ...siblings.flatMap((s) => [s.y, s.y + s.height / 2, s.y + s.height]),
    ...customGuides.filter((g) => g.orientation === 'horizontal').map((g) => g.position),
  ];
  let { x, y, width, height } = box;
  const guides: SnapGuide[] = [];

  if (handle.includes('e')) {
    const right = x + width;
    let best = tolerance + 1;
    let matched: number | null = null;
    for (const tx of targetX) {
      const d = Math.abs(tx - right);
      if (d < best) {
        best = d;
        matched = tx;
      }
    }
    if (matched !== null && matched - x >= 8) {
      width = matched - x;
      guides.push({ orientation: 'vertical', position: matched, start: y - 40, end: y + height + 40 });
    }
  }
  if (handle.includes('w')) {
    let best = tolerance + 1;
    let matched: number | null = null;
    for (const tx of targetX) {
      const d = Math.abs(tx - x);
      if (d < best) {
        best = d;
        matched = tx;
      }
    }
    if (matched !== null && x + width - matched >= 8) {
      width = x + width - matched;
      x = matched;
      guides.push({ orientation: 'vertical', position: matched, start: y - 40, end: y + height + 40 });
    }
  }
  if (handle.includes('s')) {
    const bottom = y + height;
    let best = tolerance + 1;
    let matched: number | null = null;
    for (const ty of targetY) {
      const d = Math.abs(ty - bottom);
      if (d < best) {
        best = d;
        matched = ty;
      }
    }
    if (matched !== null && matched - y >= 8) {
      height = matched - y;
      guides.push({ orientation: 'horizontal', position: matched, start: x - 40, end: x + width + 40 });
    }
  }
  if (handle.includes('n')) {
    let best = tolerance + 1;
    let matched: number | null = null;
    for (const ty of targetY) {
      const d = Math.abs(ty - y);
      if (d < best) {
        best = d;
        matched = ty;
      }
    }
    if (matched !== null && y + height - matched >= 8) {
      height = y + height - matched;
      y = matched;
      guides.push({ orientation: 'horizontal', position: matched, start: x - 40, end: x + width + 40 });
    }
  }

  return { box: { x, y, width, height }, guides };
}

export function hitTestResizeHandle(
  box: WorldBox,
  wx: number,
  wy: number,
  zoom: number,
): HandleName | null {
  const threshold = 7 / zoom;
  const handles = getHandlePositions(box);
  for (const [name, pt] of Object.entries(handles) as Array<[HandleName, { x: number; y: number }]>) {
    if (Math.abs(wx - pt.x) <= threshold && Math.abs(wy - pt.y) <= threshold) {
      return name;
    }
  }
  return null;
}

export function evaluatePathCurveSegment(
  a: PathPoint,
  b: PathPoint,
  t: number,
): { x: number; y: number } {
  const mt = 1 - t;
  const c1x = a.cp2x ?? a.x;
  const c1y = a.cp2y ?? a.y;
  const c2x = b.cp1x ?? b.x;
  const c2y = b.cp1y ?? b.y;
  return {
    x: mt * mt * mt * a.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * b.x,
    y: mt * mt * mt * a.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * b.y,
  };
}

export function computeSnapGuides(
  movingBox: WorldBox,
  siblings: WorldBox[],
  tolerance = 6,
  customGuides: DesignGuide[] = [],
): { dx: number; dy: number; guides: SnapGuide[] } {
  const guides: SnapGuide[] = [];
  let bestDx = 0;
  let minAbsDx = tolerance + 1;
  let bestDy = 0;
  let minAbsDy = tolerance + 1;

  const mx = [movingBox.x, movingBox.x + movingBox.width / 2, movingBox.x + movingBox.width];
  const my = [movingBox.y, movingBox.y + movingBox.height / 2, movingBox.y + movingBox.height];

  for (const sib of siblings) {
    const sx = [sib.x, sib.x + sib.width / 2, sib.x + sib.width];
    const sy = [sib.y, sib.y + sib.height / 2, sib.y + sib.height];

    for (const a of mx) {
      for (const b of sx) {
        const diff = b - a;
        if (Math.abs(diff) < minAbsDx) {
          minAbsDx = Math.abs(diff);
          bestDx = diff;
        }
      }
    }

    for (const a of my) {
      for (const b of sy) {
        const diff = b - a;
        if (Math.abs(diff) < minAbsDy) {
          minAbsDy = Math.abs(diff);
          bestDy = diff;
        }
      }
    }
  }

  for (const g of customGuides) {
    if (g.orientation === 'vertical') {
      for (const a of mx) {
        const diff = g.position - a;
        if (Math.abs(diff) < minAbsDx) {
          minAbsDx = Math.abs(diff);
          bestDx = diff;
        }
      }
    } else {
      for (const a of my) {
        const diff = g.position - a;
        if (Math.abs(diff) < minAbsDy) {
          minAbsDy = Math.abs(diff);
          bestDy = diff;
        }
      }
    }
  }

  const dx = minAbsDx <= tolerance ? bestDx : 0;
  const dy = minAbsDy <= tolerance ? bestDy : 0;

  const snappedBox: WorldBox = {
    x: movingBox.x + dx,
    y: movingBox.y + dy,
    width: movingBox.width,
    height: movingBox.height,
  };

  for (const g of customGuides) {
    if (g.orientation === 'vertical') {
      const mxSnapped = [
        snappedBox.x,
        snappedBox.x + snappedBox.width / 2,
        snappedBox.x + snappedBox.width,
      ];
      if (mxSnapped.some((a) => Math.abs(a - g.position) < 0.5)) {
        guides.push({
          orientation: 'vertical',
          position: g.position,
          start: snappedBox.y - 40,
          end: snappedBox.y + snappedBox.height + 40,
        });
      }
    } else {
      const mySnapped = [
        snappedBox.y,
        snappedBox.y + snappedBox.height / 2,
        snappedBox.y + snappedBox.height,
      ];
      if (mySnapped.some((a) => Math.abs(a - g.position) < 0.5)) {
        guides.push({
          orientation: 'horizontal',
          position: g.position,
          start: snappedBox.x - 40,
          end: snappedBox.x + snappedBox.width + 40,
        });
      }
    }
  }

  for (const sib of siblings) {
    const sx = [sib.x, sib.x + sib.width / 2, sib.x + sib.width];
    const mxSnapped = [
      snappedBox.x,
      snappedBox.x + snappedBox.width / 2,
      snappedBox.x + snappedBox.width,
    ];
    for (const a of mxSnapped) {
      if (sx.some((b) => Math.abs(a - b) < 0.5)) {
        guides.push({
          orientation: 'vertical',
          position: a,
          start: Math.min(snappedBox.y, sib.y) - 16,
          end: Math.max(snappedBox.y + snappedBox.height, sib.y + sib.height) + 16,
        });
      }
    }

    const sy = [sib.y, sib.y + sib.height / 2, sib.y + sib.height];
    const mySnapped = [
      snappedBox.y,
      snappedBox.y + snappedBox.height / 2,
      snappedBox.y + snappedBox.height,
    ];
    for (const a of mySnapped) {
      if (sy.some((b) => Math.abs(a - b) < 0.5)) {
        guides.push({
          orientation: 'horizontal',
          position: a,
          start: Math.min(snappedBox.x, sib.x) - 16,
          end: Math.max(snappedBox.x + snappedBox.width, sib.x + sib.width) + 16,
        });
      }
    }
  }

  return { dx, dy, guides };
}

function clampDim(value: number, minVal?: number, maxVal?: number): number {
  let out = Math.max(1, Math.round(value));
  if (minVal !== undefined && Number.isFinite(minVal)) out = Math.max(Math.round(minVal), out);
  if (maxVal !== undefined && Number.isFinite(maxVal)) out = Math.min(Math.round(maxVal), out);
  return out;
}

export function computeAutoLayoutPatches(
  nodes: Record<string, DesignNode>,
  containerId: string,
): Array<{ nodeId: string; patch: Partial<DesignNode> }> {
  const container = nodes[containerId];
  if (!container || !container.layoutMode || container.layoutMode === 'none') return [];
  const childIds = container.children ?? [];
  const allChildren = childIds.map((id) => nodes[id]).filter((n): n is DesignNode => Boolean(n));
  const children = allChildren.filter((n) => n.layoutPositioning !== 'absolute');
  if (children.length === 0) return [];

  const padTop = container.paddingTop ?? 16;
  const padRight = container.paddingRight ?? 16;
  const padBottom = container.paddingBottom ?? 16;
  const padLeft = container.paddingLeft ?? 16;
  const gap = container.itemSpacing ?? 12;
  const primaryAlign = container.primaryAxisAlign ?? 'start';
  const align = container.counterAxisAlign ?? 'start';

  // Grid Auto Layout
  if (container.layoutMode === 'grid') {
    const cols = Math.max(1, Math.min(12, container.gridColumns ?? 2));
    const colGap = container.gridColumnGap ?? gap;
    const rowGap = gap;
    const innerW = Math.max(40, container.width - padLeft - padRight);
    const trackW = Math.max(8, (innerW - colGap * (cols - 1)) / cols);
    const patches: Array<{ nodeId: string; patch: Partial<DesignNode> }> = [];
    let cursorY = padTop;

    for (let start = 0; start < children.length; start += cols) {
      const row = children.slice(start, start + cols);
      let rowMaxH = 0;
      for (const child of row) {
        rowMaxH = Math.max(rowMaxH, child.height);
      }
      for (let cIdx = 0; cIdx < row.length; cIdx++) {
        const child = row[cIdx];
        const nextW =
          child.sizingHorizontal === 'fill'
            ? clampDim(trackW, child.minWidth, child.maxWidth)
            : clampDim(child.width, child.minWidth, child.maxWidth);
        const nextH =
          child.sizingVertical === 'fill'
            ? clampDim(rowMaxH, child.minHeight, child.maxHeight)
            : clampDim(child.height, child.minHeight, child.maxHeight);
        let xOff = 0;
        if (align === 'center') xOff = (trackW - nextW) / 2;
        else if (align === 'end') xOff = trackW - nextW;
        let yOff = 0;
        if (align === 'center') yOff = (rowMaxH - nextH) / 2;
        else if (align === 'end') yOff = rowMaxH - nextH;

        patches.push({
          nodeId: child.id,
          patch: {
            x: Math.round(padLeft + cIdx * (trackW + colGap) + xOff),
            y: Math.round(cursorY + yOff),
            ...(nextW !== child.width ? { width: nextW } : {}),
            ...(nextH !== child.height ? { height: nextH } : {}),
          },
        });
      }
      cursorY += rowMaxH + rowGap;
    }

    const totalH = cursorY - rowGap + padBottom;
    const nextH = clampDim(
      container.sizingVertical === 'hug' ? Math.max(40, totalH) : Math.max(container.height, totalH),
      container.minHeight,
      container.maxHeight,
    );
    const nextW = clampDim(container.width, container.minWidth, container.maxWidth);
    if (nextW !== container.width || nextH !== container.height) {
      patches.push({ nodeId: container.id, patch: { width: nextW, height: nextH } });
    }
    return patches;
  }

  const isRow = container.layoutMode === 'horizontal';
  const isWrap = container.layoutWrap === 'wrap';
  const patches: Array<{ nodeId: string; patch: Partial<DesignNode> }> = [];

  // Wrapped Horizontal / Vertical Auto Layout
  if (isWrap) {
    const innerMain = isRow
      ? Math.max(40, container.width - padLeft - padRight)
      : Math.max(40, container.height - padTop - padBottom);
    const lines: DesignNode[][] = [];
    let currentLine: DesignNode[] = [];
    let currentMain = 0;

    for (const child of children) {
      const childMain = isRow ? child.width : child.height;
      const needed = currentLine.length === 0 ? childMain : currentMain + gap + childMain;
      if (currentLine.length > 0 && needed > innerMain) {
        lines.push(currentLine);
        currentLine = [child];
        currentMain = childMain;
      } else {
        currentLine.push(child);
        currentMain = needed;
      }
    }
    if (currentLine.length > 0) lines.push(currentLine);

    let crossCursor = isRow ? padTop : padLeft;
    for (const line of lines) {
      let lineCross = 0;
      let lineContentMain = 0;
      for (const child of line) {
        lineCross = Math.max(lineCross, isRow ? child.height : child.width);
        lineContentMain += isRow ? child.width : child.height;
      }
      lineContentMain += gap * Math.max(0, line.length - 1);
      const extraMain = Math.max(0, innerMain - lineContentMain);
      let mainCursor = isRow ? padLeft : padTop;
      let effectiveGap = gap;
      if (primaryAlign === 'center') mainCursor += extraMain / 2;
      else if (primaryAlign === 'end') mainCursor += extraMain;
      else if (primaryAlign === 'space-between' && line.length > 1 && extraMain > 0) {
        effectiveGap = gap + extraMain / (line.length - 1);
      }

      for (const child of line) {
        const w = clampDim(child.width, child.minWidth, child.maxWidth);
        const h = clampDim(child.height, child.minHeight, child.maxHeight);
        const childCross = isRow ? h : w;
        let crossOffset = 0;
        if (align === 'center') crossOffset = (lineCross - childCross) / 2;
        else if (align === 'end') crossOffset = lineCross - childCross;

        patches.push({
          nodeId: child.id,
          patch: {
            x: Math.round(isRow ? mainCursor : crossCursor + crossOffset),
            y: Math.round(isRow ? crossCursor + crossOffset : mainCursor),
            ...(w !== child.width ? { width: w } : {}),
            ...(h !== child.height ? { height: h } : {}),
          },
        });
        mainCursor += (isRow ? w : h) + effectiveGap;
      }
      crossCursor += lineCross + gap;
    }

    const totalCross = crossCursor - gap + (isRow ? padBottom : padRight);
    const nextW = isRow
      ? clampDim(container.width, container.minWidth, container.maxWidth)
      : clampDim(
          container.sizingHorizontal === 'hug' ? Math.max(40, totalCross) : Math.max(container.width, totalCross),
          container.minWidth,
          container.maxWidth,
        );
    const nextH = isRow
      ? clampDim(
          container.sizingVertical === 'hug' ? Math.max(40, totalCross) : Math.max(container.height, totalCross),
          container.minHeight,
          container.maxHeight,
        )
      : clampDim(container.height, container.minHeight, container.maxHeight);
    patches.push({ nodeId: container.id, patch: { width: nextW, height: nextH } });
    return patches;
  }

  // Standard single-axis Row / Column Auto Layout with main-axis Fill distribution + min/max clamping
  let maxCross = 0;
  let sumFixedMain = 0;
  const fillMainIds = new Set<string>();

  for (const child of children) {
    const childW = clampDim(child.width, child.minWidth, child.maxWidth);
    const childH = clampDim(child.height, child.minHeight, child.maxHeight);
    maxCross = Math.max(maxCross, isRow ? childH : childW);
    const isFillMain = isRow ? child.sizingHorizontal === 'fill' : child.sizingVertical === 'fill';
    if (isFillMain) {
      fillMainIds.add(child.id);
    } else {
      sumFixedMain += isRow ? childW : childH;
    }
  }

  const innerCross = isRow
    ? container.sizingVertical === 'hug'
      ? maxCross
      : Math.max(maxCross, container.height - padTop - padBottom)
    : container.sizingHorizontal === 'hug'
      ? maxCross
      : Math.max(maxCross, container.width - padLeft - padRight);

  const innerMain = isRow
    ? Math.max(0, container.width - padLeft - padRight)
    : Math.max(0, container.height - padTop - padBottom);

  const remainingMainForFill = Math.max(
    8 * fillMainIds.size,
    innerMain - sumFixedMain - gap * Math.max(0, children.length - 1),
  );
  const perFillMain = fillMainIds.size > 0 ? remainingMainForFill / fillMainIds.size : 0;

  let sumChildMain = 0;
  const resolvedDims = children.map((child) => {
    let w = clampDim(child.width, child.minWidth, child.maxWidth);
    let h = clampDim(child.height, child.minHeight, child.maxHeight);
    if (isRow) {
      if (child.sizingHorizontal === 'fill') w = clampDim(perFillMain, child.minWidth, child.maxWidth);
      if (child.sizingVertical === 'fill') h = clampDim(Math.max(8, innerCross), child.minHeight, child.maxHeight);
      sumChildMain += w;
    } else {
      if (child.sizingVertical === 'fill') h = clampDim(perFillMain, child.minHeight, child.maxHeight);
      if (child.sizingHorizontal === 'fill') w = clampDim(Math.max(8, innerCross), child.minWidth, child.maxWidth);
      sumChildMain += h;
    }
    return { child, w, h };
  });

  const contentMain = sumChildMain + gap * Math.max(0, children.length - 1);
  let effectiveGap = gap;
  let cursor = isRow ? padLeft : padTop;
  const extraMain = Math.max(0, innerMain - contentMain);
  if (primaryAlign === 'center') {
    cursor += extraMain / 2;
  } else if (primaryAlign === 'end') {
    cursor += extraMain;
  } else if (primaryAlign === 'space-between' && children.length > 1 && extraMain > 0) {
    effectiveGap = gap + extraMain / (children.length - 1);
  }

  for (const { child, w, h } of resolvedDims) {
    let crossPos = isRow ? padTop : padLeft;
    const childCross = isRow ? h : w;
    if (align === 'center') {
      crossPos += (innerCross - childCross) / 2;
    } else if (align === 'end') {
      crossPos += innerCross - childCross;
    }

    if (isRow) {
      patches.push({
        nodeId: child.id,
        patch: {
          x: Math.round(cursor),
          y: Math.round(crossPos),
          ...(w !== child.width ? { width: w } : {}),
          ...(h !== child.height ? { height: h } : {}),
        },
      });
      cursor += w + effectiveGap;
    } else {
      patches.push({
        nodeId: child.id,
        patch: {
          x: Math.round(crossPos),
          y: Math.round(cursor),
          ...(w !== child.width ? { width: w } : {}),
          ...(h !== child.height ? { height: h } : {}),
        },
      });
      cursor += h + effectiveGap;
    }
  }

  const packedMain = sumChildMain + gap * Math.max(0, children.length - 1) + (isRow ? padLeft + padRight : padTop + padBottom);
  const packedCross = maxCross + (isRow ? padTop + padBottom : padLeft + padRight);
  const nextWidth = isRow
    ? clampDim(
        container.sizingHorizontal === 'hug'
          ? Math.max(40, packedMain)
          : fillMainIds.size > 0
            ? container.width
            : Math.max(container.width, packedMain),
        container.minWidth,
        container.maxWidth,
      )
    : clampDim(
        container.sizingHorizontal === 'hug'
          ? Math.max(40, packedCross)
          : Math.max(container.width, packedCross),
        container.minWidth,
        container.maxWidth,
      );
  const nextHeight = isRow
    ? clampDim(
        container.sizingVertical === 'hug'
          ? Math.max(40, packedCross)
          : Math.max(container.height, packedCross),
        container.minHeight,
        container.maxHeight,
      )
    : clampDim(
        container.sizingVertical === 'hug'
          ? Math.max(40, packedMain)
          : fillMainIds.size > 0
            ? container.height
            : Math.max(container.height, packedMain),
        container.minHeight,
        container.maxHeight,
      );

  patches.push({
    nodeId: container.id,
    patch: {
      width: nextWidth,
      height: nextHeight,
    },
  });

  return patches;
}

export function computeRecursiveAutoLayoutPatches(
  nodes: Record<string, DesignNode>,
  rootContainerId: string,
): Array<{ nodeId: string; patch: Partial<DesignNode> }> {
  const working: Record<string, DesignNode> = { ...nodes };
  const merged = new Map<string, Partial<DesignNode>>();

  const applyAndRecord = (cid: string) => {
    const stepPatches = computeAutoLayoutPatches(working, cid);
    for (const { nodeId, patch } of stepPatches) {
      working[nodeId] = { ...working[nodeId], ...patch };
      merged.set(nodeId, { ...(merged.get(nodeId) ?? {}), ...patch });
    }
  };

  // 1. Bottom-up pass inside descendant Auto Layout sub-containers
  const visitDescendants = (id: string) => {
    const n = working[id];
    if (!n) return;
    for (const cid of n.children ?? []) {
      visitDescendants(cid);
    }
    if (n.layoutMode && n.layoutMode !== 'none') {
      applyAndRecord(id);
    }
  };
  visitDescendants(rootContainerId);

  // 2. Propagate upward through ancestor Auto Layout frames
  let ancestorId = working[rootContainerId]?.parentId ?? null;
  let hops = 0;
  while (ancestorId && working[ancestorId] && hops++ < 24) {
    if (working[ancestorId].layoutMode && working[ancestorId].layoutMode !== 'none') {
      applyAndRecord(ancestorId);
    }
    ancestorId = working[ancestorId].parentId;
  }

  return [...merged.entries()].map(([nodeId, patch]) => ({ nodeId, patch }));
}

export function computeConstraintPatches(
  nodes: Record<string, DesignNode>,
  parentId: string,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
): Array<{ nodeId: string; patch: Partial<DesignNode> }> {
  const parent = nodes[parentId];
  if (!parent || (parent.layoutMode && parent.layoutMode !== 'none')) return [];
  if (oldW === newW && oldH === newH) return [];
  const dw = newW - oldW;
  const dh = newH - oldH;
  const sx = oldW > 0 ? newW / oldW : 1;
  const sy = oldH > 0 ? newH / oldH : 1;

  const patches: Array<{ nodeId: string; patch: Partial<DesignNode> }> = [];
  for (const cid of parent.children ?? []) {
    const child = nodes[cid];
    if (!child?.constraints) continue;
    const patch: Partial<DesignNode> = {};
    switch (child.constraints.horizontal) {
      case 'max':
        patch.x = Math.round(child.x + dw);
        break;
      case 'center':
        patch.x = Math.round(child.x + dw / 2);
        break;
      case 'stretch':
        patch.width = clampDim(child.width + dw, child.minWidth, child.maxWidth);
        break;
      case 'scale':
        patch.x = Math.round(child.x * sx);
        patch.width = clampDim(child.width * sx, child.minWidth, child.maxWidth);
        break;
    }
    switch (child.constraints.vertical) {
      case 'max':
        patch.y = Math.round(child.y + dh);
        break;
      case 'center':
        patch.y = Math.round(child.y + dh / 2);
        break;
      case 'stretch':
        patch.height = clampDim(child.height + dh, child.minHeight, child.maxHeight);
        break;
      case 'scale':
        patch.y = Math.round(child.y * sy);
        patch.height = clampDim(child.height * sy, child.minHeight, child.maxHeight);
        break;
    }
    if (Object.keys(patch).length > 0) {
      patches.push({ nodeId: child.id, patch });
    }
  }
  return patches;
}
