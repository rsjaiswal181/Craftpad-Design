import {
  createId,
  parseCraftpadInterchange,
  parseSvgToDocument,
  sanitizeImageDataUrl,
  type DesignDocument,
  type DesignNode,
} from '@craftpad/shared';

export interface ParsedClipboardResult {
  kind: 'editable-subtrees' | 'raster-image' | 'text' | 'empty';
  subtrees: Array<{ rootId: string; nodes: DesignNode[] }>;
  notice?: string;
  isWarning?: boolean;
}

function collectSubtreeNodes(
  doc: DesignDocument,
  rootId: string,
  offsetX: number,
  offsetY: number,
  isTopRoot: boolean,
): DesignNode[] {
  const src = doc.nodes[rootId];
  if (!src) return [];
  const clone: DesignNode = {
    ...src,
    ...(isTopRoot ? { x: offsetX, y: offsetY, parentId: null } : {}),
  };
  const out: DesignNode[] = [clone];
  for (const cid of src.children ?? []) {
    out.push(...collectSubtreeNodes(doc, cid, 0, 0, false));
  }
  return out;
}

function docRootsToSubtrees(
  doc: DesignDocument,
  baseX: number,
  baseY: number,
): Array<{ rootId: string; nodes: DesignNode[] }> {
  const page = doc.pages[0];
  if (!page) return [];
  const result: Array<{ rootId: string; nodes: DesignNode[] }> = [];
  let cursorX = baseX;
  for (const rid of page.rootIds) {
    const root = doc.nodes[rid];
    if (!root) continue;
    const nodes = collectSubtreeNodes(doc, rid, cursorX, baseY, true);
    if (nodes.length > 0) {
      result.push({ rootId: rid, nodes });
      cursorX += Math.max(40, root.width + 24);
    }
  }
  return result;
}

/**
 * Pure parser for Figma / browser clipboard strings (`text/html`, `text/plain`, `imageUrl`).
 * Supports:
 * 1. Figma clipboard markers (`data-metadata="<!--(figmeta)...-->"` or inline `<svg>`)
 * 2. Raw `<svg ...>` markup
 * 3. `.craftpad.json` / Figma JSON interchange payloads
 * 4. Raster image fallback with an explicit non-editable warning notice
 */
