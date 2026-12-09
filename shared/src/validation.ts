import type {
  CodeConnectFramework,
  CodeConnectMapping,
  ComponentDef,
  ComponentPropDef,
  DesignComment,
  DesignDocument,
  DesignGuide,
  DesignNode,
  DesignOperation,
  DesignPage,
  DesignStyle,
  DesignVariable,
  ImportQualityReport,
  LayoutGrid,
  NodeType,
  Paint,
  PathPoint,
  ShadowEffect,
  Stroke,
  StyleKind,
  VariableBindings,
  VariableCollection,
  VariableType,
  VariableValue,
} from './types.js';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGB_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{1,2000000}$/;

const VALID_NODE_TYPES = new Set<NodeType>([
  'frame',
  'section',
  'rect',
  'ellipse',
  'line',
  'arrow',
  'polygon',
  'star',
  'image',
  'text',
  'path',
  'group',
  'component',
  'instance',
]);

export function sanitizeImageDataUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return SAFE_IMAGE_DATA_URL_RE.test(value) ? value : undefined;
}

function sanitizeLayoutGrids(raw: unknown): LayoutGrid[] {
  if (!Array.isArray(raw)) return [];
  const grids: LayoutGrid[] = [];
  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const g = item as Record<string, unknown>;
    grids.push({
      pattern: g.pattern === 'rows' ? 'rows' : g.pattern === 'grid' ? 'grid' : 'columns',
      count: Math.max(1, Math.min(24, Math.round(finiteNumber(g.count, 12)))),
      gutter: Math.max(0, Math.min(200, finiteNumber(g.gutter, 16))),
      margin: Math.max(0, Math.min(400, finiteNumber(g.margin, 24))),
      color: sanitizeColor(g.color, 'rgba(99, 102, 241, 0.16)'),
      visible: g.visible !== false,
    });
  }
  return grids;
}

function sanitizeEffectsList(raw: unknown): ShadowEffect[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 4)
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => ({
      type: 'drop-shadow' as const,
      color: sanitizeColor(e.color, 'rgba(15, 23, 42, 0.25)'),
      offsetX: finiteNumber(e.offsetX, 0),
      offsetY: finiteNumber(e.offsetY, 12),
      blur: Math.max(0, Math.min(200, finiteNumber(e.blur, 24))),
      visible: e.visible !== false,
    }));
}

const VALID_BINDING_FIELDS = new Set<keyof VariableBindings>([
  'fillColor',
  'strokeColor',
  'characters',
  'visible',
  'cornerRadius',
  'opacity',
]);

function sanitizeVariableBindings(raw: unknown): VariableBindings | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: VariableBindings = {};
  let hasAny = false;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_BINDING_FIELDS.has(k as keyof VariableBindings) && isSafeIdentifier(v)) {
      out[k as keyof VariableBindings] = v;
      hasAny = true;
    }
  }
  return hasAny ? out : undefined;
}

function sanitizeComponentPropValues(raw: unknown): Record<string, boolean | string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, boolean | string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 40)) {
    if (!isSafeIdentifier(k)) continue;
    if (typeof v === 'boolean') {
      out[k] = v;
      count++;
    } else if (typeof v === 'string') {
      out[k] = v.slice(0, 500);
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeComponentProps(raw: unknown): ComponentPropDef[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const props: ComponentPropDef[] = [];
  for (const item of raw.slice(0, 32)) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    if (!isSafeIdentifier(p.id)) continue;
    const propType = p.type === 'boolean' ? 'boolean' : 'text';
    props.push({
      id: p.id,
      name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 60) : 'Property',
      type: propType,
      defaultValue:
        propType === 'boolean'
          ? Boolean(p.defaultValue)
          : typeof p.defaultValue === 'string'
            ? p.defaultValue.slice(0, 500)
            : '',
      ...(isSafeIdentifier(p.targetNodeId) ? { targetNodeId: p.targetNodeId } : {}),
    });
  }
  return props.length > 0 ? props : [];
}

function sanitizeVariantProperties(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 12)) {
    if (typeof k === 'string' && k.trim() && typeof v === 'string' && v.trim()) {
      out[k.trim().slice(0, 40)] = v.trim().slice(0, 60);
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeStyle(raw: unknown): DesignStyle | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(s.id)) return null;
  const kind: StyleKind =
    s.kind === 'color' || s.kind === 'text' || s.kind === 'effect' || s.kind === 'grid'
      ? s.kind
      : 'color';
  const style: DesignStyle = {
    id: s.id,
    name: typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 80) : 'Style',
    kind,
  };
  if (kind === 'color') {
    const paint = sanitizePaint(s.paint);
    if (!paint) return null;
    style.paint = paint;
  } else if (kind === 'text' && s.text && typeof s.text === 'object') {
    const t = s.text as Record<string, unknown>;
    style.text = {
      fontFamily:
        typeof t.fontFamily === 'string' && t.fontFamily.trim()
          ? t.fontFamily.replace(/[<>;{}]/g, '').slice(0, 120)
          : 'Inter, system-ui, sans-serif',
      fontSize: Math.max(4, Math.min(400, finiteNumber(t.fontSize, 16))),
      fontWeight: Math.max(100, Math.min(900, finiteNumber(t.fontWeight, 500))),
      lineHeight: Math.max(0.8, Math.min(4, finiteNumber(t.lineHeight, 1.4))),
      letterSpacing: Math.max(-10, Math.min(40, finiteNumber(t.letterSpacing, 0))),
    };
  } else if (kind === 'effect') {
    style.effects = sanitizeEffectsList(s.effects);
  } else if (kind === 'grid') {
    style.grids = sanitizeLayoutGrids(s.grids);
  } else {
    return null;
  }
  return style;
}

function sanitizeCollection(raw: unknown): VariableCollection | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const c = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(c.id) || !Array.isArray(c.modes)) return null;
  const modes = c.modes
    .slice(0, 8)
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .filter((m) => isSafeIdentifier(m.id))
    .map((m) => ({
      id: m.id as string,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 40) : 'Mode',
    }));
  if (modes.length === 0) return null;
  const activeModeId =
    isSafeIdentifier(c.activeModeId) && modes.some((m) => m.id === c.activeModeId)
      ? c.activeModeId
      : modes[0].id;
  return {
    id: c.id,
    name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 60) : 'Theme',
    modes,
    activeModeId,
  };
}

const VALID_VAR_TYPES = new Set<VariableType>([
  'color',
  'number',
  'string',
  'boolean',
  'spacing',
  'radius',
  'shadow',
  'typography',
]);

const VALID_CODE_FRAMEWORKS = new Set<CodeConnectFramework>([
  'react',
  'react-ts',
  'nextjs',
  'react-native',
  'react-native-ts',
  'vue',
  'flutter',
  'swiftui',
  'html-css',
]);

