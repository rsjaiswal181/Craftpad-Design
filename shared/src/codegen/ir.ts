import type { CodeConnectMapping, DesignDocument, DesignNode, Paint } from '../types.js';
import { resolveVariableValue } from '../ops.js';
import { isInlineVectorNodeType } from '../svg.js';

export type CodegenTarget =
  | 'html-css'
  | 'javascript'
  | 'react'
  | 'react-ts'
  | 'nextjs'
  | 'vue'
  | 'nuxt'
  | 'angular'
  | 'svelte'
  | 'tailwind'
  | 'react-native'
  | 'react-native-ts'
  | 'flutter'
  | 'swiftui'
  | 'jetpack-compose';

export const CODEGEN_TARGETS: Array<{ id: CodegenTarget; label: string; group: 'web' | 'mobile' }> = [
  { id: 'react-ts', label: 'React + TypeScript', group: 'web' },
  { id: 'react', label: 'React (JSX)', group: 'web' },
  { id: 'nextjs', label: 'Next.js (App Router)', group: 'web' },
  { id: 'tailwind', label: 'Tailwind CSS (React)', group: 'web' },
  { id: 'html-css', label: 'HTML & CSS', group: 'web' },
  { id: 'javascript', label: 'Vanilla JavaScript', group: 'web' },
  { id: 'vue', label: 'Vue 3 SFC', group: 'web' },
  { id: 'nuxt', label: 'Nuxt 3', group: 'web' },
  { id: 'angular', label: 'Angular Standalone', group: 'web' },
  { id: 'svelte', label: 'Svelte', group: 'web' },
  { id: 'react-native-ts', label: 'React Native + TS', group: 'mobile' },
  { id: 'react-native', label: 'React Native (JS)', group: 'mobile' },
  { id: 'flutter', label: 'Flutter / Dart', group: 'mobile' },
  { id: 'swiftui', label: 'SwiftUI', group: 'mobile' },
  { id: 'jetpack-compose', label: 'Jetpack Compose (Kotlin)', group: 'mobile' },
];

export type CodegenScope = 'selection' | 'frame' | 'page' | 'project';

export interface CodegenOptions {
  target: CodegenTarget;
  scope?: CodegenScope;
  selectedIds?: string[];
  pageId?: string;
  useTokens?: boolean;
  includeComments?: boolean;
  useProjectMappings?: boolean;
}

export interface GeneratedFile {
  path: string;
  language: string;
  content: string;
}

export interface CodegenResult {
  target: CodegenTarget;
  scope: CodegenScope;
  files: GeneratedFile[];
  previewHtml?: string;
  warnings: string[];
}

export function toPascalCase(input: string, fallback = 'DesignComponent'): string {
  const cleaned = input
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `N${cleaned}` : cleaned;
}

export function toKebabCase(input: string, fallback = 'layer'): string {
  const out = input
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  if (!out) return fallback;
  return /^[0-9]/.test(out) ? `c-${out}` : out;
}

