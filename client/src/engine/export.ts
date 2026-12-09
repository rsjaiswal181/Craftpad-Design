import type { DesignDocument, DesignNode, PathPoint } from '@craftpad/shared';

function contourToSvgD(pts: PathPoint[], x: number, y: number, closed?: boolean): string {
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
import { getAbsoluteBounds } from './geometry.js';
import { getPolygonVertices, getStarVertices } from './renderer.js';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createSvgNodeRenderer(doc: DesignDocument) {
  const defs: string[] = [];
  let gradCounter = 0;

  const renderNodeSvg = (nodeId: string, ox: number, oy: number): string => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return '';
    const x = ox + node.x;
    const y = oy + node.y;

    let fillAttr = 'none';
    const activeFill = node.fills.find((f) => f.visible);
    if (activeFill) {
      if (activeFill.type === 'solid') {
        fillAttr = activeFill.color;
      } else {
        const gid = `grad_${++gradCounter}`;
        defs.push(
          `<linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(activeFill.startColor)}"/><stop offset="100%" stop-color="${escapeXml(activeFill.endColor)}"/></linearGradient>`,
        );
        fillAttr = `url(#${gid})`;
      }
    }

    const activeStroke = node.strokes.find((s) => s.visible);
    const strokeWidth = Number(activeStroke?.width);
    const safeStrokeWidth = Number.isFinite(strokeWidth) ? Math.max(0, strokeWidth) : 1;
    const dashAttr = activeStroke?.dash?.length
      ? ` stroke-dasharray="${activeStroke.dash.join(' ')}"`
      : '';
    const strokeAttr = activeStroke
      ? `stroke="${escapeXml(activeStroke.color)}" stroke-width="${safeStrokeWidth}"${dashAttr}`
      : '';

    const parts: string[] = [];
    if (node.type === 'text') {
      const deco = node.textDecoration && node.textDecoration !== 'none' ? ` text-decoration="${node.textDecoration}"` : '';
      const ls = node.letterSpacing ? ` letter-spacing="${node.letterSpacing}px"` : '';
      parts.push(
        `<text x="${x}" y="${y + (node.fontSize ?? 16)}" fill="${escapeXml(fillAttr === 'none' ? '#0f172a' : fillAttr)}" font-family="${escapeXml(node.fontFamily ?? 'Inter, sans-serif')}" font-size="${node.fontSize ?? 16}" font-weight="${node.fontWeight ?? 400}"${deco}${ls}>${escapeXml(node.characters ?? '')}</text>`,
      );
    } else if (node.type === 'ellipse') {
      parts.push(
        `<ellipse cx="${x + node.width / 2}" cy="${y + node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'line' || node.type === 'arrow') {
      parts.push(
        `<line x1="${x}" y1="${y}" x2="${x + node.width}" y2="${y + node.height}" ${strokeAttr || 'stroke="#94a3b8" stroke-width="2"'} opacity="${node.opacity}"/>`,
      );
      if (node.type === 'arrow') {
        const angle = Math.atan2(node.height, node.width);
        const headLen = 14;
        const ex = x + node.width;
        const ey = y + node.height;
        const p1x = (ex - headLen * Math.cos(angle - Math.PI / 6)).toFixed(2);
        const p1y = (ey - headLen * Math.sin(angle - Math.PI / 6)).toFixed(2);
        const p2x = (ex - headLen * Math.cos(angle + Math.PI / 6)).toFixed(2);
        const p2y = (ey - headLen * Math.sin(angle + Math.PI / 6)).toFixed(2);
        parts.push(
          `<polyline points="${p1x},${p1y} ${ex},${ey} ${p2x},${p2y}" fill="none" ${strokeAttr || 'stroke="#94a3b8" stroke-width="2"'} opacity="${node.opacity}"/>`,
        );
      }
    } else if (node.type === 'polygon') {
      const pts = getPolygonVertices(x, y, node.width, node.height, node.sides ?? 3)
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      parts.push(
        `<polygon points="${pts}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'star') {
      const pts = getStarVertices(x, y, node.width, node.height, node.sides ?? 5, node.innerRadiusRatio ?? 0.45)
        .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');
      parts.push(
        `<polygon points="${pts}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'image' && node.imageUrl) {
      parts.push(
        `<image x="${x}" y="${y}" width="${node.width}" height="${node.height}" href="${escapeXml(node.imageUrl)}" preserveAspectRatio="xMidYMid slice" opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'path' && node.contours && node.contours.length > 0) {
      const d = node.contours.map((c) => contourToSvgD(c, x, y, true)).join(' ');
      const rule = node.fillRule ? ` fill-rule="${node.fillRule}"` : '';
      parts.push(
        `<path d="${d}" fill="${escapeXml(fillAttr)}"${rule} ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'path' && node.points && node.points.length > 0) {
      const d = contourToSvgD(node.points, x, y, node.closed);
      const rule = node.fillRule ? ` fill-rule="${node.fillRule}"` : '';
      parts.push(
        `<path d="${d}" fill="${escapeXml(fillAttr)}"${rule} ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else {
      const r = node.cornerRadius ?? 0;
      parts.push(
        `<rect x="${x}" y="${y}" width="${node.width}" height="${node.height}" rx="${r}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    }

    if (node.children) {
      for (const cid of node.children) {
        parts.push(renderNodeSvg(cid, x, y));
      }
    }
    return parts.join('\n');
  };

  return { defs, renderNodeSvg };
}

export function exportPageToSvg(doc: DesignDocument, pageId: string): string {
  const page = doc.pages.find((p) => p.id === pageId);
  if (!page || page.rootIds.length === 0) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"></svg>';
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const id of page.rootIds) {
    const box = getAbsoluteBounds(doc.nodes, id, true);
    if (!box) continue;
    minX = Math.min(minX, box.x);
    minY = Math.min(minY, box.y);
    maxX = Math.max(maxX, box.x + box.width);
    maxY = Math.max(maxY, box.y + box.height);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 800;
    maxY = 600;
  }

  const { defs, renderNodeSvg } = createSvgNodeRenderer(doc);
  const body = page.rootIds.map((id) => renderNodeSvg(id, 0, 0)).join('\n');
  const width = Math.max(1, Math.round(maxX - minX));
  const height = Math.max(1, Math.round(maxY - minY));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width}" height="${height}">
  <defs>${defs.join('\n')}</defs>
  ${body}
</svg>`;
}

export function exportNodeToSvg(doc: DesignDocument, nodeId: string): string {
  const node = doc.nodes[nodeId];
  if (!node) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"></svg>';
  }
  const { defs, renderNodeSvg } = createSvgNodeRenderer(doc);
  const body = renderNodeSvg(nodeId, -node.x, -node.y);
  const width = Math.max(1, Math.round(node.width));
  const height = Math.max(1, Math.round(node.height));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>${defs.join('\n')}</defs>
  ${body}
</svg>`;
}

export function exportNodeToCss(node: DesignNode, doc?: DesignDocument): string {
  const lines: string[] = [
    `/* ${node.name} (${node.type})${node.devStatus && node.devStatus !== 'none' ? ` · ${node.devStatus}` : ''} */`,
    `width: ${Math.round(node.width)}px;`,
    `height: ${Math.round(node.height)}px;`,
  ];

  if (node.rotation) {
    lines.push(`transform: rotate(${Math.round(node.rotation * 10) / 10}deg);`);
  }
  if (node.opacity < 1) {
    lines.push(`opacity: ${node.opacity};`);
  }
  if (node.cornerRadius) {
    lines.push(`border-radius: ${node.cornerRadius}px;`);
  }

  const fill = node.fills.find((f) => f.visible);
  if (fill) {
    const styleName = node.fillStyleId ? doc?.styles?.[node.fillStyleId]?.name : undefined;
    const varName = node.variableBindings?.fillColor
      ? doc?.variables?.[node.variableBindings.fillColor]?.name
      : undefined;
    const tokenComment = varName
      ? ` /* var(--${varName.replace(/[^a-zA-Z0-9_-]/g, '-')}) */`
      : styleName
        ? ` /* style: ${styleName} */`
        : '';
    if (fill.type === 'solid') {
      lines.push(
        (node.type === 'text' ? `color: ${fill.color};` : `background: ${fill.color};`) + tokenComment,
      );
    } else {
      lines.push(
        `background: linear-gradient(${fill.angle}deg, ${fill.startColor}, ${fill.endColor});${tokenComment}`,
      );
    }
  }

  const stroke = node.strokes.find((s) => s.visible);
  if (stroke) {
    lines.push(
      `border: ${stroke.width}px ${stroke.dash?.length ? 'dashed' : 'solid'} ${stroke.color};`,
    );
  }

  const shadow = node.effects.find((e) => e.visible);
  if (shadow) {
    lines.push(
      `box-shadow: ${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color};`,
    );
  }

  if (node.type === 'text') {
    lines.push(`font-family: ${node.fontFamily ?? 'Inter, sans-serif'};`);
    lines.push(`font-size: ${node.fontSize ?? 16}px;`);
    lines.push(`font-weight: ${node.fontWeight ?? 400};`);
    if (node.lineHeight) lines.push(`line-height: ${node.lineHeight};`);
    if (node.letterSpacing) lines.push(`letter-spacing: ${node.letterSpacing}px;`);
    if (node.textAlign) lines.push(`text-align: ${node.textAlign};`);
    if (node.textDecoration && node.textDecoration !== 'none') {
      lines.push(`text-decoration: ${node.textDecoration};`);
    }
  }

  if (node.layoutMode && node.layoutMode !== 'none') {
    const pt = node.paddingTop ?? 16;
    const pr = node.paddingRight ?? 16;
    const pb = node.paddingBottom ?? 16;
    const pl = node.paddingLeft ?? 16;
    lines.push(`padding: ${pt}px ${pr}px ${pb}px ${pl}px;`);
    if (node.layoutMode === 'grid') {
      lines.push(`display: grid;`);
      lines.push(`grid-template-columns: repeat(${node.gridColumns ?? 2}, minmax(0, 1fr));`);
      lines.push(`column-gap: ${node.gridColumnGap ?? node.itemSpacing ?? 12}px;`);
      lines.push(`row-gap: ${node.itemSpacing ?? 12}px;`);
    } else {
      lines.push(`display: flex;`);
      lines.push(`flex-direction: ${node.layoutMode === 'horizontal' ? 'row' : 'column'};`);
      if (node.layoutWrap === 'wrap') lines.push(`flex-wrap: wrap;`);
      if (node.primaryAxisAlign) {
        const jc =
          node.primaryAxisAlign === 'end'
            ? 'flex-end'
            : node.primaryAxisAlign === 'start'
              ? 'flex-start'
              : node.primaryAxisAlign;
        lines.push(`justify-content: ${jc};`);
      }
      if (node.counterAxisAlign) {
        const ai =
          node.counterAxisAlign === 'end'
            ? 'flex-end'
            : node.counterAxisAlign === 'start'
              ? 'flex-start'
              : node.counterAxisAlign;
        lines.push(`align-items: ${ai};`);
      }
      lines.push(`gap: ${node.itemSpacing ?? 12}px;`);
    }
  }

  return lines.join('\n');
}

export function buildPdfFromJpeg(
  jpegBytes: Uint8Array,
  widthPt: number,
  heightPt: number,
): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };
  const beginObj = (n: number) => {
    offsets[n] = cursor;
    pushStr(`${n} 0 obj\n`);
  };

  pushStr('%PDF-1.4\n');
  beginObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  beginObj(2);
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  beginObj(3);
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  beginObj(4);
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${widthPt} /Height ${heightPt} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${widthPt} 0 0 ${heightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  beginObj(5);
  pushStr(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefPos = cursor;
  pushStr('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function exportCanvasToPdfBytes(canvas: HTMLCanvasElement): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.split(',')[1] ?? '';
  const binStr = atob(base64);
  const jpegBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    jpegBytes[i] = binStr.charCodeAt(i);
  }
  return buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
}

export function downloadBytesFile(filename: string, bytes: Uint8Array, mime: string): void {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