function sanitizeVariable(raw: unknown): DesignVariable | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(v.id) || !isSafeIdentifier(v.collectionId)) return null;
  const varType: VariableType =
    typeof v.type === 'string' && VALID_VAR_TYPES.has(v.type as VariableType)
      ? (v.type as VariableType)
      : 'color';
  const valuesByMode: Record<string, VariableValue> = {};
  if (v.valuesByMode && typeof v.valuesByMode === 'object' && !Array.isArray(v.valuesByMode)) {
    for (const [modeId, val] of Object.entries(v.valuesByMode as Record<string, unknown>).slice(0, 8)) {
      if (!isSafeIdentifier(modeId)) continue;
      if (varType === 'color') valuesByMode[modeId] = sanitizeColor(val, '#6366f1');
      else if (varType === 'number' || varType === 'spacing' || varType === 'radius') {
        valuesByMode[modeId] = finiteNumber(val, 0);
      } else if (varType === 'boolean') valuesByMode[modeId] = Boolean(val);
      else valuesByMode[modeId] = typeof val === 'string' ? val.slice(0, 500) : String(val ?? '');
    }
  }
  return {
    id: v.id,
    collectionId: v.collectionId,
    name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 60) : 'token',
    type: varType,
    valuesByMode,
    ...(isSafeIdentifier(v.aliasOfVarId) && v.aliasOfVarId !== v.id
      ? { aliasOfVarId: v.aliasOfVarId }
      : {}),
  };
}

function sanitizeCodeMapping(raw: unknown): CodeConnectMapping | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(m.id) || !isSafeIdentifier(m.componentId)) return null;
  const codeName =
    typeof m.codeName === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(m.codeName.trim())
      ? m.codeName.trim().slice(0, 80)
      : '';
  const importPath =
    typeof m.importPath === 'string' && m.importPath.trim() && !/['"\r\n<>]/.test(m.importPath)
      ? m.importPath.trim().slice(0, 200)
      : '';
  if (!codeName || !importPath) return null;
  const framework: CodeConnectFramework =
    typeof m.framework === 'string' && VALID_CODE_FRAMEWORKS.has(m.framework as CodeConnectFramework)
      ? (m.framework as CodeConnectFramework)
      : 'react-ts';

  const propMap: Record<string, string> = {};
  if (m.propMap && typeof m.propMap === 'object' && !Array.isArray(m.propMap)) {
    for (const [k, v] of Object.entries(m.propMap as Record<string, unknown>).slice(0, 24)) {
      if (typeof k === 'string' && typeof v === 'string' && k.trim() && /^[A-Za-z_][A-Za-z0-9_]*$/.test(v.trim())) {
        propMap[k.trim().slice(0, 60)] = v.trim().slice(0, 60);
      }
    }
  }

  const variantMap: Record<string, Record<string, string>> = {};
  if (m.variantMap && typeof m.variantMap === 'object' && !Array.isArray(m.variantMap)) {
    for (const [k, row] of Object.entries(m.variantMap as Record<string, unknown>).slice(0, 16)) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const outRow: Record<string, string> = {};
      for (const [vk, vv] of Object.entries(row as Record<string, unknown>).slice(0, 16)) {
        if (typeof vk === 'string' && typeof vv === 'string' && vk.trim() && vv.trim()) {
          outRow[vk.trim().slice(0, 40)] = vv.trim().slice(0, 60);
        }
      }
      if (Object.keys(outRow).length > 0) variantMap[k.trim().slice(0, 40)] = outRow;
    }
  }

  return {
    id: m.id,
    componentId: m.componentId,
    codeName,
    importPath,
    framework,
    propMap,
    variantMap,
  };
}

function sanitizeComponentEntry(key: string, val: unknown): ComponentDef | null {
  if (!isSafeIdentifier(key) || !val || typeof val !== 'object') return null;
  const comp = val as Record<string, unknown>;
  if (
    !isSafeIdentifier(comp.id) ||
    comp.id !== key ||
    !isSafeIdentifier(comp.masterNodeId) ||
    !isSafeIdentifier(comp.pageId)
  ) {
    return null;
  }
  const variantProperties = sanitizeVariantProperties(comp.variantProperties);
  const props = sanitizeComponentProps(comp.props);
  return {
    id: comp.id,
    name: typeof comp.name === 'string' && comp.name.trim() ? comp.name.slice(0, 80) : 'Component',
    ...(typeof comp.description === 'string' && comp.description.trim()
      ? { description: comp.description.slice(0, 400) }
      : {}),
    masterNodeId: comp.masterNodeId,
    pageId: comp.pageId,
    ...(typeof comp.variantGroup === 'string' && comp.variantGroup.trim()
      ? { variantGroup: comp.variantGroup.trim().slice(0, 80) }
      : {}),
    ...(variantProperties ? { variantProperties } : {}),
    ...(props ? { props } : {}),
    ...(comp.publishedToLibrary !== undefined ? { publishedToLibrary: Boolean(comp.publishedToLibrary) } : {}),
  };
}

export const MAX_DOCUMENT_NODES = 5000;
export const MAX_DOCUMENT_PAGES = 100;

export function isSafeIdentifier(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export function sanitizeColor(value: unknown, fallback = '#6366f1'): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed) || RGB_COLOR_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function stripUnsafeKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = stripUnsafeKeys(v);
    }
    return out as T;
  }
  return input;
}

function finiteNumber(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function sanitizePaint(raw: unknown): Paint | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  const opacity = Math.max(0, Math.min(1, finiteNumber(p.opacity, 1)));
  const visible = p.visible !== false;
  if (p.type === 'linear-gradient') {
    return {
      type: 'linear-gradient',
      startColor: sanitizeColor(p.startColor, '#6366f1'),
      endColor: sanitizeColor(p.endColor, '#06b6d4'),
      angle: finiteNumber(p.angle, 135),
      opacity,
      visible,
    };
  }
  return {
    type: 'solid',
    color: sanitizeColor(p.color, '#6366f1'),
    opacity,
    visible,
  };
}

function sanitizePathPoints(raw: unknown): PathPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 2000)
    .filter((pt): pt is Record<string, unknown> => Boolean(pt && typeof pt === 'object'))
    .map((pt) => {
      const out: PathPoint = { x: finiteNumber(pt.x, 0), y: finiteNumber(pt.y, 0) };
      if (typeof pt.cp1x === 'number' && Number.isFinite(pt.cp1x)) out.cp1x = pt.cp1x;
      if (typeof pt.cp1y === 'number' && Number.isFinite(pt.cp1y)) out.cp1y = pt.cp1y;
      if (typeof pt.cp2x === 'number' && Number.isFinite(pt.cp2x)) out.cp2x = pt.cp2x;
      if (typeof pt.cp2y === 'number' && Number.isFinite(pt.cp2y)) out.cp2y = pt.cp2y;
      return out;
    });
}

function sanitizeGuides(raw: unknown): DesignGuide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 100)
    .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
    .map((g, idx) => ({
      id: isSafeIdentifier(g.id) ? g.id : `guide_${idx}`,
      orientation: g.orientation === 'horizontal' ? ('horizontal' as const) : ('vertical' as const),
      position: finiteNumber(g.position, 0),
    }));
}

function sanitizeStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  return {
    color: sanitizeColor(s.color, '#94a3b8'),
    width: Math.max(0, Math.min(64, finiteNumber(s.width, 1))),
    opacity: Math.max(0, Math.min(1, finiteNumber(s.opacity, 1))),
    visible: s.visible !== false,
    ...(Array.isArray(s.dash)
      ? { dash: s.dash.slice(0, 8).map((n) => Math.max(0, finiteNumber(n, 4))) }
      : {}),
  };
}

export function sanitizeNodePatch(raw: unknown): Partial<DesignNode> {
  if (!raw || typeof raw !== 'object') return {};
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  const patch: Partial<DesignNode> = {};

  if (typeof src.name === 'string') patch.name = src.name.slice(0, 120);
  if (typeof src.x === 'number' && Number.isFinite(src.x)) patch.x = src.x;
  if (typeof src.y === 'number' && Number.isFinite(src.y)) patch.y = src.y;
  if (typeof src.width === 'number' && Number.isFinite(src.width)) {
    patch.width = Math.max(-50000, Math.min(50000, src.width));
  }
  if (typeof src.height === 'number' && Number.isFinite(src.height)) {
    patch.height = Math.max(-50000, Math.min(50000, src.height));
  }
  if (typeof src.rotation === 'number' && Number.isFinite(src.rotation)) patch.rotation = src.rotation;
  if (typeof src.opacity === 'number' && Number.isFinite(src.opacity)) {
    patch.opacity = Math.max(0, Math.min(1, src.opacity));
  }
  if (typeof src.visible === 'boolean') patch.visible = src.visible;
  if (typeof src.locked === 'boolean') patch.locked = src.locked;
  if (typeof src.cornerRadius === 'number' && Number.isFinite(src.cornerRadius)) {
    patch.cornerRadius = Math.max(0, Math.min(2000, src.cornerRadius));
  }
  if (typeof src.clipsContent === 'boolean') patch.clipsContent = src.clipsContent;
  if (typeof src.flipX === 'boolean') patch.flipX = src.flipX;
  if (typeof src.flipY === 'boolean') patch.flipY = src.flipY;
  if (typeof src.sides === 'number' && Number.isFinite(src.sides)) {
    patch.sides = Math.max(3, Math.min(12, Math.round(src.sides)));
  }
  if (typeof src.innerRadiusRatio === 'number' && Number.isFinite(src.innerRadiusRatio)) {
    patch.innerRadiusRatio = Math.max(0.15, Math.min(0.85, src.innerRadiusRatio));
  }
  const safeImg = sanitizeImageDataUrl(src.imageUrl);
  if (safeImg) patch.imageUrl = safeImg;
  if (src.crop && typeof src.crop === 'object' && !Array.isArray(src.crop)) {
    const cr = src.crop as Record<string, unknown>;
    const cx = Math.max(0, Math.min(0.95, finiteNumber(cr.x, 0)));
    const cy = Math.max(0, Math.min(0.95, finiteNumber(cr.y, 0)));
    const cw = Math.max(0.05, Math.min(1 - cx, finiteNumber(cr.width, 1)));
    const ch = Math.max(0.05, Math.min(1 - cy, finiteNumber(cr.height, 1)));
    patch.crop = { x: cx, y: cy, width: cw, height: ch };
  }
  if (
    src.layoutMode === 'none' ||
    src.layoutMode === 'horizontal' ||
    src.layoutMode === 'vertical' ||
    src.layoutMode === 'grid'
  ) {
    patch.layoutMode = src.layoutMode;
  }
  if (src.layoutWrap === 'nowrap' || src.layoutWrap === 'wrap') {
    patch.layoutWrap = src.layoutWrap;
  }
  if (typeof src.gridColumns === 'number' && Number.isFinite(src.gridColumns)) {
    patch.gridColumns = Math.max(1, Math.min(12, Math.round(src.gridColumns)));
  }
  if (typeof src.gridColumnGap === 'number' && Number.isFinite(src.gridColumnGap)) {
    patch.gridColumnGap = Math.max(0, Math.min(500, src.gridColumnGap));
  }
  if (src.layoutPositioning === 'auto' || src.layoutPositioning === 'absolute') {
    patch.layoutPositioning = src.layoutPositioning;
  }
  if (typeof src.minWidth === 'number' && Number.isFinite(src.minWidth)) {
    patch.minWidth = Math.max(1, Math.min(50000, src.minWidth));
  }
  if (typeof src.maxWidth === 'number' && Number.isFinite(src.maxWidth)) {
    patch.maxWidth = Math.max(1, Math.min(50000, src.maxWidth));
  }
  if (typeof src.minHeight === 'number' && Number.isFinite(src.minHeight)) {
    patch.minHeight = Math.max(1, Math.min(50000, src.minHeight));
  }
  if (typeof src.maxHeight === 'number' && Number.isFinite(src.maxHeight)) {
    patch.maxHeight = Math.max(1, Math.min(50000, src.maxHeight));
  }
  if (src.constraints && typeof src.constraints === 'object' && !Array.isArray(src.constraints)) {
    const c = src.constraints as Record<string, unknown>;
    const validAxis = (v: unknown) =>
      v === 'max' || v === 'center' || v === 'stretch' || v === 'scale' ? v : 'min';
    patch.constraints = {
      horizontal: validAxis(c.horizontal),
      vertical: validAxis(c.vertical),
    };
  }
  if (typeof src.itemSpacing === 'number' && Number.isFinite(src.itemSpacing)) {
    patch.itemSpacing = Math.max(0, Math.min(1000, src.itemSpacing));
  }
  if (typeof src.paddingTop === 'number' && Number.isFinite(src.paddingTop)) {
    patch.paddingTop = Math.max(0, Math.min(500, src.paddingTop));
  }
  if (typeof src.paddingRight === 'number' && Number.isFinite(src.paddingRight)) {
    patch.paddingRight = Math.max(0, Math.min(500, src.paddingRight));
  }
  if (typeof src.paddingBottom === 'number' && Number.isFinite(src.paddingBottom)) {
    patch.paddingBottom = Math.max(0, Math.min(500, src.paddingBottom));
  }
  if (typeof src.paddingLeft === 'number' && Number.isFinite(src.paddingLeft)) {
    patch.paddingLeft = Math.max(0, Math.min(500, src.paddingLeft));
  }
  if (
    src.primaryAxisAlign === 'start' ||
    src.primaryAxisAlign === 'center' ||
    src.primaryAxisAlign === 'end' ||
    src.primaryAxisAlign === 'space-between'
  ) {
    patch.primaryAxisAlign = src.primaryAxisAlign;
  }
  if (src.counterAxisAlign === 'start' || src.counterAxisAlign === 'center' || src.counterAxisAlign === 'end') {
    patch.counterAxisAlign = src.counterAxisAlign;
  }
  if (src.sizingHorizontal === 'fixed' || src.sizingHorizontal === 'hug' || src.sizingHorizontal === 'fill') {
    patch.sizingHorizontal = src.sizingHorizontal;
  }
  if (src.sizingVertical === 'fixed' || src.sizingVertical === 'hug' || src.sizingVertical === 'fill') {
    patch.sizingVertical = src.sizingVertical;
  }
  if (typeof src.characters === 'string') patch.characters = src.characters.slice(0, 10000);
  if (typeof src.fontFamily === 'string' && src.fontFamily.trim()) {
    patch.fontFamily = src.fontFamily.replace(/[<>;{}]/g, '').slice(0, 120);
  }
  if (typeof src.fontSize === 'number' && Number.isFinite(src.fontSize)) {
    patch.fontSize = Math.max(4, Math.min(400, src.fontSize));
  }
  if (typeof src.fontWeight === 'number' && Number.isFinite(src.fontWeight)) {
    patch.fontWeight = Math.max(100, Math.min(900, src.fontWeight));
  }
  if (typeof src.lineHeight === 'number' && Number.isFinite(src.lineHeight)) {
    patch.lineHeight = Math.max(0.8, Math.min(4, src.lineHeight));
  }
  if (typeof src.letterSpacing === 'number' && Number.isFinite(src.letterSpacing)) {
    patch.letterSpacing = Math.max(-10, Math.min(40, src.letterSpacing));
  }
  if (src.textAlign === 'left' || src.textAlign === 'center' || src.textAlign === 'right') {
    patch.textAlign = src.textAlign;
  }
  if (src.textDecoration === 'none' || src.textDecoration === 'underline' || src.textDecoration === 'line-through') {
    patch.textDecoration = src.textDecoration;
  }
  if (typeof src.closed === 'boolean') patch.closed = src.closed;
  if (Array.isArray(src.points)) {
    patch.points = sanitizePathPoints(src.points);
  }
  if (Array.isArray(src.contours)) {
    patch.contours = src.contours
      .slice(0, 64)
      .map((ring) => sanitizePathPoints(ring))
      .filter((ring) => ring.length >= 2);
  }
  if (src.fillRule === 'nonzero' || src.fillRule === 'evenodd') {
    patch.fillRule = src.fillRule;
  }
  if (isSafeIdentifier(src.sourceNodeId)) {
    patch.sourceNodeId = src.sourceNodeId;
  }
  if (Array.isArray(src.overriddenFields)) {
    patch.overriddenFields = src.overriddenFields
      .filter((f): f is string => isSafeIdentifier(f))
      .slice(0, 40);
  }
  if (Array.isArray(src.fills)) {
    patch.fills = src.fills.slice(0, 8).map(sanitizePaint).filter((p): p is Paint => Boolean(p));
  }
  if (Array.isArray(src.strokes)) {
    patch.strokes = src.strokes.slice(0, 8).map(sanitizeStroke).filter((s): s is Stroke => Boolean(s));
  }
  if (Array.isArray(src.effects)) {
    patch.effects = sanitizeEffectsList(src.effects);
  }
  if (Array.isArray(src.layoutGrids)) {
    patch.layoutGrids = sanitizeLayoutGrids(src.layoutGrids);
  }
  if (isSafeIdentifier(src.fillStyleId)) patch.fillStyleId = src.fillStyleId;
  if (isSafeIdentifier(src.textStyleId)) patch.textStyleId = src.textStyleId;
  if (isSafeIdentifier(src.effectStyleId)) patch.effectStyleId = src.effectStyleId;
  if (isSafeIdentifier(src.gridStyleId)) patch.gridStyleId = src.gridStyleId;
  const bindings = sanitizeVariableBindings(src.variableBindings);
  if (bindings) patch.variableBindings = bindings;
  const propVals = sanitizeComponentPropValues(src.componentPropValues);
  if (propVals) patch.componentPropValues = propVals;
  if (Array.isArray(src.interactions)) {
    patch.interactions = src.interactions
      .slice(0, 12)
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i, idx) => {
        const trigger =
          i.trigger === 'on-hover' || i.trigger === 'on-drag' || i.trigger === 'on-key'
            ? i.trigger
            : ('on-click' as const);
        const action =
          i.action === 'back' || i.action === 'overlay' || i.action === 'set-variable'
            ? i.action
            : ('navigate' as const);
        const transition =
          i.transition === 'dissolve' ||
          i.transition === 'slide-left' ||
          i.transition === 'smart-animate'
            ? i.transition
            : ('instant' as const);
        const easing =
          i.easing === 'ease-in-out' || i.easing === 'linear' || i.easing === 'spring'
            ? i.easing
            : ('ease-out' as const);
        const sanitizeVarVal = (v: unknown): VariableValue | undefined => {
          if (typeof v === 'boolean') return v;
          if (typeof v === 'number' && Number.isFinite(v)) return v;
          if (typeof v === 'string') return v.slice(0, 200);
          return undefined;
        };
        const varVal = sanitizeVarVal(i.variableValue);
        const condVal = sanitizeVarVal(i.conditionValue);
        return {
          id: isSafeIdentifier(i.id) ? i.id : `int_${idx}`,
          trigger,
          ...(typeof i.keyTrigger === 'string' && i.keyTrigger.trim()
            ? { keyTrigger: i.keyTrigger.trim().slice(0, 24) }
            : {}),
          action,
          targetFrameId: isSafeIdentifier(i.targetFrameId) ? i.targetFrameId : null,
          transition,
          ...(typeof i.durationMs === 'number' && Number.isFinite(i.durationMs)
            ? { durationMs: Math.max(0, Math.min(3000, Math.round(i.durationMs))) }
            : {}),
          easing,
          ...(isSafeIdentifier(i.variableId) ? { variableId: i.variableId } : {}),
          ...(varVal !== undefined ? { variableValue: varVal } : {}),
          ...(isSafeIdentifier(i.conditionVarId) ? { conditionVarId: i.conditionVarId } : {}),
          ...(condVal !== undefined ? { conditionValue: condVal } : {}),
        };
      });
  }
  if (
    src.overflowScroll === 'none' ||
    src.overflowScroll === 'vertical' ||
    src.overflowScroll === 'horizontal' ||
    src.overflowScroll === 'both'
  ) {
    patch.overflowScroll = src.overflowScroll;
  }
  if (typeof src.prototypeFlowName === 'string') {
    patch.prototypeFlowName = src.prototypeFlowName.trim().slice(0, 80);
  }
  if (
    src.devStatus === 'none' ||
    src.devStatus === 'draft' ||
    src.devStatus === 'in-progress' ||
    src.devStatus === 'ready' ||
    src.devStatus === 'ready-for-dev' ||
    src.devStatus === 'in-development' ||
    src.devStatus === 'completed' ||
    src.devStatus === 'changes-requested'
  ) {
    patch.devStatus = src.devStatus;
  }
  if (typeof src.devNote === 'string') {
    patch.devNote = src.devNote.slice(0, 500);
  }
  if (typeof src.sourceFigmaId === 'string' && /^[a-zA-Z0-9_:.-]{1,100}$/.test(src.sourceFigmaId)) {
    patch.sourceFigmaId = src.sourceFigmaId;
  }
  return patch;
}