export function toCamelCase(input: string, fallback = 'layer'): string {
  const pascal = toPascalCase(input, fallback);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function applyColorOpacity(color: string, opacity: number): string {
  if (opacity >= 0.999) return color;
  const clean = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(1, 3), 16);
    const g = parseInt(clean.slice(3, 5), 16);
    const b = parseInt(clean.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity))})`;
  }
  return color;
}

export function paintToCssBackground(paint: Paint | undefined): string | null {
  if (!paint || !paint.visible) return null;
  if (paint.type === 'solid') return applyColorOpacity(paint.color, paint.opacity);
  return `linear-gradient(${paint.angle}deg, ${applyColorOpacity(paint.startColor, paint.opacity)}, ${applyColorOpacity(paint.endColor, paint.opacity)})`;
}

export function paintToPrimaryHex(paint: Paint | undefined, fallback = '#6366f1'): string {
  if (!paint || !paint.visible) return fallback;
  return paint.type === 'solid' ? paint.color : paint.startColor;
}

export function resolveRootIdsForScope(
  doc: DesignDocument,
  scope: CodegenScope,
  selectedIds: string[] = [],
  pageId?: string,
): string[] {
  const activePage = doc.pages.find((p) => p.id === (pageId ?? doc.activePageId)) ?? doc.pages[0];
  if (scope === 'project') {
    return doc.pages.flatMap((p) => p.rootIds).filter((id) => Boolean(doc.nodes[id]));
  }
  if (scope === 'page') {
    return (activePage?.rootIds ?? []).filter((id) => Boolean(doc.nodes[id]));
  }
  if (scope === 'frame' && selectedIds.length > 0) {
    let cur = doc.nodes[selectedIds[0]];
    while (cur && cur.parentId && doc.nodes[cur.parentId]) {
      cur = doc.nodes[cur.parentId];
    }
    return cur ? [cur.id] : [];
  }
  const validSel = selectedIds.filter((id) => Boolean(doc.nodes[id]));
  if (validSel.length > 0) return validSel;
  return (activePage?.rootIds ?? []).slice(0, 1);
}

export function buildCssTokensContent(doc: DesignDocument): string {
  const lines: string[] = [':root {'];
  for (const style of Object.values(doc.styles ?? {})) {
    if (style.kind === 'color' && style.paint?.type === 'solid') {
      lines.push(`  --style-${toKebabCase(style.name)}: ${style.paint.color};`);
    }
  }
  for (const v of Object.values(doc.variables ?? {})) {
    const val = resolveVariableValue(doc, v.id);
    if (v.aliasOfVarId && doc.variables?.[v.aliasOfVarId]) {
      lines.push(`  --${toKebabCase(v.name)}: var(--${toKebabCase(doc.variables[v.aliasOfVarId]!.name)});`);
    } else if (val !== undefined) {
      const cssVal = typeof val === 'number' && !v.name.includes('opacity') ? `${val}px` : String(val);
      lines.push(`  --${toKebabCase(v.name)}: ${cssVal};`);
    }
  }
  lines.push('}');
  return lines.join('\n');
}

function isCompatibleMappingFramework(mappingFw: CodeConnectMapping['framework'], target: CodegenTarget): boolean {
  if (mappingFw === target) return true;
  const reactFamily = new Set(['react', 'react-ts', 'nextjs', 'tailwind']);
  const rnFamily = new Set(['react-native', 'react-native-ts']);
  if (reactFamily.has(mappingFw) && reactFamily.has(target)) return true;
  if (rnFamily.has(mappingFw) && rnFamily.has(target)) return true;
  return false;
}

export function resolveNodeCodeMapping(
  doc: DesignDocument,
  node: DesignNode,
  target: CodegenTarget,
): { mapping?: CodeConnectMapping; props: Record<string, string | boolean>; warning?: string } {
  if (!node.componentId) return { props: {} };
  const mappings = Object.values(doc.codeMappings ?? {});
  const comp = doc.components[node.componentId];
  const candidate =
    mappings.find((m) => m.componentId === node.componentId && isCompatibleMappingFramework(m.framework, target)) ??
    mappings.find((m) => m.componentId === node.componentId);
  if (!candidate) return { props: {} };

  if (!isCompatibleMappingFramework(candidate.framework, target)) {
    return {
      props: {},
      warning: `Code Connect mapping "${candidate.codeName}" (${candidate.framework}) is not compatible with "${target}"; using generated markup fallback.`,
    };
  }
  if (!candidate.importPath?.trim() || !candidate.codeName?.trim()) {
    return {
      props: {},
      warning: `Broken Code Connect mapping for "${comp?.name ?? node.name}": missing codeName or importPath.`,
    };
  }

  const props: Record<string, string | boolean> = {};
  for (const [vk, vv] of Object.entries(comp?.variantProperties ?? {})) {
    const mappedVal = candidate.variantMap[vk]?.[vv] ?? vv;
    const propName = candidate.propMap[vk] ?? toCamelCase(vk, 'variant');
    props[propName] = mappedVal;
  }
  for (const [pid, pval] of Object.entries(node.componentPropValues ?? {})) {
    const def = comp?.props?.find((p) => p.id === pid);
    const propName = (def ? candidate.propMap[def.name] : undefined) ?? candidate.propMap[pid] ?? toCamelCase(def?.name ?? pid, 'prop');
    props[propName] = pval;
  }
  return { mapping: candidate, props };
}

export function collectCssRuleMap(
  doc: DesignDocument,
  node: DesignNode,
  opts: CodegenOptions,
  isRootLevel: boolean,
): Record<string, string> {
  const decls: Record<string, string> = {
    'box-sizing': 'border-box',
  };
  const parent = node.parentId ? doc.nodes[node.parentId] : null;
  const parentIsAutoLayout = Boolean(parent?.layoutMode && parent.layoutMode !== 'none');

  if (!isRootLevel && !parentIsAutoLayout && node.layoutPositioning !== 'auto') {
    decls.position = 'absolute';
    decls.left = `${Math.round(node.x)}px`;
    decls.top = `${Math.round(node.y)}px`;
  } else if (node.layoutPositioning === 'absolute') {
    decls.position = 'absolute';
    decls.left = `${Math.round(node.x)}px`;
    decls.top = `${Math.round(node.y)}px`;
  } else if ((node.children?.length ?? 0) > 0 && (!node.layoutMode || node.layoutMode === 'none')) {
    decls.position = 'relative';
  }

  const isVector = isInlineVectorNodeType(node.type);

  if (node.sizingHorizontal === 'fill' && parent?.layoutMode === 'horizontal') {
    decls.flex = '1 1 0%';
  } else if (node.sizingHorizontal === 'fill' && parent?.layoutMode === 'vertical') {
    decls['align-self'] = 'stretch';
  } else {
    const cssW = isVector ? Math.max(1, Math.round(node.width)) : Math.round(node.width);
    decls.width = `${cssW}px`;
  }

  if (node.sizingVertical === 'fill' && parent?.layoutMode === 'vertical') {
    decls.flex = '1 1 0%';
  } else if (node.sizingVertical === 'hug') {
    decls['min-height'] = `${Math.round(node.height)}px`;
  } else {
    const cssH = isVector ? Math.max(1, Math.round(node.height)) : Math.round(node.height);
    decls.height = `${cssH}px`;
  }

  if (node.minWidth !== undefined) decls['min-width'] = `${node.minWidth}px`;
  if (node.maxWidth !== undefined) decls['max-width'] = `${node.maxWidth}px`;
  if (node.minHeight !== undefined) decls['min-height'] = `${node.minHeight}px`;
  if (node.maxHeight !== undefined) decls['max-height'] = `${node.maxHeight}px`;

  if (node.rotation) decls.transform = `rotate(${Math.round(node.rotation * 10) / 10}deg)`;
  if (node.opacity < 1) decls.opacity = String(node.opacity);
  if (isVector) {
    decls.display = 'block';
    decls.overflow = 'visible';
  } else {
    if (node.type === 'ellipse') decls['border-radius'] = '9999px';
    else if (node.cornerRadius) decls['border-radius'] = `${node.cornerRadius}px`;
    if (node.clipsContent) decls.overflow = 'hidden';

    const activeFill = node.fills.find((f) => f.visible);
    if (activeFill) {
      const varToken =
        opts.useTokens && node.variableBindings?.fillColor
          ? doc.variables?.[node.variableBindings.fillColor]
          : undefined;
      const styleToken =
        opts.useTokens && node.fillStyleId ? doc.styles?.[node.fillStyleId] : undefined;
      const bgVal = varToken
        ? `var(--${toKebabCase(varToken.name)}, ${paintToCssBackground(activeFill)})`
        : styleToken && styleToken.kind === 'color'
          ? `var(--style-${toKebabCase(styleToken.name)}, ${paintToCssBackground(activeFill)})`
          : paintToCssBackground(activeFill);
      if (bgVal) {
        if (node.type === 'text') decls.color = bgVal;
        else decls.background = bgVal;
      }
    }

    const activeStroke = node.strokes.find((s) => s.visible);
    if (activeStroke) {
      decls.border = `${activeStroke.width}px ${activeStroke.dash?.length ? 'dashed' : 'solid'} ${activeStroke.color}`;
    } else if (node.interactions && node.interactions.length > 0) {
      decls.border = 'none';
    }
  }

  const activeShadow = node.effects.find((e) => e.visible);
  if (activeShadow) {
    if (isVector) {
      decls.filter = `drop-shadow(${activeShadow.offsetX}px ${activeShadow.offsetY}px ${activeShadow.blur}px ${activeShadow.color})`;
    } else {
      decls['box-shadow'] =
        `${activeShadow.offsetX}px ${activeShadow.offsetY}px ${activeShadow.blur}px ${activeShadow.color}`;
    }
  }

  if (node.type === 'text') {
    decls['font-family'] = node.fontFamily ?? 'Inter, system-ui, sans-serif';
    decls['font-size'] = `${node.fontSize ?? 16}px`;
    decls['font-weight'] = String(node.fontWeight ?? 400);
    if (node.lineHeight) decls['line-height'] = String(node.lineHeight);
    if (node.letterSpacing) decls['letter-spacing'] = `${node.letterSpacing}px`;
    if (node.textAlign) decls['text-align'] = node.textAlign;
    if (node.textDecoration && node.textDecoration !== 'none') {
      decls['text-decoration'] = node.textDecoration;
    }
    decls['white-space'] = 'pre-wrap';
    decls.margin = '0';
  } else if (node.characters) {
    decls['font-family'] = node.fontFamily ?? 'Inter, system-ui, sans-serif';
    decls['font-size'] = `${node.fontSize ?? 15}px`;
    decls['font-weight'] = String(node.fontWeight ?? 600);
    decls.color = '#ffffff';
    if (!node.layoutMode || node.layoutMode === 'none') {
      decls.display = 'flex';
      decls['align-items'] = 'center';
      decls['justify-content'] = 'center';
    }
  }
  if (node.interactions && node.interactions.length > 0) {
    decls.cursor = 'pointer';
    if (!node.layoutMode || node.layoutMode === 'none') decls.padding = '0';
  }

  if (node.layoutMode && node.layoutMode !== 'none') {
    const pt = node.paddingTop ?? 16;
    const pr = node.paddingRight ?? 16;
    const pb = node.paddingBottom ?? 16;
    const pl = node.paddingLeft ?? 16;
    decls.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
    if (node.layoutMode === 'grid') {
      decls.display = 'grid';
      decls['grid-template-columns'] = `repeat(${node.gridColumns ?? 2}, minmax(0, 1fr))`;
      decls['column-gap'] = `${node.gridColumnGap ?? node.itemSpacing ?? 12}px`;
      decls['row-gap'] = `${node.itemSpacing ?? 12}px`;
    } else {
      decls.display = 'flex';
      decls['flex-direction'] = node.layoutMode === 'horizontal' ? 'row' : 'column';
      if (node.layoutWrap === 'wrap') decls['flex-wrap'] = 'wrap';
      if (node.primaryAxisAlign) {
        decls['justify-content'] =
          node.primaryAxisAlign === 'start'
            ? 'flex-start'
            : node.primaryAxisAlign === 'end'
              ? 'flex-end'
              : node.primaryAxisAlign;
      }
      if (node.counterAxisAlign) {
        decls['align-items'] =
          node.counterAxisAlign === 'start'
            ? 'flex-start'
            : node.counterAxisAlign === 'end'
              ? 'flex-end'
              : node.counterAxisAlign;
      }
      decls.gap = `${node.itemSpacing ?? 12}px`;
    }
  }

  return decls;
}

// Pure TypeScript PKZIP builder (zero external dependencies)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipArchive(entries: Array<{ path: string; data: string | Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.path.replace(/^\/+/, ''));
    const dataBytes = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
    const sum = crc32(dataBytes);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    localChunks.push(lh, dataBytes);
    centralChunks.push(ch);
    offset += lh.length + dataBytes.length;
  }

  let centralLen = 0;
  for (const c of centralChunks) centralLen += c.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralLen, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralLen + eocd.length);
  let pos = 0;
  for (const l of localChunks) {
    out.set(l, pos);
    pos += l.length;
  }
  for (const c of centralChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(eocd, pos);
  return out;
}
