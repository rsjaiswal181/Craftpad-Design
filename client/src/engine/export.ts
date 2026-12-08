import type { DesignDocument, DesignNode } from '@craftpad/shared';
import { getAbsoluteBounds } from './geometry.js';

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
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
    const box = getAbsoluteBounds(doc.nodes, id);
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
    const strokeAttr = activeStroke
      ? `stroke="${escapeXml(activeStroke.color)}" stroke-width="${safeStrokeWidth}"`
      : '';

    const parts: string[] = [];
    if (node.type === 'text') {
      parts.push(
        `<text x="${x}" y="${y + (node.fontSize ?? 16)}" fill="${escapeXml(fillAttr === 'none' ? '#0f172a' : fillAttr)}" font-family="${escapeXml(node.fontFamily ?? 'Inter, sans-serif')}" font-size="${node.fontSize ?? 16}" font-weight="${node.fontWeight ?? 400}">${escapeXml(node.characters ?? '')}</text>`,
      );
    } else if (node.type === 'ellipse') {
      parts.push(
        `<ellipse cx="${x + node.width / 2}" cy="${y + node.height / 2}" rx="${node.width / 2}" ry="${node.height / 2}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'line') {
      parts.push(
        `<line x1="${x}" y1="${y}" x2="${x + node.width}" y2="${y + node.height}" ${strokeAttr || 'stroke="#94a3b8" stroke-width="2"'} opacity="${node.opacity}"/>`,
      );
    } else if (node.type === 'path' && node.points && node.points.length > 0) {
      const d = node.points
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${x + pt.x} ${y + pt.y}`)
        .join(' ');
      parts.push(
        `<path d="${d}${node.closed ? ' Z' : ''}" fill="${escapeXml(fillAttr)}" ${strokeAttr} opacity="${node.opacity}"/>`,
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

  const body = page.rootIds.map((id) => renderNodeSvg(id, 0, 0)).join('\n');
  const width = Math.max(1, Math.round(maxX - minX));
  const height = Math.max(1, Math.round(maxY - minY));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width}" height="${height}">
  <defs>${defs.join('\n')}</defs>
  ${body}
</svg>`;
}

export function exportNodeToCss(node: DesignNode): string {
  const lines: string[] = [
    `/* ${node.name} (${node.type}) */`,
    `width: ${Math.round(node.width)}px;`,
    `height: ${Math.round(node.height)}px;`,
  ];

  if (node.opacity < 1) {
    lines.push(`opacity: ${node.opacity};`);
  }
  if (node.cornerRadius) {
    lines.push(`border-radius: ${node.cornerRadius}px;`);
  }

  const fill = node.fills.find((f) => f.visible);
  if (fill) {
    if (fill.type === 'solid') {
      lines.push(node.type === 'text' ? `color: ${fill.color};` : `background: ${fill.color};`);
    } else {
      lines.push(
        `background: linear-gradient(${fill.angle}deg, ${fill.startColor}, ${fill.endColor});`,
      );
    }
  }

  const stroke = node.strokes.find((s) => s.visible);
  if (stroke) {
    lines.push(`border: ${stroke.width}px solid ${stroke.color};`);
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
    if (node.lineHeight) {
      lines.push(`line-height: ${node.lineHeight};`);
    }
  }

  if (node.layoutMode && node.layoutMode !== 'none') {
    lines.push(`display: flex;`);
    lines.push(`flex-direction: ${node.layoutMode === 'horizontal' ? 'row' : 'column'};`);
    lines.push(`gap: ${node.itemSpacing ?? 12}px;`);
  }

  return lines.join('\n');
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