function validateNode(raw: unknown): DesignNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!isSafeIdentifier(r.id) || typeof r.type !== 'string' || !VALID_NODE_TYPES.has(r.type as NodeType)) {
    return null;
  }
  const patch = sanitizeNodePatch(r);
  return {
    id: r.id,
    type: r.type as NodeType,
    name: patch.name ?? 'Layer',
    parentId: isSafeIdentifier(r.parentId) ? r.parentId : null,
    x: patch.x ?? 0,
    y: patch.y ?? 0,
    width: patch.width ?? 100,
    height: patch.height ?? 100,
    rotation: patch.rotation ?? 0,
    opacity: patch.opacity ?? 1,
    visible: patch.visible ?? true,
    locked: patch.locked ?? false,
    fills: patch.fills ?? [],
    strokes: patch.strokes ?? [],
    effects: patch.effects ?? [],
    ...(patch.cornerRadius !== undefined ? { cornerRadius: patch.cornerRadius } : {}),
    ...(patch.clipsContent !== undefined ? { clipsContent: patch.clipsContent } : {}),
    ...(patch.flipX ? { flipX: true } : {}),
    ...(patch.flipY ? { flipY: true } : {}),
    ...(patch.sides !== undefined ? { sides: patch.sides } : {}),
    ...(patch.innerRadiusRatio !== undefined ? { innerRadiusRatio: patch.innerRadiusRatio } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
    ...(patch.crop !== undefined ? { crop: patch.crop } : {}),
    ...(Array.isArray(r.children)
      ? { children: r.children.filter((c): c is string => isSafeIdentifier(c)) }
      : {}),
    ...(patch.layoutMode ? { layoutMode: patch.layoutMode } : {}),
    ...(patch.layoutWrap ? { layoutWrap: patch.layoutWrap } : {}),
    ...(patch.gridColumns !== undefined ? { gridColumns: patch.gridColumns } : {}),
    ...(patch.gridColumnGap !== undefined ? { gridColumnGap: patch.gridColumnGap } : {}),
    ...(patch.layoutPositioning ? { layoutPositioning: patch.layoutPositioning } : {}),
    ...(patch.minWidth !== undefined ? { minWidth: patch.minWidth } : {}),
    ...(patch.maxWidth !== undefined ? { maxWidth: patch.maxWidth } : {}),
    ...(patch.minHeight !== undefined ? { minHeight: patch.minHeight } : {}),
    ...(patch.maxHeight !== undefined ? { maxHeight: patch.maxHeight } : {}),
    ...(patch.constraints ? { constraints: patch.constraints } : {}),
    ...(patch.itemSpacing !== undefined ? { itemSpacing: patch.itemSpacing } : {}),
    ...(patch.paddingTop !== undefined ? { paddingTop: patch.paddingTop } : {}),
    ...(patch.paddingRight !== undefined ? { paddingRight: patch.paddingRight } : {}),
    ...(patch.paddingBottom !== undefined ? { paddingBottom: patch.paddingBottom } : {}),
    ...(patch.paddingLeft !== undefined ? { paddingLeft: patch.paddingLeft } : {}),
    ...(patch.primaryAxisAlign ? { primaryAxisAlign: patch.primaryAxisAlign } : {}),
    ...(patch.counterAxisAlign ? { counterAxisAlign: patch.counterAxisAlign } : {}),
    ...(patch.sizingHorizontal ? { sizingHorizontal: patch.sizingHorizontal } : {}),
    ...(patch.sizingVertical ? { sizingVertical: patch.sizingVertical } : {}),
    ...(patch.characters !== undefined ? { characters: patch.characters } : {}),
    ...(patch.fontFamily !== undefined ? { fontFamily: patch.fontFamily } : {}),
    ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
    ...(patch.fontWeight !== undefined ? { fontWeight: patch.fontWeight } : {}),
    ...(patch.lineHeight !== undefined ? { lineHeight: patch.lineHeight } : {}),
    ...(patch.letterSpacing !== undefined ? { letterSpacing: patch.letterSpacing } : {}),
    ...(patch.textAlign ? { textAlign: patch.textAlign } : {}),
    ...(patch.textDecoration ? { textDecoration: patch.textDecoration } : {}),
    ...(patch.points ? { points: patch.points } : {}),
    ...(patch.contours ? { contours: patch.contours } : {}),
    ...(patch.fillRule ? { fillRule: patch.fillRule } : {}),
    ...(patch.closed !== undefined ? { closed: patch.closed } : {}),
    ...(isSafeIdentifier(r.componentId) ? { componentId: r.componentId } : {}),
    ...(patch.sourceNodeId ? { sourceNodeId: patch.sourceNodeId } : {}),
    ...(patch.overriddenFields ? { overriddenFields: patch.overriddenFields } : {}),
    ...(patch.componentPropValues ? { componentPropValues: patch.componentPropValues } : {}),
    ...(patch.layoutGrids ? { layoutGrids: patch.layoutGrids } : {}),
    ...(patch.fillStyleId ? { fillStyleId: patch.fillStyleId } : {}),
    ...(patch.textStyleId ? { textStyleId: patch.textStyleId } : {}),
    ...(patch.effectStyleId ? { effectStyleId: patch.effectStyleId } : {}),
    ...(patch.gridStyleId ? { gridStyleId: patch.gridStyleId } : {}),
    ...(patch.variableBindings ? { variableBindings: patch.variableBindings } : {}),
    ...(patch.overflowScroll ? { overflowScroll: patch.overflowScroll } : {}),
    ...(patch.prototypeFlowName !== undefined && patch.prototypeFlowName !== ''
      ? { prototypeFlowName: patch.prototypeFlowName }
      : {}),
    ...(patch.devStatus ? { devStatus: patch.devStatus } : {}),
    ...(patch.devNote !== undefined && patch.devNote !== '' ? { devNote: patch.devNote } : {}),
    ...(patch.sourceFigmaId ? { sourceFigmaId: patch.sourceFigmaId } : {}),
    ...(patch.interactions ? { interactions: patch.interactions } : {}),
  };
}

