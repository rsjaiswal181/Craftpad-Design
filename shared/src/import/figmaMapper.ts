import type {
  AxisAlign,
  ComponentDef,
  ConstraintAxis,
  DesignDocument,
  DesignNode,
  DesignPage,
  FailedAssetItem,
  ImportQualityReport,
  ImportWarning,
  NodeConstraints,
  NodeType,
  Paint,
  ShadowEffect,
  SizingMode,
  Stroke,
} from '../types.js';
import { createId } from '../ops.js';
import { validateDesignDocument } from '../validation.js';
import { parseSvgPathData } from './svgParser.js';

export interface FigmaColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export interface FigmaPaint {
  type: string;
  visible?: boolean;
  opacity?: number;
  color?: FigmaColor;
  gradientStops?: Array<{ color: FigmaColor; position: number }>;
  gradientHandlePositions?: Array<{ x: number; y: number }>;
  imageRef?: string;
}

export interface FigmaEffect {
  type: string;
  visible?: boolean;
  color?: FigmaColor;
  offset?: { x: number; y: number };
  radius?: number;
}

export interface FigmaNode {
  id: string;
  name?: string;
  type: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  rotation?: number;
  clipsContent?: boolean;
  cornerRadius?: number;
  rectangleCornerRadii?: [number, number, number, number];
  absoluteBoundingBox?: { x: number; y: number; width: number; height: number } | null;
  relativeTransform?: [[number, number, number], [number, number, number]];
  size?: { x: number; y: number };
  backgroundColor?: FigmaColor;
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  strokeDashes?: number[];
  effects?: FigmaEffect[];
  children?: FigmaNode[];
  characters?: string;
  style?: {
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: number;
    lineHeightPx?: number;
    letterSpacing?: number;
    textAlignHorizontal?: string;
    textDecoration?: string;
  };
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
  layoutWrap?: 'NO_WRAP' | 'WRAP';
  layoutPositioning?: 'AUTO' | 'ABSOLUTE';
  itemSpacing?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
  counterAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'BASELINE';
  layoutSizingHorizontal?: 'FIXED' | 'HUG' | 'FILL';
  layoutSizingVertical?: 'FIXED' | 'HUG' | 'FILL';
  constraints?: { horizontal?: string; vertical?: string };
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  componentId?: string;
  fillGeometry?: Array<{ path: string }>;
  reactions?: Array<{
    trigger?: { type?: string };
    action?: { type?: string; destinationId?: string | null; navigation?: string };
  }>;
  exportSettings?: unknown[];
}

export interface FigmaFileInput {
  name?: string;
  lastModified?: string;
  version?: string;
  document: FigmaNode;
  components?: Record<string, { name?: string; description?: string; componentSetId?: string }>;
  componentSets?: Record<string, { name?: string; description?: string }>;
  styles?: Record<string, { name?: string; styleType?: string }>;
}

export interface FigmaImportOptions {
  fileKey?: string;
  projectName?: string;
  source?: ImportQualityReport['source'];
  imageMap?: Record<string, string>;
}

/**
 * Extracts a Figma file key from either a raw file key or a Figma URL
 * (`figma.com/file/<key>/...`, `figma.com/design/<key>/...`, `figma.com/proto/<key>/...`).
 */
export function parseFigmaFileKey(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9]{10,64}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'figma.com' && host !== 'www.figma.com') return null;
    const segments = parsed.pathname.split('/').filter(Boolean);
    const kindIdx = segments.findIndex((s) => s === 'file' || s === 'design' || s === 'proto');
    if (kindIdx >= 0 && segments[kindIdx + 1] && /^[a-zA-Z0-9]{10,64}$/.test(segments[kindIdx + 1]!)) {
      return segments[kindIdx + 1]!;
    }
    return null;
  } catch {
    return null;
  }
}