export function parseClipboardStrings(
  input: {
    html?: string;
    text?: string;
    imageDataUrl?: string;
    imageWidth?: number;
    imageHeight?: number;
  },
  origin: { x: number; y: number } = { x: 120, y: 120 },
): ParsedClipboardResult {
  const html = (input.html ?? '').trim();
  const text = (input.text ?? '').trim();
  const hasFigmaMeta = /figmeta|figma\.com|data-buffer=/i.test(html);

  // 1. Check for inline SVG inside HTML (Figma HTML copy includes <svg> alongside metadata) or plain SVG
  const htmlSvgMatch = /<svg\b[\s\S]*?<\/svg>/i.exec(html);
  const plainSvgMatch = /<svg\b[\s\S]*?<\/svg>/i.exec(text);
  const svgSnippet = htmlSvgMatch?.[0] ?? plainSvgMatch?.[0];

  if (svgSnippet) {
    const { document, report } = parseSvgToDocument(svgSnippet, {
      projectName: hasFigmaMeta ? 'Figma Clipboard' : 'Pasted SVG',
      sourceName: 'clipboard.svg',
    });
    const subtrees = docRootsToSubtrees(document, origin.x, origin.y);
    if (subtrees.length > 0) {
      const warnSuffix =
        report.warnings.length > 0 ? ` (${report.warnings.length} conversion note${report.warnings.length > 1 ? 's' : ''})` : '';
      return {
        kind: 'editable-subtrees',
        subtrees,
        notice: `${hasFigmaMeta ? 'Figma vector' : 'SVG'} pasted as ${report.layers} editable layer(s)${warnSuffix}.`,
        isWarning: report.warnings.length > 0,
      };
    }
  }

  // 2. Check for structured JSON (.craftpad.json / DesignDocument / Figma REST node JSON)
  if (text.startsWith('{')) {
    try {
      const parsedJson = JSON.parse(text) as unknown;
      const converted = parseCraftpadInterchange(parsedJson, {
        source: 'clipboard',
      });
      if (converted) {
        const subtrees = docRootsToSubtrees(converted.document, origin.x, origin.y);
        if (subtrees.length > 0) {
          return {
            kind: 'editable-subtrees',
            subtrees,
            notice: `Pasted ${converted.report.layers} editable layer(s) from interchange JSON.`,
            isWarning: converted.report.warnings.length > 0,
          };
        }
      }
    } catch {
      // Fall through to plain text / image check
    }
  }

  // 3. Figma metadata present in HTML without SVG vector payload -> check raster fallback or warn honestly
  if (input.imageDataUrl) {
    const safeUrl = sanitizeImageDataUrl(input.imageDataUrl);
    if (safeUrl) {
      const id = createId('clip_img');
      const node: DesignNode = {
        id,
        type: 'image',
        name: hasFigmaMeta ? 'Figma Pasted Raster' : 'Clipboard Image',
        parentId: null,
        x: origin.x,
        y: origin.y,
        width: Math.max(40, Math.min(1200, input.imageWidth ?? 360)),
        height: Math.max(40, Math.min(900, input.imageHeight ?? 240)),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [],
        effects: [],
        imageUrl: safeUrl,
      };
      return {
        kind: 'raster-image',
        subtrees: [{ rootId: id, nodes: [node] }],
        notice:
          'Clipboard contained a raster image only (layers are not individually editable). Use Figma "Copy as SVG" or the craftPad Bridge Plugin for editable layers.',
        isWarning: true,
      };
    }
  }

  // 4. Plain text fallback (non-empty single/multi-line string)
  if (text.length > 0 && text.length <= 2000) {
    const id = createId('clip_txt');
    const lines = text.split('\n');
    const maxLen = Math.max(...lines.map((l) => l.length), 8);
    const node: DesignNode = {
      id,
      type: 'text',
      name: text.slice(0, 28),
      parentId: null,
      x: origin.x,
      y: origin.y,
      width: Math.min(640, Math.max(120, Math.round(maxLen * 9))),
      height: Math.min(480, Math.max(28, lines.length * 24)),
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      fills: [{ type: 'solid', color: '#f8fafc', opacity: 1, visible: true }],
      strokes: [],
      effects: [],
      characters: text,
      fontSize: 16,
      fontWeight: 500,
    };
    return {
      kind: 'text',
      subtrees: [{ rootId: id, nodes: [node] }],
      notice: hasFigmaMeta
        ? 'Figma binary clipboard cannot be decoded directly by browser sandbox; plain text pasted. Use "Copy as SVG" or craftPad Bridge Plugin for full layers.'
        : 'Text pasted onto canvas.',
      isWarning: hasFigmaMeta,
    };
  }

  return { kind: 'empty', subtrees: [] };
}

export async function readClipboardDataEvent(
  dt: DataTransfer | null,
  origin: { x: number; y: number },
): Promise<ParsedClipboardResult> {
  if (!dt) return { kind: 'empty', subtrees: [] };
  const html = dt.getData('text/html');
  const text = dt.getData('text/plain');

  let imageDataUrl: string | undefined;
  let imageWidth: number | undefined;
  let imageHeight: number | undefined;

  if (!/<svg\b/i.test(html) && !/<svg\b/i.test(text) && !text.trim().startsWith('{')) {
    const imgItem = Array.from(dt.items ?? []).find((it) => it.type.startsWith('image/'));
    const file = imgItem?.getAsFile();
    if (file && file.size <= 1_500_000) {
      imageDataUrl = await new Promise<string | undefined>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
        reader.onerror = () => resolve(undefined);
        reader.readAsDataURL(file);
      });
      if (imageDataUrl) {
        const dims = await new Promise<{ w: number; h: number }>((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth || 360, h: img.naturalHeight || 240 });
          img.onerror = () => resolve({ w: 360, h: 240 });
          img.src = imageDataUrl!;
        });
        imageWidth = dims.w;
        imageHeight = dims.h;
      }
    }
  }

  return parseClipboardStrings({ html, text, imageDataUrl, imageWidth, imageHeight }, origin);
}