export function validateDesignDocument(
  raw: unknown,
): { ok: true; document: DesignDocument } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Document must be a JSON object' };
  }
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  if (!Array.isArray(src.pages) || src.pages.length === 0 || src.pages.length > MAX_DOCUMENT_PAGES) {
    return { ok: false, error: 'Document must contain between 1 and 100 pages' };
  }
  if (!src.nodes || typeof src.nodes !== 'object' || Array.isArray(src.nodes)) {
    return { ok: false, error: 'Document nodes must be an object map' };
  }
  const rawNodes = Object.entries(src.nodes as Record<string, unknown>);
  if (rawNodes.length > MAX_DOCUMENT_NODES) {
    return { ok: false, error: `Document exceeds max node limit (${MAX_DOCUMENT_NODES})` };
  }

  const nodes: Record<string, DesignNode> = {};
  for (const [key, val] of rawNodes) {
    if (!isSafeIdentifier(key)) continue;
    const node = validateNode(val);
    if (!node || node.id !== key) {
      return { ok: false, error: `Invalid node entry: ${key}` };
    }
    nodes[key] = node;
  }

  const pages: DesignPage[] = [];
  for (const p of src.pages) {
    if (!p || typeof p !== 'object') return { ok: false, error: 'Invalid page entry' };
    const pr = p as Record<string, unknown>;
    if (!isSafeIdentifier(pr.id)) return { ok: false, error: 'Invalid page id' };
    const sanitizedGuides = sanitizeGuides(pr.guides);
    pages.push({
      id: pr.id,
      name: typeof pr.name === 'string' ? pr.name.slice(0, 80) : 'Page',
      rootIds: Array.isArray(pr.rootIds)
        ? pr.rootIds.filter((id): id is string => isSafeIdentifier(id) && Boolean(nodes[id]))
        : [],
      backgroundColor: sanitizeColor(pr.backgroundColor, '#18181f'),
      ...(sanitizedGuides.length > 0 ? { guides: sanitizedGuides } : {}),
    });
  }

  const comments: DesignComment[] = Array.isArray(src.comments)
    ? src.comments
        .slice(0, 500)
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .filter((c) => isSafeIdentifier(c.id) && isSafeIdentifier(c.pageId))
        .map((c) => ({
          id: c.id as string,
          pageId: c.pageId as string,
          x: finiteNumber(c.x, 0),
          y: finiteNumber(c.y, 0),
          author: typeof c.author === 'string' ? c.author.slice(0, 40) : 'Designer',
          color: sanitizeColor(c.color, '#f59e0b'),
          text: typeof c.text === 'string' ? c.text.slice(0, 1000) : '',
          createdAt: typeof c.createdAt === 'string' ? c.createdAt : new Date().toISOString(),
          resolved: Boolean(c.resolved),
        }))
    : [];

  const docId = isSafeIdentifier(src.id) ? src.id : 'proj_imported';
  const activePageId =
    isSafeIdentifier(src.activePageId) && pages.some((p) => p.id === src.activePageId)
      ? src.activePageId
      : pages[0].id;

  const components: DesignDocument['components'] = {};
  if (src.components && typeof src.components === 'object' && !Array.isArray(src.components)) {
    for (const [key, val] of Object.entries(src.components as Record<string, unknown>).slice(0, 500)) {
      const entry = sanitizeComponentEntry(key, val);
      if (entry) components[key] = entry;
    }
  }

  let styles: Record<string, DesignStyle> | undefined;
  if (src.styles && typeof src.styles === 'object' && !Array.isArray(src.styles)) {
    const out: Record<string, DesignStyle> = {};
    for (const [key, val] of Object.entries(src.styles as Record<string, unknown>).slice(0, 300)) {
      const st = sanitizeStyle(val);
      if (st && st.id === key) out[key] = st;
    }
    styles = out;
  }

  let variableCollections: Record<string, VariableCollection> | undefined;
  if (src.variableCollections && typeof src.variableCollections === 'object' && !Array.isArray(src.variableCollections)) {
    const out: Record<string, VariableCollection> = {};
    for (const [key, val] of Object.entries(src.variableCollections as Record<string, unknown>).slice(0, 50)) {
      const col = sanitizeCollection(val);
      if (col && col.id === key) out[key] = col;
    }
    variableCollections = out;
  }

  let variables: Record<string, DesignVariable> | undefined;
  if (src.variables && typeof src.variables === 'object' && !Array.isArray(src.variables)) {
    const out: Record<string, DesignVariable> = {};
    for (const [key, val] of Object.entries(src.variables as Record<string, unknown>).slice(0, 500)) {
      const vr = sanitizeVariable(val);
      if (vr && vr.id === key) out[key] = vr;
    }
    variables = out;
  }

  let importReport: ImportQualityReport | undefined;
  if (src.importReport && typeof src.importReport === 'object' && !Array.isArray(src.importReport)) {
    const r = src.importReport as Record<string, unknown>;
    const allowedSources = new Set([
      'figma-api',
      'figma-plugin',
      'craftpad-json',
      'svg',
      'image',
      'pdf',
      'clipboard',
    ]);
    importReport = {
      source: allowedSources.has(String(r.source))
        ? (r.source as ImportQualityReport['source'])
        : 'craftpad-json',
      sourceName: typeof r.sourceName === 'string' ? r.sourceName.slice(0, 140) : 'Imported Design',
      importedAt: typeof r.importedAt === 'string' ? r.importedAt : new Date().toISOString(),
      pages: Math.max(0, Math.round(finiteNumber(r.pages, pages.length))),
      frames: Math.max(0, Math.round(finiteNumber(r.frames, 0))),
      layers: Math.max(0, Math.round(finiteNumber(r.layers, 0))),
      components: Math.max(0, Math.round(finiteNumber(r.components, 0))),
      textElements: Math.max(0, Math.round(finiteNumber(r.textElements, 0))),
      images: Math.max(0, Math.round(finiteNumber(r.images, 0))),
      preservedProperties: Math.max(0, Math.round(finiteNumber(r.preservedProperties, 0))),
      unsupportedProperties: Math.max(0, Math.round(finiteNumber(r.unsupportedProperties, 0))),
      warnings: Array.isArray(r.warnings)
        ? r.warnings
            .slice(0, 200)
            .filter((w): w is Record<string, unknown> => Boolean(w && typeof w === 'object'))
            .map((w) => ({
              code: typeof w.code === 'string' ? w.code.slice(0, 48) : 'WARNING',
              severity:
                w.severity === 'info' || w.severity === 'error' ? w.severity : ('warning' as const),
              message: typeof w.message === 'string' ? w.message.slice(0, 300) : 'Conversion note',
              ...(isSafeIdentifier(w.nodeId) ? { nodeId: w.nodeId } : {}),
              ...(typeof w.nodeName === 'string' ? { nodeName: w.nodeName.slice(0, 80) } : {}),
            }))
        : [],
      failedAssets: Array.isArray(r.failedAssets)
        ? r.failedAssets
            .slice(0, 100)
            .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
            .map((a) => ({
              assetId: typeof a.assetId === 'string' ? a.assetId.slice(0, 100) : 'asset',
              nodeId: isSafeIdentifier(a.nodeId) ? a.nodeId : 'unknown',
              nodeName: typeof a.nodeName === 'string' ? a.nodeName.slice(0, 80) : 'Asset',
              reason: typeof a.reason === 'string' ? a.reason.slice(0, 240) : 'Asset unavailable',
            }))
        : [],
    };
  }

  let codeMappings: Record<string, CodeConnectMapping> | undefined;
  if (src.codeMappings && typeof src.codeMappings === 'object' && !Array.isArray(src.codeMappings)) {
    const out: Record<string, CodeConnectMapping> = {};
    for (const [key, val] of Object.entries(src.codeMappings as Record<string, unknown>).slice(0, 300)) {
      const m = sanitizeCodeMapping(val);
      if (m && m.id === key) out[key] = m;
    }
    codeMappings = out;
  }

  return {
    ok: true,
    document: {
      id: docId,
      name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 120) : 'Untitled Design',
      version: Math.max(1, Math.floor(finiteNumber(src.version, 1))),
      updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
      activePageId,
      pages,
      nodes,
      components,
      comments,
      ...(styles ? { styles } : {}),
      ...(variableCollections ? { variableCollections } : {}),
      ...(variables ? { variables } : {}),
      ...(codeMappings ? { codeMappings } : {}),
      ...(importReport ? { importReport } : {}),
    },
  };
}