export function figmaColorToHex(c?: FigmaColor, fallback = '#6366f1'): string {
  if (!c) return fallback;
  const r = Math.max(0, Math.min(255, Math.round((c.r ?? 0) * 255)));
  const g = Math.max(0, Math.min(255, Math.round((c.g ?? 0) * 255)));
  const b = Math.max(0, Math.min(255, Math.round((c.b ?? 0) * 255)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function mapConstraint(val?: string): ConstraintAxis {
  switch (val) {
    case 'MAX':
      return 'max';
    case 'CENTER':
      return 'center';
    case 'LEFT_RIGHT':
    case 'TOP_BOTTOM':
      return 'stretch';
    case 'SCALE':
      return 'scale';
    default:
      return 'min';
  }
}

function mapPrimaryAlign(val?: string): AxisAlign {
  switch (val) {
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'end';
    case 'SPACE_BETWEEN':
      return 'space-between';
    default:
      return 'start';
  }
}

function mapCounterAlign(val?: string): 'start' | 'center' | 'end' {
  switch (val) {
    case 'CENTER':
      return 'center';
    case 'MAX':
      return 'end';
    default:
      return 'start';
  }
}

function mapSizing(val?: string): SizingMode {
  if (val === 'HUG') return 'hug';
  if (val === 'FILL') return 'fill';
  return 'fixed';
}

/**
 * Converts an official Figma REST API file JSON tree (`GET /v1/files/:key`) into
 * native craftPadDesign nodes, components, pages, and an explicit ImportQualityReport.
 */
export function convertFigmaFileToDocument(
  raw: FigmaFileInput,
  options: FigmaImportOptions = {},
): { document: DesignDocument; report: ImportQualityReport } {
  const imageMap = options.imageMap ?? {};
  const warnings: ImportWarning[] = [];
  const failedAssets: FailedAssetItem[] = [];
  const nodes: Record<string, DesignNode> = {};
  const components: Record<string, ComponentDef> = {};
  const figmaIdToCraftId = new Map<string, string>();
  const componentFigmaToDefId = new Map<string, string>();

  let frameCount = 0;
  let componentCount = 0;
  let textCount = 0;
  let imageCount = 0;
  let preservedCount = 0;
  let unsupportedCount = 0;

  const projectName = options.projectName?.trim() || raw.name?.trim() || 'Imported Figma Design';
  const docRoot = raw.document;
  const rawPages = Array.isArray(docRoot?.children) && docRoot.children.length > 0
    ? docRoot.children.filter((c) => c.type === 'CANVAS')
    : [
        {
          id: '0:1',
          name: 'Page 1',
          type: 'CANVAS',
          children: Array.isArray(docRoot?.children) ? docRoot.children : [],
        } satisfies FigmaNode,
      ];

  const pendingReactions: Array<{ nodeId: string; reactions: NonNullable<FigmaNode['reactions']> }> = [];
  const pendingInstances: Array<{ nodeId: string; figmaCompId: string }> = [];

  const convertNode = (
    fn: FigmaNode,
    parentId: string | null,
    parentAbsBox: { x: number; y: number } | null,
    pageId: string,
    variantGroup?: string,
  ): string => {
    const id = createId('node');
    figmaIdToCraftId.set(fn.id, id);

    const bbox = fn.absoluteBoundingBox;
    const x = bbox ? bbox.x - (parentAbsBox?.x ?? 0) : (fn.relativeTransform?.[0]?.[2] ?? 0);
    const y = bbox ? bbox.y - (parentAbsBox?.y ?? 0) : (fn.relativeTransform?.[1]?.[2] ?? 0);
    const width = Math.max(2, bbox?.width ?? fn.size?.x ?? 120);
    const height = Math.max(2, bbox?.height ?? fn.size?.y ?? 60);
    const nodeAbsOrigin = bbox ? { x: bbox.x, y: bbox.y } : { x: (parentAbsBox?.x ?? 0) + x, y: (parentAbsBox?.y ?? 0) + y };

    let type: NodeType = 'rect';
    switch (fn.type) {
      case 'FRAME':
      case 'COMPONENT_SET':
        type = 'frame';
        frameCount += 1;
        break;
      case 'SECTION':
        type = 'section';
        frameCount += 1;
        break;
      case 'GROUP':
        type = 'group';
        break;
      case 'COMPONENT':
        type = 'component';
        componentCount += 1;
        break;
      case 'INSTANCE':
        type = 'instance';
        break;
      case 'ELLIPSE':
        type = 'ellipse';
        break;
      case 'LINE':
        type = 'line';
        break;
      case 'REGULAR_POLYGON':
        type = 'polygon';
        break;
      case 'STAR':
        type = 'star';
        break;
      case 'TEXT':
        type = 'text';
        textCount += 1;
        break;
      case 'VECTOR':
      case 'BOOLEAN_OPERATION':
        type = 'path';
        break;
      default:
        type = 'rect';
        if (fn.type !== 'RECTANGLE') {
          unsupportedCount += 1;
          warnings.push({
            code: 'FIGMA_NODE_FALLBACK',
            severity: 'info',
            nodeId: id,
            nodeName: fn.name,
            message: `Figma node type "${fn.type}" converted to editable rectangle fallback.`,
          });
        }
        break;
    }

    // Fills mapping (including IMAGE asset tracking + non-linear gradient fallback warnings)
    const fills: Paint[] = [];
    let resolvedImageUrl: string | undefined;
    for (const f of fn.fills ?? []) {
      if (f.visible === false) continue;
      if (f.type === 'SOLID' && f.color) {
        const a = (f.opacity ?? 1) * (f.color.a ?? 1);
        fills.push({
          type: 'solid',
          color: figmaColorToHex(f.color),
          opacity: Math.max(0, Math.min(1, a)),
          visible: true,
        });
        preservedCount += 1;
      } else if (f.type === 'GRADIENT_LINEAR' && f.gradientStops && f.gradientStops.length >= 2) {
        const s0 = f.gradientStops[0]!;
        const s1 = f.gradientStops[f.gradientStops.length - 1]!;
        let angle = 135;
        if (f.gradientHandlePositions && f.gradientHandlePositions.length >= 2) {
          const p0 = f.gradientHandlePositions[0]!;
          const p1 = f.gradientHandlePositions[1]!;
          angle = Math.round((Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180) / Math.PI + 90);
        }
        fills.push({
          type: 'linear-gradient',
          startColor: figmaColorToHex(s0.color),
          endColor: figmaColorToHex(s1.color),
          angle,
          opacity: f.opacity ?? 1,
          visible: true,
        });
        preservedCount += 2;
      } else if (f.type === 'IMAGE') {
        const assetKey = f.imageRef || fn.id;
        const resolved = imageMap[assetKey] || imageMap[fn.id];
        if (resolved) {
          resolvedImageUrl = resolved;
          type = 'image';
          imageCount += 1;
          preservedCount += 1;
        } else {
          type = 'image';
          imageCount += 1;
          failedAssets.push({
            assetId: assetKey,
            nodeId: id,
            nodeName: fn.name || 'Image Layer',
            reason: f.imageRef
              ? `Figma image fill "${f.imageRef}" has not been downloaded yet.`
              : 'Image render unavailable without API asset download.',
          });
        }
      } else {
        unsupportedCount += 1;
        warnings.push({
          code: 'FIGMA_FILL_UNSUPPORTED',
          severity: 'warning',
          nodeId: id,
          nodeName: fn.name,
          message: `Fill type "${f.type}" downgraded to solid fallback stop.`,
        });
        if (f.gradientStops && f.gradientStops.length > 0) {
          fills.push({
            type: 'solid',
            color: figmaColorToHex(f.gradientStops[0]!.color),
            opacity: f.opacity ?? 1,
            visible: true,
          });
        }
      }
    }

    // Strokes
    const strokes: Stroke[] = [];
    for (const s of fn.strokes ?? []) {
      if (s.visible === false || !s.color) continue;
      strokes.push({
        color: figmaColorToHex(s.color),
        width: Math.max(0.5, fn.strokeWeight ?? 1),
        opacity: (s.opacity ?? 1) * (s.color.a ?? 1),
        visible: true,
        ...(fn.strokeDashes && fn.strokeDashes.length > 0 ? { dash: fn.strokeDashes } : {}),
      });
      preservedCount += 1;
    }

    // Effects
    const effects: ShadowEffect[] = [];
    for (const eff of fn.effects ?? []) {
      if (eff.visible === false) continue;
      if (eff.type === 'DROP_SHADOW' && eff.color) {
        const a = Math.max(0, Math.min(1, eff.color.a ?? 0.25));
        const r = Math.round((eff.color.r ?? 0) * 255);
        const g = Math.round((eff.color.g ?? 0) * 255);
        const b = Math.round((eff.color.b ?? 0) * 255);
        effects.push({
          type: 'drop-shadow',
          color: `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`,
          offsetX: eff.offset?.x ?? 0,
          offsetY: eff.offset?.y ?? 8,
          blur: eff.radius ?? 16,
          visible: true,
        });
        preservedCount += 1;
      } else {
        unsupportedCount += 1;
        warnings.push({
          code: 'FIGMA_EFFECT_UNSUPPORTED',
          severity: 'info',
          nodeId: id,
          nodeName: fn.name,
          message: `Effect "${eff.type}" is not natively rendered in craftPadDesign and was preserved as metadata notice only.`,
        });
      }
    }

    const node: DesignNode = {
      id,
      type,
      name: fn.name?.trim() || type,
      parentId,
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
      width: Math.round(width * 100) / 100,
      height: Math.round(height * 100) / 100,
      rotation: fn.rotation ?? 0,
      opacity: fn.opacity ?? 1,
      visible: fn.visible !== false,
      locked: Boolean(fn.locked),
      fills,
      strokes,
      effects,
      sourceFigmaId: fn.id,
      ...(resolvedImageUrl ? { imageUrl: resolvedImageUrl } : {}),
    };

    if (typeof fn.cornerRadius === 'number') {
      node.cornerRadius = fn.cornerRadius;
      preservedCount += 1;
    } else if (Array.isArray(fn.rectangleCornerRadii)) {
      node.cornerRadius = fn.rectangleCornerRadii[0];
      preservedCount += 1;
      if (new Set(fn.rectangleCornerRadii).size > 1) {
        unsupportedCount += 1;
        warnings.push({
          code: 'FIGMA_UNIFORM_CORNER_RADIUS',
          severity: 'info',
          nodeId: id,
          nodeName: fn.name,
          message: 'Per-corner Figma radii collapsed to uniform cornerRadius.',
        });
      }
    }

    if (fn.clipsContent !== undefined) node.clipsContent = Boolean(fn.clipsContent);

    if (fn.layoutMode && fn.layoutMode !== 'NONE') {
      node.layoutMode = fn.layoutMode === 'HORIZONTAL' ? 'horizontal' : 'vertical';
      node.itemSpacing = fn.itemSpacing ?? 8;
      node.paddingTop = fn.paddingTop ?? 0;
      node.paddingRight = fn.paddingRight ?? 0;
      node.paddingBottom = fn.paddingBottom ?? 0;
      node.paddingLeft = fn.paddingLeft ?? 0;
      node.primaryAxisAlign = mapPrimaryAlign(fn.primaryAxisAlignItems);
      node.counterAxisAlign = mapCounterAlign(fn.counterAxisAlignItems);
      node.layoutWrap = fn.layoutWrap === 'WRAP' ? 'wrap' : 'nowrap';
      preservedCount += 6;
    }
    if (fn.layoutSizingHorizontal || fn.layoutSizingVertical) {
      node.sizingHorizontal = mapSizing(fn.layoutSizingHorizontal);
      node.sizingVertical = mapSizing(fn.layoutSizingVertical);
      preservedCount += 2;
    }
    if (fn.layoutPositioning === 'ABSOLUTE') node.layoutPositioning = 'absolute';
    if (fn.constraints) {
      const c: NodeConstraints = {
        horizontal: mapConstraint(fn.constraints.horizontal),
        vertical: mapConstraint(fn.constraints.vertical),
      };
      node.constraints = c;
      preservedCount += 1;
    }
    if (fn.minWidth !== undefined) node.minWidth = fn.minWidth;
    if (fn.maxWidth !== undefined) node.maxWidth = fn.maxWidth;
    if (fn.minHeight !== undefined) node.minHeight = fn.minHeight;
    if (fn.maxHeight !== undefined) node.maxHeight = fn.maxHeight;

    if (type === 'text') {
      node.characters = fn.characters ?? fn.name ?? 'Text';
      node.fontFamily = fn.style?.fontFamily || 'Inter, system-ui, sans-serif';
      node.fontSize = fn.style?.fontSize || 16;
      node.fontWeight = fn.style?.fontWeight || 500;
      node.lineHeight =
        fn.style?.lineHeightPx && node.fontSize
          ? Math.round((fn.style.lineHeightPx / node.fontSize) * 100) / 100
          : 1.4;
      node.letterSpacing = fn.style?.letterSpacing ?? 0;
      node.textAlign =
        fn.style?.textAlignHorizontal === 'CENTER'
          ? 'center'
          : fn.style?.textAlignHorizontal === 'RIGHT'
            ? 'right'
            : 'left';
      if (fn.style?.textDecoration === 'UNDERLINE') node.textDecoration = 'underline';
      else if (fn.style?.textDecoration === 'STRIKETHROUGH') node.textDecoration = 'line-through';
      preservedCount += 6;
    }

    if (type === 'path') {
      const firstPath = fn.fillGeometry?.[0]?.path;
      if (firstPath) {
        const parsed = parseSvgPathData(firstPath);
        node.points = parsed.points;
        node.closed = parsed.closed;
        preservedCount += 2;
      } else {
        node.points = [
          { x: 0, y: 0 },
          { x: node.width, y: 0 },
          { x: node.width, y: node.height },
          { x: 0, y: node.height },
        ];
        node.closed = true;
        unsupportedCount += 1;
        warnings.push({
          code: 'FIGMA_VECTOR_GEOMETRY_ABSENT',
          severity: 'warning',
          nodeId: id,
          nodeName: fn.name,
          message: 'Vector/Boolean node had no SVG geometry payload; bounding box polygon created.',
        });
      }
    }

    if (type === 'component') {
      const compId = createId('comp');
      const meta = raw.components?.[fn.id];
      const variantProps: Record<string, string> = {};
      if (variantGroup && fn.name) {
        for (const pair of fn.name.split(',')) {
          const [k, v] = pair.split('=').map((s) => s.trim());
          if (k && v) variantProps[k] = v;
        }
      }
      components[compId] = {
        id: compId,
        name: fn.name?.trim() || meta?.name || 'Component',
        ...(meta?.description ? { description: meta.description } : {}),
        masterNodeId: id,
        pageId,
        ...(variantGroup ? { variantGroup } : {}),
        ...(Object.keys(variantProps).length > 0 ? { variantProperties: variantProps } : {}),
      };
      node.componentId = compId;
      componentFigmaToDefId.set(fn.id, compId);
    }

    if (type === 'instance' && fn.componentId) {
      pendingInstances.push({ nodeId: id, figmaCompId: fn.componentId });
    }
    if (Array.isArray(fn.reactions) && fn.reactions.length > 0) {
      pendingReactions.push({ nodeId: id, reactions: fn.reactions });
    }

    if (Array.isArray(fn.children) && fn.children.length > 0) {
      const childVariantGroup = fn.type === 'COMPONENT_SET' ? fn.name || 'Variant' : variantGroup;
      node.children = fn.children.map((ch) =>
        convertNode(ch, id, nodeAbsOrigin, pageId, childVariantGroup),
      );
    } else if (type === 'frame' || type === 'group' || type === 'section' || type === 'component' || type === 'instance') {
      node.children = [];
    }

    nodes[id] = node;
    return id;
  };

  const pages: DesignPage[] = rawPages.map((pg, idx) => {
    const pageId = createId('page');
    const rootIds = (pg.children ?? []).map((child) => convertNode(child, null, null, pageId));
    return {
      id: pageId,
      name: pg.name?.trim() || `Page ${idx + 1}`,
      rootIds,
      backgroundColor: pg.backgroundColor ? figmaColorToHex(pg.backgroundColor, '#16161d') : '#16161d',
    };
  });

  // Resolve component instances & prototype reactions
  for (const inst of pendingInstances) {
    const node = nodes[inst.nodeId];
    const mapped = componentFigmaToDefId.get(inst.figmaCompId);
    if (node && mapped) {
      node.componentId = mapped;
      preservedCount += 1;
    } else if (node) {
      node.type = 'frame';
      warnings.push({
        code: 'FIGMA_EXTERNAL_COMPONENT_DETACHED',
        severity: 'warning',
        nodeId: node.id,
        nodeName: node.name,
        message: 'External library component could not be resolved locally and was detached into an editable frame.',
      });
    }
  }

  for (const item of pendingReactions) {
    const node = nodes[item.nodeId];
    if (!node) continue;
    const mapped = item.reactions
      .map((r, idx) => {
        const dest = r.action?.destinationId ? figmaIdToCraftId.get(r.action.destinationId) ?? null : null;
        if (!dest && r.action?.navigation !== 'BACK') return null;
        return {
          id: `int_${idx}`,
          trigger: r.trigger?.type === 'ON_HOVER' ? ('on-hover' as const) : ('on-click' as const),
          action: r.action?.navigation === 'BACK' ? ('back' as const) : ('navigate' as const),
          targetFrameId: dest,
          transition: 'dissolve' as const,
          durationMs: 220,
          easing: 'ease-out' as const,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    if (mapped.length > 0) {
      node.interactions = mapped;
      preservedCount += mapped.length;
    }
  }

  const report: ImportQualityReport = {
    source: options.source ?? 'figma-api',
    sourceName: options.fileKey ? `${projectName} (${options.fileKey})` : projectName,
    importedAt: new Date().toISOString(),
    pages: pages.length,
    frames: frameCount,
    layers: Object.keys(nodes).length,
    components: componentCount,
    textElements: textCount,
    images: imageCount,
    preservedProperties: preservedCount,
    unsupportedProperties: unsupportedCount,
    warnings,
    failedAssets,
  };

  return {
    document: {
      id: createId('proj'),
      name: projectName,
      version: 1,
      updatedAt: report.importedAt,
      activePageId: pages[0]?.id ?? 'page_1',
      pages,
      nodes,
      components,
      comments: [],
      importReport: report,
    },
    report,
  };
}

/**
 * Parses either a native `.craftpad` document, a `.craftpad.json` interchange bundle
 * produced by the Figma bridge plugin, or raw Figma REST API JSON.
 */
export function parseCraftpadInterchange(
  raw: unknown,
  options: FigmaImportOptions = {},
): { document: DesignDocument; report: ImportQualityReport } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  // Case 1: Explicit craftPad interchange envelope (`{ format: 'craftpad-interchange', ... }`)
  if (obj.format === 'craftpad-interchange') {
    const mergedImageMap: Record<string, string> = {
      ...(options.imageMap ?? {}),
      ...(obj.imageAssets && typeof obj.imageAssets === 'object'
        ? (obj.imageAssets as Record<string, string>)
        : {}),
    };
    if (obj.figmaFile && typeof obj.figmaFile === 'object') {
      return convertFigmaFileToDocument(obj.figmaFile as FigmaFileInput, {
        ...options,
        source: 'figma-plugin',
        imageMap: mergedImageMap,
      });
    }
    if (obj.document && typeof obj.document === 'object') {
      const check = validateDesignDocument(obj.document);
      if (check.ok) {
        const doc = check.document;
        const report: ImportQualityReport = doc.importReport ?? {
          source: 'figma-plugin',
          sourceName: doc.name,
          importedAt: new Date().toISOString(),
          pages: doc.pages.length,
          frames: Object.values(doc.nodes).filter((n) => n.type === 'frame' || n.type === 'section').length,
          layers: Object.keys(doc.nodes).length,
          components: Object.keys(doc.components).length,
          textElements: Object.values(doc.nodes).filter((n) => n.type === 'text').length,
          images: Object.values(doc.nodes).filter((n) => n.type === 'image').length,
          preservedProperties: Object.keys(doc.nodes).length * 4,
          unsupportedProperties: 0,
          warnings: [],
          failedAssets: [],
        };
        return { document: { ...doc, importReport: report }, report };
      }
    }
  }

  // Case 2: Native DesignDocument JSON
  const nativeCheck = validateDesignDocument(obj);
  if (nativeCheck.ok) {
    const doc = nativeCheck.document;
    const report: ImportQualityReport = doc.importReport ?? {
      source: 'craftpad-json',
      sourceName: doc.name,
      importedAt: new Date().toISOString(),
      pages: doc.pages.length,
      frames: Object.values(doc.nodes).filter((n) => n.type === 'frame' || n.type === 'section').length,
      layers: Object.keys(doc.nodes).length,
      components: Object.keys(doc.components).length,
      textElements: Object.values(doc.nodes).filter((n) => n.type === 'text').length,
      images: Object.values(doc.nodes).filter((n) => n.type === 'image').length,
      preservedProperties: Object.keys(doc.nodes).length * 4,
      unsupportedProperties: 0,
      warnings: [],
      failedAssets: [],
    };
    return { document: { ...doc, importReport: report }, report };
  }

  // Case 3: Raw Figma REST API file JSON (`{ document: { type: 'DOCUMENT', children: [...] } }`)
  if (
    obj.document &&
    typeof obj.document === 'object' &&
    (obj.document as Record<string, unknown>).type === 'DOCUMENT'
  ) {
    return convertFigmaFileToDocument(obj as unknown as FigmaFileInput, options);
  }

  return null;
}
