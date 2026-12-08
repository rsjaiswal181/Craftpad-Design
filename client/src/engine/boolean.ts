import type { DesignNode, PathPoint } from '@craftpad/shared';
import { getAbsoluteBounds } from './geometry.js';
import { getPolygonVertices, getStarVertices } from './renderer.js';

export type BooleanOpKind = 'union' | 'subtract' | 'intersect' | 'exclude';

interface Vec2 {
  x: number;
  y: number;
}

interface Seg {
  a: Vec2;
  b: Vec2;
}

const EPS = 1e-5;

function roundCoord(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function samePoint(p: Vec2, q: Vec2): boolean {
  return Math.hypot(p.x - q.x, p.y - q.y) < 1e-3;
}

function ptKey(p: Vec2): string {
  return `${Math.round(p.x * 100)}:${Math.round(p.y * 100)}`;
}

function sampleCubic(p0: Vec2, cp1: Vec2, cp2: Vec2, p1: Vec2, steps = 14): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * cp1.x +
      3 * mt * t * t * cp2.x +
      t * t * t * p1.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * cp1.y +
      3 * mt * t * t * cp2.y +
      t * t * t * p1.y;
    out.push({ x, y });
  }
  return out;
}

function pointsToRing(pts: PathPoint[], ox: number, oy: number): Vec2[] {
  if (pts.length === 0) return [];
  const out: Vec2[] = [{ x: ox + pts[0].x, y: oy + pts[0].y }];
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    if (
      prev.cp2x !== undefined ||
      prev.cp2y !== undefined ||
      curr.cp1x !== undefined ||
      curr.cp1y !== undefined
    ) {
      out.push(
        ...sampleCubic(
          { x: ox + prev.x, y: oy + prev.y },
          { x: ox + (prev.cp2x ?? prev.x), y: oy + (prev.cp2y ?? prev.y) },
          { x: ox + (curr.cp1x ?? curr.x), y: oy + (curr.cp1y ?? curr.y) },
          { x: ox + curr.x, y: oy + curr.y },
        ),
      );
    } else {
      out.push({ x: ox + curr.x, y: oy + curr.y });
    }
  }
  const last = pts[pts.length - 1];
  const first = pts[0];
  if (
    last.cp2x !== undefined ||
    last.cp2y !== undefined ||
    first.cp1x !== undefined ||
    first.cp1y !== undefined
  ) {
    out.push(
      ...sampleCubic(
        { x: ox + last.x, y: oy + last.y },
        { x: ox + (last.cp2x ?? last.x), y: oy + (last.cp2y ?? last.y) },
        { x: ox + (first.cp1x ?? first.x), y: oy + (first.cp1y ?? first.y) },
        { x: ox + first.x, y: oy + first.y },
      ),
    );
  }
  if (out.length > 2 && samePoint(out[0], out[out.length - 1])) {
    out.pop();
  }
  return out;
}

function transformPoints(ring: Vec2[], node: DesignNode, cx: number, cy: number): Vec2[] {
  if (!node.rotation && !node.flipX && !node.flipY) return ring;
  const rad = ((node.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return ring.map((p) => {
    let lx = p.x - cx;
    let ly = p.y - cy;
    if (node.flipX) lx = -lx;
    if (node.flipY) ly = -ly;
    if (node.rotation) {
      const rx = lx * cos - ly * sin;
      const ry = lx * sin + ly * cos;
      lx = rx;
      ly = ry;
    }
    return { x: cx + lx, y: cy + ly };
  });
}

function signedArea(ring: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function ensureOrientation(ring: Vec2[], positive = true): Vec2[] {
  const area = signedArea(ring);
  if ((positive && area < 0) || (!positive && area > 0)) {
    return [...ring].reverse();
  }
  return ring;
}

export function nodeToWorldContours(nodes: Record<string, DesignNode>, nodeId: string): Vec2[][] {
  const node = nodes[nodeId];
  const abs = getAbsoluteBounds(nodes, nodeId);
  if (!node || !abs) return [];

  const { x, y, width, height } = abs;
  const cx = x + width / 2;
  const cy = y + height / 2;
  let rings: Vec2[][] = [];

  if (node.type === 'ellipse') {
    const steps = 40;
    const rx = Math.max(1, width / 2);
    const ry = Math.max(1, height / 2);
    const ring: Vec2[] = [];
    for (let i = 0; i < steps; i++) {
      const a = (i * Math.PI * 2) / steps;
      ring.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    rings = [ring];
  } else if (node.type === 'polygon') {
    rings = [getPolygonVertices(x, y, width, height, node.sides ?? 3)];
  } else if (node.type === 'star') {
    rings = [getStarVertices(x, y, width, height, node.sides ?? 5, node.innerRadiusRatio ?? 0.45)];
  } else if (node.type === 'path') {
    if (node.contours && node.contours.length > 0) {
      rings = node.contours.map((c) => pointsToRing(c, x, y)).filter((r) => r.length >= 3);
    } else if (node.points && node.points.length >= 3) {
      rings = [pointsToRing(node.points, x, y)];
    }
  } else {
    const r = Math.min(node.cornerRadius ?? 0, Math.min(width, height) / 2);
    if (r > 0.5) {
      const ring: Vec2[] = [];
      const corners = [
        { cx: x + width - r, cy: y + r, start: -Math.PI / 2 },
        { cx: x + width - r, cy: y + height - r, start: 0 },
        { cx: x + r, cy: y + height - r, start: Math.PI / 2 },
        { cx: x + r, cy: y + r, start: Math.PI },
      ];
      for (const c of corners) {
        for (let i = 0; i <= 4; i++) {
          const a = c.start + (i * Math.PI) / 8;
          ring.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
        }
      }
      rings = [ring];
    } else {
      rings = [
        [
          { x, y },
          { x: x + width, y },
          { x: x + width, y: y + height },
          { x, y: y + height },
        ],
      ];
    }
  }

  return rings.map((r) => {
    const transformed = transformPoints(r, node, cx, cy);
    return ensureOrientation(transformed, true);
  });
}

function pointInContours(pt: Vec2, contours: Vec2[][]): boolean {
  let inside = false;
  for (const ring of contours) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i].x;
      const yi = ring[i].y;
      const xj = ring[j].x;
      const yj = ring[j].y;
      const intersects =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersects) inside = !inside;
    }
  }
  return inside;
}