export function validateDesignOperation(
  raw: unknown,
): { ok: true; op: DesignOperation } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Operation must be an object' };
  }
  const src = stripUnsafeKeys(raw as Record<string, unknown>);
  switch (src.type) {
    case 'add_node': {
      if (!isSafeIdentifier(src.pageId)) return { ok: false, error: 'Invalid pageId' };
      const node = validateNode(src.node);
      if (!node) return { ok: false, error: 'Invalid node' };
      return { ok: true, op: { type: 'add_node', pageId: src.pageId, node } };
    }
    case 'add_subtree': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.rootId) || !Array.isArray(src.nodes)) {
        return { ok: false, error: 'Invalid add_subtree payload' };
      }
      const nodes = src.nodes.slice(0, 200).map(validateNode);
      if (nodes.some((n) => !n)) return { ok: false, error: 'Invalid node in subtree' };
      return {
        ok: true,
        op: {
          type: 'add_subtree',
          pageId: src.pageId,
          rootId: src.rootId,
          parentId: isSafeIdentifier(src.parentId) ? src.parentId : null,
          nodes: nodes as DesignNode[],
        },
      };
    }
    case 'update_node': {
      if (!isSafeIdentifier(src.nodeId)) return { ok: false, error: 'Invalid nodeId' };
      return {
        ok: true,
        op: { type: 'update_node', nodeId: src.nodeId, patch: sanitizeNodePatch(src.patch) },
      };
    }
    case 'batch_update_nodes': {
      if (!Array.isArray(src.updates)) return { ok: false, error: 'Invalid updates array' };
      const updates = src.updates
        .slice(0, 500)
        .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
        .filter((u) => isSafeIdentifier(u.nodeId))
        .map((u) => ({ nodeId: u.nodeId as string, patch: sanitizeNodePatch(u.patch) }));
      return { ok: true, op: { type: 'batch_update_nodes', updates } };
    }
    case 'delete_nodes': {
      if (!isSafeIdentifier(src.pageId) || !Array.isArray(src.nodeIds)) {
        return { ok: false, error: 'Invalid delete_nodes payload' };
      }
      return {
        ok: true,
        op: {
          type: 'delete_nodes',
          pageId: src.pageId,
          nodeIds: src.nodeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 500),
        },
      };
    }
    case 'reparent_node': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.nodeId)) {
        return { ok: false, error: 'Invalid reparent_node payload' };
      }
      return {
        ok: true,
        op: {
          type: 'reparent_node',
          pageId: src.pageId,
          nodeId: src.nodeId,
          newParentId: isSafeIdentifier(src.newParentId) ? src.newParentId : null,
          ...(typeof src.newX === 'number' && Number.isFinite(src.newX) ? { newX: src.newX } : {}),
          ...(typeof src.newY === 'number' && Number.isFinite(src.newY) ? { newY: src.newY } : {}),
        },
      };
    }
    case 'add_page': {
      if (!src.page || typeof src.page !== 'object') return { ok: false, error: 'Invalid page' };
      const p = src.page as Record<string, unknown>;
      if (!isSafeIdentifier(p.id)) return { ok: false, error: 'Invalid page id' };
      return {
        ok: true,
        op: {
          type: 'add_page',
          page: {
            id: p.id,
            name: typeof p.name === 'string' ? p.name.slice(0, 80) : 'Page',
            rootIds: [],
            backgroundColor: sanitizeColor(p.backgroundColor, '#18181f'),
          },
        },
      };
    }
    case 'rename_page': {
      if (!isSafeIdentifier(src.pageId) || typeof src.name !== 'string') {
        return { ok: false, error: 'Invalid rename_page' };
      }
      return { ok: true, op: { type: 'rename_page', pageId: src.pageId, name: src.name.slice(0, 80) } };
    }
    case 'delete_page': {
      if (!isSafeIdentifier(src.pageId)) {
        return { ok: false, error: 'Invalid delete_page' };
      }
      return { ok: true, op: { type: 'delete_page', pageId: src.pageId } };
    }
    case 'set_page_guides': {
      if (!isSafeIdentifier(src.pageId)) {
        return { ok: false, error: 'Invalid set_page_guides pageId' };
      }
      return {
        ok: true,
        op: {
          type: 'set_page_guides',
          pageId: src.pageId,
          guides: sanitizeGuides(src.guides),
        },
      };
    }
    case 'replace_nodes_with': {
      if (!isSafeIdentifier(src.pageId) || !Array.isArray(src.removeIds)) {
        return { ok: false, error: 'Invalid replace_nodes_with payload' };
      }
      const node = validateNode(src.node);
      if (!node) return { ok: false, error: 'Invalid replacement node' };
      return {
        ok: true,
        op: {
          type: 'replace_nodes_with',
          pageId: src.pageId,
          removeIds: src.removeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 500),
          node,
        },
      };
    }
    case 'create_component': {
      if (
        !isSafeIdentifier(src.pageId) ||
        !isSafeIdentifier(src.nodeId) ||
        !src.component ||
        typeof src.component !== 'object'
      ) {
        return { ok: false, error: 'Invalid create_component' };
      }
      const c = src.component as Record<string, unknown>;
      if (!isSafeIdentifier(c.id) || !isSafeIdentifier(c.masterNodeId)) {
        return { ok: false, error: 'Invalid component identifiers' };
      }
      return {
        ok: true,
        op: {
          type: 'create_component',
          pageId: src.pageId,
          nodeId: src.nodeId,
          component: {
            id: c.id,
            name: typeof c.name === 'string' ? c.name.slice(0, 80) : 'Component',
            masterNodeId: c.masterNodeId,
            pageId: src.pageId,
          },
        },
      };
    }
    case 'detach_instance': {
      if (!isSafeIdentifier(src.nodeId)) return { ok: false, error: 'Invalid nodeId' };
      return { ok: true, op: { type: 'detach_instance', nodeId: src.nodeId } };
    }
    case 'group_nodes': {
      if (
        !isSafeIdentifier(src.pageId) ||
        !isSafeIdentifier(src.groupId) ||
        !Array.isArray(src.nodeIds)
      ) {
        return { ok: false, error: 'Invalid group_nodes payload' };
      }
      return {
        ok: true,
        op: {
          type: 'group_nodes',
          pageId: src.pageId,
          groupId: src.groupId,
          name: typeof src.name === 'string' && src.name.trim() ? src.name.slice(0, 80) : 'Group',
          nodeIds: src.nodeIds.filter((id): id is string => isSafeIdentifier(id)).slice(0, 200),
        },
      };
    }
    case 'ungroup_node': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.groupId)) {
        return { ok: false, error: 'Invalid ungroup_node payload' };
      }
      return { ok: true, op: { type: 'ungroup_node', pageId: src.pageId, groupId: src.groupId } };
    }
    case 'reorder_layer': {
      if (!isSafeIdentifier(src.pageId) || !isSafeIdentifier(src.nodeId)) {
        return { ok: false, error: 'Invalid reorder_layer payload' };
      }
      return {
        ok: true,
        op: {
          type: 'reorder_layer',
          pageId: src.pageId,
          nodeId: src.nodeId,
          direction: src.direction === 'down' ? 'down' : 'up',
        },
      };
    }
    case 'add_comment': {
      if (!src.comment || typeof src.comment !== 'object') return { ok: false, error: 'Invalid comment' };
      const c = src.comment as Record<string, unknown>;
      if (!isSafeIdentifier(c.id) || !isSafeIdentifier(c.pageId) || typeof c.text !== 'string') {
        return { ok: false, error: 'Invalid comment fields' };
      }
      return {
        ok: true,
        op: {
          type: 'add_comment',
          comment: {
            id: c.id,
            pageId: c.pageId,
            x: finiteNumber(c.x, 0),
            y: finiteNumber(c.y, 0),
            author: typeof c.author === 'string' ? c.author.slice(0, 40) : 'Designer',
            color: sanitizeColor(c.color, '#f59e0b'),
            text: c.text.slice(0, 1000),
            createdAt: new Date().toISOString(),
            resolved: false,
          },
        },
      };
    }
    case 'toggle_comment_resolved':
    case 'delete_comment': {
      if (!isSafeIdentifier(src.commentId)) return { ok: false, error: 'Invalid commentId' };
      return { ok: true, op: { type: src.type, commentId: src.commentId } };
    }
    case 'rename_document': {
      if (typeof src.name !== 'string') return { ok: false, error: 'Invalid document name' };
      return { ok: true, op: { type: 'rename_document', name: src.name.slice(0, 120) } };
    }
    case 'upsert_style': {
      const style = sanitizeStyle(src.style);
      if (!style) return { ok: false, error: 'Invalid style' };
      return { ok: true, op: { type: 'upsert_style', style } };
    }
    case 'delete_style': {
      if (!isSafeIdentifier(src.styleId)) return { ok: false, error: 'Invalid styleId' };
      return { ok: true, op: { type: 'delete_style', styleId: src.styleId } };
    }
    case 'apply_style': {
      if (!isSafeIdentifier(src.nodeId)) return { ok: false, error: 'Invalid nodeId' };
      const kind: StyleKind =
        src.kind === 'color' || src.kind === 'text' || src.kind === 'effect' || src.kind === 'grid'
          ? src.kind
          : 'color';
      const styleId = src.styleId === null ? null : isSafeIdentifier(src.styleId) ? src.styleId : null;
      return { ok: true, op: { type: 'apply_style', nodeId: src.nodeId, kind, styleId } };
    }
    case 'upsert_variable_collection': {
      const collection = sanitizeCollection(src.collection);
      if (!collection) return { ok: false, error: 'Invalid variable collection' };
      return { ok: true, op: { type: 'upsert_variable_collection', collection } };
    }
    case 'set_collection_mode': {
      if (!isSafeIdentifier(src.collectionId) || !isSafeIdentifier(src.modeId)) {
        return { ok: false, error: 'Invalid set_collection_mode payload' };
      }
      return {
        ok: true,
        op: { type: 'set_collection_mode', collectionId: src.collectionId, modeId: src.modeId },
      };
    }
    case 'upsert_variable': {
      const variable = sanitizeVariable(src.variable);
      if (!variable) return { ok: false, error: 'Invalid variable' };
      return { ok: true, op: { type: 'upsert_variable', variable } };
    }
    case 'delete_variable': {
      if (!isSafeIdentifier(src.variableId)) return { ok: false, error: 'Invalid variableId' };
      return { ok: true, op: { type: 'delete_variable', variableId: src.variableId } };
    }
    case 'bind_variable': {
      if (!isSafeIdentifier(src.nodeId) || !VALID_BINDING_FIELDS.has(src.field as keyof VariableBindings)) {
        return { ok: false, error: 'Invalid bind_variable payload' };
      }
      const variableId =
        src.variableId === null ? null : isSafeIdentifier(src.variableId) ? src.variableId : null;
      return {
        ok: true,
        op: {
          type: 'bind_variable',
          nodeId: src.nodeId,
          field: src.field as keyof VariableBindings,
          variableId,
        },
      };
    }
    case 'update_component_def': {
      if (!isSafeIdentifier(src.componentId) || !src.patch || typeof src.patch !== 'object') {
        return { ok: false, error: 'Invalid update_component_def payload' };
      }
      const p = src.patch as Record<string, unknown>;
      const patch: Partial<
        Pick<
          ComponentDef,
          'name' | 'description' | 'variantGroup' | 'variantProperties' | 'props' | 'publishedToLibrary'
        >
      > = {};
      if (typeof p.name === 'string' && p.name.trim()) patch.name = p.name.trim().slice(0, 80);
      if (typeof p.description === 'string') patch.description = p.description.slice(0, 400);
      if (typeof p.variantGroup === 'string') patch.variantGroup = p.variantGroup.trim().slice(0, 80);
      if (p.publishedToLibrary !== undefined) patch.publishedToLibrary = Boolean(p.publishedToLibrary);
      const vp = sanitizeVariantProperties(p.variantProperties);
      if (vp) patch.variantProperties = vp;
      const props = sanitizeComponentProps(p.props);
      if (props !== undefined) patch.props = props;
      return { ok: true, op: { type: 'update_component_def', componentId: src.componentId, patch } };
    }
    case 'set_instance_prop': {
      if (!isSafeIdentifier(src.nodeId) || !isSafeIdentifier(src.propId)) {
        return { ok: false, error: 'Invalid set_instance_prop payload' };
      }
      const value =
        typeof src.value === 'boolean'
          ? src.value
          : typeof src.value === 'string'
            ? src.value.slice(0, 500)
            : '';
      return {
        ok: true,
        op: { type: 'set_instance_prop', nodeId: src.nodeId, propId: src.propId, value },
      };
    }
    case 'swap_instance': {
      if (!isSafeIdentifier(src.nodeId) || !isSafeIdentifier(src.targetComponentId)) {
        return { ok: false, error: 'Invalid swap_instance payload' };
      }
      return {
        ok: true,
        op: {
          type: 'swap_instance',
          nodeId: src.nodeId,
          targetComponentId: src.targetComponentId,
          ...(isSafeIdentifier(src.childSeed) ? { childSeed: src.childSeed } : {}),
        },
      };
    }
    case 'upsert_code_mapping': {
      const mapping = sanitizeCodeMapping(src.mapping);
      if (!mapping) return { ok: false, error: 'Invalid code mapping' };
      return { ok: true, op: { type: 'upsert_code_mapping', mapping } };
    }
    case 'delete_code_mapping': {
      if (!isSafeIdentifier(src.mappingId)) return { ok: false, error: 'Invalid mappingId' };
      return { ok: true, op: { type: 'delete_code_mapping', mappingId: src.mappingId } };
    }
    default:
      return { ok: false, error: 'Unsupported operation type' };
  }
}
