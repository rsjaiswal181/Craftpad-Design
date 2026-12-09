import type {
  CraftpadInterchangeBundle,
  CraftpadInterchangeWarning,
  PluginNodeLike,
  PluginPageLike,
} from './types';

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = i + 1 < bytes.length ? (bytes[i + 1] ?? 0) : 0;
    const c = i + 2 < bytes.length ? (bytes[i + 2] ?? 0) : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += chars[(triplet >> 18) & 63];
    out += chars[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triplet & 63] : '=';
  }
  return out;
}

function mapFontWeight(styleName: string | undefined): number {
  if (!styleName) return 400;
  const s = styleName.toLowerCase();
  if (s.includes('black')) return 900;
  if (s.includes('extrabold')) return 800;
  if (s.includes('bold')) return 700;
  if (s.includes('semibold') || s.includes('demibold')) return 600;
  if (s.includes('medium')) return 500;
  if (s.includes('light')) return 300;
  return 400;
}

export async function extractFigmaNodesToInterchange(options: {
  fileName: string;
  page: PluginPageLike;
  scope: 'selection' | 'page';
  includeImages?: boolean;
}): Promise<CraftpadInterchangeBundle> {
  const targets =
    options.scope === 'selection' && options.page.selection.length > 0
      ? options.page.selection
      : options.page.children;

  const warnings: CraftpadInterchangeWarning[] = [];
  const imageAssets: Record<string, string> = {};
  let nodesExported = 0;
  let imagesExported = 0;

  const convertNode = async (node: PluginNodeLike): Promise<Record<string, unknown>> => {
    nodesExported += 1;
    const bbox = node.absoluteBoundingBox ?? {
      x: node.x ?? 0,
      y: node.y ?? 0,
      width: node.width ?? 100,
      height: node.height ?? 100,
    };

    const fills: Array<Record<string, unknown>> = [];
    if (Array.isArray(node.fills)) {
      for (const f of node.fills) {
        if (f.visible === false) continue;
        if (f.type === 'SOLID' && f.color) {
          fills.push({
            type: 'SOLID',
            opacity: f.opacity ?? 1,
            color: { ...f.color, a: f.opacity ?? 1 },
          });
        } else if (f.type === 'GRADIENT_LINEAR' && f.gradientStops) {
          fills.push({
            type: 'GRADIENT_LINEAR',
            opacity: f.opacity ?? 1,
            gradientStops: f.gradientStops,
          });
        } else if (f.type === 'IMAGE') {
          fills.push({
            type: 'IMAGE',
            imageRef: f.imageHash || node.id,
          });
          if (options.includeImages !== false && typeof node.exportAsync === 'function') {
            try {
              const pngBytes = await node.exportAsync({
                format: 'PNG',
                constraint: { type: 'SCALE', value: 2 },
              });
              if (pngBytes.byteLength <= 1_200_000) {
                imageAssets[f.imageHash || node.id] = `data:image/png;base64,${bytesToBase64(pngBytes)}`;
                imagesExported += 1;
              } else {
                warnings.push({
                  code: 'ASSET_TOO_LARGE',
                  nodeId: node.id,
                  nodeName: node.name,
                  message: 'Image asset exceeded 1.2 MB export limit and was skipped.',
                });
              }
            } catch {
              warnings.push({
                code: 'ASSET_EXPORT_FAILED',
                nodeId: node.id,
                nodeName: node.name,
                message: 'Could not extract embedded image asset via exportAsync.',
              });
            }
          }
        } else {
          fills.push({ type: f.type, opacity: f.opacity ?? 1, gradientStops: f.gradientStops });
          warnings.push({
            code: 'FILL_DOWNGRADED',
            nodeId: node.id,
            nodeName: node.name,
            message: `Fill type "${f.type}" may be simplified on import.`,
          });
        }
      }
    }

    const strokes = Array.isArray(node.strokes)
      ? node.strokes
          .filter((s) => s.visible !== false && s.color)
          .map((s) => ({
            type: 'SOLID',
            color: { ...s.color!, a: s.opacity ?? 1 },
            opacity: s.opacity ?? 1,
          }))
      : [];

    const effects = Array.isArray(node.effects)
      ? node.effects.map((e) => {
          if (e.type !== 'DROP_SHADOW') {
            warnings.push({
              code: 'EFFECT_NOTICE',
              nodeId: node.id,
              nodeName: node.name,
              message: `Effect "${e.type}" is exported for reference; craftPadDesign natively renders DROP_SHADOW.`,
            });
          }
          return {
            type: e.type,
            visible: e.visible !== false,
            color: e.color,
            offset: e.offset,
            radius: e.radius,
          };
        })
      : [];

    const out: Record<string, unknown> = {
      id: node.id,
      name: node.name,
      type: node.type,
      visible: node.visible !== false,
      locked: Boolean(node.locked),
      opacity: node.opacity ?? 1,
      rotation: node.rotation ?? 0,
      absoluteBoundingBox: bbox,
      fills,
      strokes,
      strokeWeight: typeof node.strokeWeight === 'number' ? node.strokeWeight : 1,
      ...(Array.isArray(node.dashPattern) && node.dashPattern.length > 0 ? { strokeDashes: node.dashPattern } : {}),
      effects,
    };

    if (typeof node.cornerRadius === 'number') out.cornerRadius = node.cornerRadius;
    if (node.clipsContent !== undefined) out.clipsContent = node.clipsContent;
    if (node.layoutMode && node.layoutMode !== 'NONE') {
      out.layoutMode = node.layoutMode;
      out.layoutWrap = node.layoutWrap ?? 'NO_WRAP';
      out.itemSpacing = node.itemSpacing ?? 8;
      out.paddingTop = node.paddingTop ?? 0;
      out.paddingRight = node.paddingRight ?? 0;
      out.paddingBottom = node.paddingBottom ?? 0;
      out.paddingLeft = node.paddingLeft ?? 0;
      out.primaryAxisAlignItems = node.primaryAxisAlignItems ?? 'MIN';
      out.counterAxisAlignItems = node.counterAxisAlignItems ?? 'MIN';
    }
    if (node.layoutSizingHorizontal) out.layoutSizingHorizontal = node.layoutSizingHorizontal;
    if (node.layoutSizingVertical) out.layoutSizingVertical = node.layoutSizingVertical;
    if (node.layoutPositioning === 'ABSOLUTE') out.layoutPositioning = 'ABSOLUTE';
    if (node.constraints) out.constraints = node.constraints;
    if (node.type === 'INSTANCE' && node.mainComponent?.id) {
      out.componentId = node.mainComponent.id;
    }

    if (node.type === 'TEXT') {
      const fn = typeof node.fontName === 'object' && node.fontName ? node.fontName : undefined;
      const fs = typeof node.fontSize === 'number' ? node.fontSize : 16;
      const lh =
        typeof node.lineHeight === 'object' && node.lineHeight && typeof node.lineHeight.value === 'number'
          ? node.lineHeight.value
          : fs * 1.4;
      const ls =
        typeof node.letterSpacing === 'object' && node.letterSpacing && typeof node.letterSpacing.value === 'number'
          ? node.letterSpacing.value
          : 0;
      out.characters = node.characters ?? '';
      out.style = {
        fontFamily: fn?.family ?? 'Inter',
        fontSize: fs,
        fontWeight: mapFontWeight(fn?.style),
        lineHeightPx: lh,
        letterSpacing: ls,
        textAlignHorizontal: node.textAlignHorizontal ?? 'LEFT',
      };
    }

    if ((node.type === 'VECTOR' || node.type === 'BOOLEAN_OPERATION') && Array.isArray(node.fillPaths)) {
      out.fillGeometry = node.fillPaths.map((fp) => ({ path: fp.data }));
    }

    if (Array.isArray(node.children)) {
      out.children = await Promise.all(node.children.map((ch) => convertNode(ch)));
    }

    return out;
  };

  const exportedChildren = await Promise.all(targets.map((n) => convertNode(n)));

  return {
    format: 'craftpad-interchange',
    version: '1.2',
    exportedAt: new Date().toISOString(),
    source: 'figma-plugin',
    figmaFile: {
      name: options.fileName || options.page.name || 'Figma Export',
      document: {
        id: '0:0',
        type: 'DOCUMENT',
        children: [
          {
            id: options.page.id,
            name: options.page.name,
            type: 'CANVAS',
            children: exportedChildren,
          },
        ],
      },
    },
    imageAssets,
    stats: {
      nodesExported,
      imagesExported,
      warningsCount: warnings.length,
    },
    warnings,
  };
}