function projectParamIfOnSegment(p: Vec2, a: Vec2, b: Vec2): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < EPS) return null;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  if (t <= EPS || t >= 1 - EPS) return null;
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  if (Math.hypot(p.x - projX, p.y - projY) < 1e-3) {
    return t;
  }
  return null;
}

function splitAtCrossings(contoursA: Vec2[][], contoursB: Vec2[][]): Seg[] {
  const segsA: Seg[] = [];
  for (const ring of contoursA) {
    for (let i = 0; i < ring.length; i++) {
      segsA.push({ a: ring[i], b: ring[(i + 1) % ring.length] });
    }
  }
  const segsB: Seg[] = [];
  for (const ring of contoursB) {
    for (let i = 0; i < ring.length; i++) {
      segsB.push({ a: ring[i], b: ring[(i + 1) % ring.length] });
    }
  }

  const out: Seg[] = [];
  for (const sa of segsA) {
    const ts: number[] = [0, 1];
    const dax = sa.b.x - sa.a.x;
    const day = sa.b.y - sa.a.y;

    for (const sb of segsB) {
      const dbx = sb.b.x - sb.a.x;
      const dby = sb.b.y - sb.a.y;
      const denom = dax * dby - day * dbx;
      if (Math.abs(denom) > 1e-7) {
        const dx = sb.a.x - sa.a.x;
        const dy = sb.a.y - sa.a.y;
        const t = (dx * dby - dy * dbx) / denom;
        const u = (dx * day - dy * dax) / denom;
        if (t > -1e-5 && t < 1 + 1e-5 && u > -1e-5 && u < 1 + 1e-5) {
          ts.push(Math.max(0, Math.min(1, t)));
        }
      } else {
        const tb1 = projectParamIfOnSegment(sb.a, sa.a, sa.b);
        if (tb1 !== null) ts.push(tb1);
        const tb2 = projectParamIfOnSegment(sb.b, sa.a, sa.b);
        if (tb2 !== null) ts.push(tb2);
      }
    }

    ts.sort((x, y) => x - y);
    const unique: number[] = [];
    for (const t of ts) {
      if (unique.length === 0 || t - unique[unique.length - 1] > 1e-4) {
        unique.push(t);
      }
    }

    for (let i = 0; i < unique.length - 1; i++) {
      const t0 = unique[i];
      const t1 = unique[i + 1];
      const p0 = { x: sa.a.x + dax * t0, y: sa.a.y + day * t0 };
      const p1 = { x: sa.a.x + dax * t1, y: sa.a.y + day * t1 };
      if (!samePoint(p0, p1)) {
        out.push({ a: p0, b: p1 });
      }
    }
  }
  return out;
}

function stitchSegments(segments: Seg[]): Vec2[][] {
  const unused = segments.map((s) => ({ ...s, used: false }));
  const outgoing = new Map<string, number[]>();
  for (let i = 0; i < unused.length; i++) {
    const k = ptKey(unused[i].a);
    const list = outgoing.get(k) ?? [];
    list.push(i);
    outgoing.set(k, list);
  }

  const rings: Vec2[][] = [];
  for (let i = 0; i < unused.length; i++) {
    if (unused[i].used) continue;
    unused[i].used = true;
    const ring: Vec2[] = [unused[i].a, unused[i].b];
    let guard = 0;
    while (guard++ < unused.length + 4) {
      const head = ring[0];
      const tail = ring[ring.length - 1];
      if (samePoint(head, tail) && ring.length >= 4) {
        ring.pop();
        break;
      }
      const candidates = (outgoing.get(ptKey(tail)) ?? []).filter((idx) => !unused[idx].used);
      if (candidates.length === 0) break;

      let chosenIdx = candidates[0];
      if (candidates.length > 1) {
        const prev = ring[ring.length - 2];
        const inAngle = Math.atan2(tail.y - prev.y, tail.x - prev.x);
        let bestDelta = Infinity;
        for (const cIdx of candidates) {
          const cand = unused[cIdx];
          const outAngle = Math.atan2(cand.b.y - cand.a.y, cand.b.x - cand.a.x);
          let delta = outAngle - inAngle;
          while (delta <= -Math.PI) delta += Math.PI * 2;
          while (delta > Math.PI) delta -= Math.PI * 2;
          const score = delta;
          if (score < bestDelta) {
            bestDelta = score;
            chosenIdx = cIdx;
          }
        }
      }

      unused[chosenIdx].used = true;
      ring.push(unused[chosenIdx].b);
    }

    if (ring.length >= 3 && Math.abs(signedArea(ring)) > 0.25) {
      // Remove redundant collinear vertices along straight edges
      const simplified: Vec2[] = [];
      for (let idx = 0; idx < ring.length; idx++) {
        const p0 = ring[(idx - 1 + ring.length) % ring.length];
        const p1 = ring[idx];
        const p2 = ring[(idx + 1) % ring.length];
        const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
        const dot = (p1.x - p0.x) * (p2.x - p1.x) + (p1.y - p0.y) * (p2.y - p1.y);
        if (Math.abs(cross) > 1e-2 || dot <= 0) {
          simplified.push(p1);
        }
      }
      rings.push(simplified.length >= 3 ? simplified : ring);
    }
  }
  return rings;
}

export function booleanCombineContours(
  contoursA: Vec2[][],
  contoursB: Vec2[][],
  op: BooleanOpKind,
): Vec2[][] {
  if (contoursA.length === 0 || contoursB.length === 0) {
    if (op === 'union' || op === 'exclude') return [...contoursA, ...contoursB];
    if (op === 'subtract') return contoursA;
    return [];
  }

  const segsA = splitAtCrossings(contoursA, contoursB);
  const segsB = splitAtCrossings(contoursB, contoursA);

  const bKeySet = new Map<string, 'same' | 'opp'>();
  for (const s of segsB) {
    bKeySet.set(`${ptKey(s.a)}->${ptKey(s.b)}`, 'same');
  }

  const aKeySet = new Set<string>();
  for (const s of segsA) {
    aKeySet.add(`${ptKey(s.a)}->${ptKey(s.b)}`);
  }

  const kept: Seg[] = [];

  for (const s of segsA) {
    const fwd = `${ptKey(s.a)}->${ptKey(s.b)}`;
    const rev = `${ptKey(s.b)}->${ptKey(s.a)}`;
    if (bKeySet.has(fwd)) {
      if (op === 'union' || op === 'intersect') kept.push(s);
    } else if (bKeySet.has(rev)) {
      if (op === 'subtract') kept.push(s);
    } else {
      const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      const inB = pointInContours(mid, contoursB);
      if (op === 'union' && !inB) kept.push(s);
      else if (op === 'intersect' && inB) kept.push(s);
      else if (op === 'subtract' && !inB) kept.push(s);
      else if (op === 'exclude') kept.push(inB ? { a: s.b, b: s.a } : s);
    }
  }

  for (const s of segsB) {
    const fwd = `${ptKey(s.a)}->${ptKey(s.b)}`;
    const rev = `${ptKey(s.b)}->${ptKey(s.a)}`;
    if (aKeySet.has(fwd) || aKeySet.has(rev)) continue;
    const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
    const inA = pointInContours(mid, contoursA);
    if (op === 'union' && !inA) kept.push(s);
    else if (op === 'intersect' && inA) kept.push(s);
    else if (op === 'subtract' && inA) kept.push({ a: s.b, b: s.a });
    else if (op === 'exclude') kept.push(inA ? { a: s.b, b: s.a } : s);
  }

  return stitchSegments(kept);
}

export function booleanCombineNodes(
  nodes: Record<string, DesignNode>,
  nodeIds: string[],
  op: BooleanOpKind,
): {
  x: number;
  y: number;
  width: number;
  height: number;
  points: PathPoint[];
  contours: PathPoint[][];
  fillRule: 'nonzero' | 'evenodd';
} | null {
  if (nodeIds.length < 2) return null;
  let acc = nodeToWorldContours(nodes, nodeIds[0]);
  for (let i = 1; i < nodeIds.length; i++) {
    const rhs = nodeToWorldContours(nodes, nodeIds[i]);
    acc = booleanCombineContours(acc, rhs, op);
  }
  if (acc.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of acc) {
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + 0);
      maxY = Math.max(maxY, p.y + 0);
    }
  }
  if (!Number.isFinite(minX)) return null;

  const contours: PathPoint[][] = acc.map((ring) =>
    ring.map((p) => ({
      x: roundCoord(p.x - minX),
      y: roundCoord(p.y - minY),
    })),
  );

  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
    points: contours[0],
    contours,
    fillRule: 'evenodd',
  };
}
