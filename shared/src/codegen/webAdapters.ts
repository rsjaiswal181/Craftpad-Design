import type { DesignDocument, DesignNode } from '../types.js';
import { buildInlineSvgMarkup, isInlineVectorNodeType } from '../svg.js';
import {
  buildCssTokensContent,
  collectCssRuleMap,
  escapeHtml,
  resolveNodeCodeMapping,
  toKebabCase,
  toPascalCase,
  type CodegenOptions,
  type GeneratedFile,
} from './ir.js';

function semanticTag(node: DesignNode): string {
  if (node.type === 'text') {
    return (node.fontSize ?? 16) >= 24 ? 'h2' : 'p';
  }
  if (node.type === 'image') return 'img';
  if (node.interactions && node.interactions.length > 0) return 'button';
  if (node.type === 'section') return 'section';
  return 'div';
}

function classForNode(node: DesignNode, used: Map<string, number>): string {
  const base = toKebabCase(node.name, node.type);
  const count = used.get(base) ?? 0;
  used.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function toTailwindClasses(doc: DesignDocument, node: DesignNode, isRoot: boolean): string {
  const cls: string[] = [];
  const parent = node.parentId ? doc.nodes[node.parentId] : null;
  const parentFlow = Boolean(parent?.layoutMode && parent.layoutMode !== 'none');

  if (!isRoot && !parentFlow) cls.push('absolute');
  else if (node.layoutPositioning === 'absolute') cls.push('absolute');
  else if ((node.children?.length ?? 0) > 0 && (!node.layoutMode || node.layoutMode === 'none')) {
    cls.push('relative');
  }

  if (node.layoutMode === 'horizontal') cls.push('flex', 'flex-row');
  else if (node.layoutMode === 'vertical') cls.push('flex', 'flex-col');
  else if (node.layoutMode === 'grid') cls.push('grid', `grid-cols-${node.gridColumns ?? 2}`);
  if (node.layoutWrap === 'wrap') cls.push('flex-wrap');
  if (node.layoutMode && node.layoutMode !== 'none') {
    cls.push(`gap-[${node.itemSpacing ?? 12}px]`);
    cls.push(`p-[${node.paddingTop ?? 16}px]`);
  }

  const isVector = isInlineVectorNodeType(node.type);
  const twW = isVector ? Math.max(1, Math.round(node.width)) : Math.round(node.width);
  const twH = isVector ? Math.max(1, Math.round(node.height)) : Math.round(node.height);
  cls.push(node.sizingHorizontal === 'fill' ? 'w-full' : `w-[${twW}px]`);
  cls.push(node.sizingVertical === 'fill' ? 'flex-1' : `h-[${twH}px]`);
  if (isVector) {
    cls.push('block', 'overflow-visible');
  } else {
    if (node.type === 'ellipse') cls.push('rounded-full');
    else if (node.cornerRadius) cls.push(`rounded-[${node.cornerRadius}px]`);

    const fill = node.fills.find((f) => f.visible);
    if (fill?.type === 'solid') {
      cls.push(node.type === 'text' ? `text-[${fill.color}]` : `bg-[${fill.color}]`);
    }
    const stroke = node.strokes.find((s) => s.visible);
    if (stroke) cls.push(`border-[${stroke.width}px]`, `border-[${stroke.color}]`);
  }
  if (node.type === 'text') {
    cls.push(`text-[${node.fontSize ?? 16}px]`, `font-[${node.fontWeight ?? 400}]`);
    if (node.textAlign) cls.push(`text-${node.textAlign}`);
  }
  if (node.clipsContent) cls.push('overflow-hidden');
  return cls.join(' ');
}

export function generateWebCode(
  doc: DesignDocument,
  rootIds: string[],
  opts: CodegenOptions,
): { files: GeneratedFile[]; previewHtml: string; warnings: string[] } {
  const warnings: string[] = [];
  const usedClasses = new Map<string, number>();
  const classNames = new Map<string, string>();
  const cssRules: string[] = [];

  const registerTree = (nodeId: string, isRoot: boolean) => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return;
    const cls = classForNode(node, usedClasses);
    classNames.set(nodeId, cls);
    const decls = collectCssRuleMap(doc, node, opts, isRoot);
    const body = Object.entries(decls)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
    cssRules.push(`.${cls} {\n${body}\n}`);
    for (const cid of node.children ?? []) {
      registerTree(cid, false);
    }
  };
  for (const rid of rootIds) registerTree(rid, true);

  const tokensCss = buildCssTokensContent(doc);
  const fullCss = `${tokensCss}\n\n${cssRules.join('\n\n')}`;

  const renderHtml = (nodeId: string, indent = 2, jsx = false, useTw = false, isRoot = false): string => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return '';
    const pad = ' '.repeat(indent);
    const tag = semanticTag(node);
    const clsAttr = jsx ? 'className' : 'class';
    const clsVal = useTw ? toTailwindClasses(doc, node, isRoot) : (classNames.get(nodeId) ?? 'layer');

    if (isInlineVectorNodeType(node.type)) {
      if (tag === 'button') {
        const innerSvg = buildInlineSvgMarkup(node, { jsx, omitClass: true });
        return `${pad}<button type="button" ${clsAttr}="${clsVal}" aria-label="${escapeHtml(node.name)}">${innerSvg}</button>`;
      }
      return `${pad}${buildInlineSvgMarkup(node, { jsx, classAttr: clsAttr, className: clsVal })}`;
    }
    if (tag === 'img') {
      const src = node.imageUrl ? escapeHtml(node.imageUrl) : '';
      return `${pad}<img ${clsAttr}="${clsVal}" src="${src}" alt="${escapeHtml(node.name)}" />`;
    }
    if (tag === 'button') {
      const childrenStr = (node.children ?? [])
        .map((cid) => renderHtml(cid, indent + 2, jsx, useTw, false))
        .filter(Boolean)
        .join('\n');
      const inner = node.characters ? escapeHtml(node.characters) : childrenStr;
      return childrenStr
        ? `${pad}<button type="button" ${clsAttr}="${clsVal}" aria-label="${escapeHtml(node.name)}">\n${childrenStr}\n${pad}</button>`
        : `${pad}<button type="button" ${clsAttr}="${clsVal}" aria-label="${escapeHtml(node.name)}">${inner}</button>`;
    }
    if (node.type === 'text') {
      return `${pad}<${tag} ${clsAttr}="${clsVal}">${escapeHtml(node.characters ?? '')}</${tag}>`;
    }
    const children = (node.children ?? [])
      .map((cid) => renderHtml(cid, indent + 2, jsx, useTw, false))
      .filter(Boolean)
      .join('\n');
    if (!children) {
      return `${pad}<${tag} ${clsAttr}="${clsVal}" aria-label="${escapeHtml(node.name)}"></${tag}>`;
    }
    return `${pad}<${tag} ${clsAttr}="${clsVal}">\n${children}\n${pad}</${tag}>`;
  };

  const htmlBody = rootIds.map((rid) => renderHtml(rid, 4, false, false, true)).join('\n');
  const previewHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.name)}</title>
  <style>\n${fullCss}\n  </style>
</head>
<body style="margin:0;padding:16px;background:#0f172a;font-family:Inter,system-ui,sans-serif;">
${htmlBody}
</body>
</html>`;

  const connectedImports = new Map<string, Set<string>>();
  const renderConnectedJsx = (nodeId: string, indent = 6, useTw = false, isRoot = false): string => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return '';
    const pad = ' '.repeat(indent);
    if (opts.useProjectMappings && node.componentId) {
      const resolved = resolveNodeCodeMapping(doc, node, opts.target);
      if (resolved.warning && !warnings.includes(resolved.warning)) warnings.push(resolved.warning);
      if (resolved.mapping) {
        const set = connectedImports.get(resolved.mapping.importPath) ?? new Set<string>();
        set.add(resolved.mapping.codeName);
        connectedImports.set(resolved.mapping.importPath, set);
        const attrPairs = Object.entries(resolved.props).map(([k, v]) =>
          typeof v === 'boolean' ? (v ? k : `${k}={false}`) : `${k}="${escapeHtml(String(v))}"`,
        );
        const propsStr = attrPairs.length > 0 ? ' ' + attrPairs.join(' ') : '';
        return `${pad}<${resolved.mapping.codeName}${propsStr} />`;
      }
    }
    const tag = semanticTag(node);
    const clsVal = useTw ? toTailwindClasses(doc, node, isRoot) : (classNames.get(nodeId) ?? 'layer');
    if (isInlineVectorNodeType(node.type)) {
      if (tag === 'button') {
        const innerSvg = buildInlineSvgMarkup(node, { jsx: true, omitClass: true });
        return `${pad}<button type="button" className="${clsVal}" aria-label="${escapeHtml(node.name)}">${innerSvg}</button>`;
      }
      return `${pad}${buildInlineSvgMarkup(node, { jsx: true, classAttr: 'className', className: clsVal })}`;
    }
    if (tag === 'img') {
      const src = node.imageUrl ? escapeHtml(node.imageUrl) : '';
      return `${pad}<img className="${clsVal}" src="${src}" alt="${escapeHtml(node.name)}" />`;
    }
    if (node.type === 'text') {
      return `${pad}<${tag} className="${clsVal}">${escapeHtml(node.characters ?? '')}</${tag}>`;
    }
    const children = (node.children ?? [])
      .map((cid) => renderConnectedJsx(cid, indent + 2, useTw, false))
      .filter(Boolean)
      .join('\n');
    if (tag === 'button') {
      const inner = node.characters ? escapeHtml(node.characters) : children;
      return children
        ? `${pad}<button type="button" className="${clsVal}" aria-label="${escapeHtml(node.name)}">\n${children}\n${pad}</button>`
        : `${pad}<button type="button" className="${clsVal}" aria-label="${escapeHtml(node.name)}">${inner}</button>`;
    }
    if (!children) {
      return `${pad}<${tag} className="${clsVal}" aria-label="${escapeHtml(node.name)}"></${tag}>`;
    }
    return `${pad}<${tag} className="${clsVal}">\n${children}\n${pad}</${tag}>`;
  };

  const compName = toPascalCase(doc.name, 'DesignView');
  const jsxBody = rootIds
    .map((rid) => renderConnectedJsx(rid, 6, opts.target === 'tailwind', true))
    .join('\n');
  const connectedImportHeader = [...connectedImports.entries()]
    .map(([path, names]) => `import { ${[...names].sort().join(', ')} } from '${path}';`)
    .join('\n');
  const importBlock = connectedImportHeader ? `${connectedImportHeader}\n` : '';

  // Extract standalone component files for any referenced components in scope
  const extraComponentFiles: GeneratedFile[] = [];
  const seenComp = new Set<string>();
  const scanComps = (id: string) => {
    const n = doc.nodes[id];
    if (!n) return;
    if (n.componentId && !seenComp.has(n.componentId)) {
      seenComp.add(n.componentId);
      const comp = doc.components[n.componentId];
      if (comp) {
        const cName = toPascalCase(comp.name, 'ComponentItem');
        const master = doc.nodes[comp.masterNodeId];
        if (master) {
          const markup = renderHtml(
            master.id,
            4,
            opts.target === 'react' || opts.target === 'react-ts' || opts.target === 'nextjs' || opts.target === 'tailwind',
            opts.target === 'tailwind',
            true,
          );
          const ext = opts.target === 'react' ? 'jsx' : opts.target === 'vue' || opts.target === 'nuxt' ? 'vue' : opts.target === 'svelte' ? 'svelte' : 'tsx';
          if (ext === 'tsx' || ext === 'jsx') {
            extraComponentFiles.push({
              path: `components/${cName}.${ext}`,
              language: ext === 'tsx' ? 'tsx' : 'jsx',
              content: `export function ${cName}() {\n  return (\n${markup}\n  );\n}\n`,
            });
          } else if (ext === 'vue') {
            extraComponentFiles.push({
              path: `components/${cName}.vue`,
              language: 'vue',
              content: `<template>\n${renderHtml(master.id, 2, false, false, true)}\n</template>\n`,
            });
          } else if (ext === 'svelte') {
            extraComponentFiles.push({
              path: `components/${cName}.svelte`,
              language: 'svelte',
              content: `${renderHtml(master.id, 0, false, false, true)}\n`,
            });
          }
        }
      }
    }
    n.children?.forEach(scanComps);
  };
  rootIds.forEach(scanComps);

  switch (opts.target) {
    case 'html-css':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: 'index.html',
            language: 'html',
            content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${escapeHtml(doc.name)}</title>\n  <link rel="stylesheet" href="./tokens.css" />\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body>\n${htmlBody}\n</body>\n</html>\n`,
          },
          { path: 'styles.css', language: 'css', content: cssRules.join('\n\n') + '\n' },
          { path: 'tokens.css', language: 'css', content: tokensCss + '\n' },
        ],
      };

    case 'javascript':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: 'index.html',
            language: 'html',
            content: `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>${escapeHtml(doc.name)}</title>\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body>\n  <div id="app"></div>\n  <script type="module" src="./app.js"></script>\n</body>\n</html>\n`,
          },
          {
            path: 'app.js',
            language: 'javascript',
            content: `export function renderDesign(rootEl) {\n  rootEl.innerHTML = \`\n${htmlBody.replaceAll('`', '\\`')}\n  \`;\n}\nconst mount = document.getElementById('app');\nif (mount) renderDesign(mount);\n`,
          },
          { path: 'styles.css', language: 'css', content: fullCss + '\n' },
        ],
      };

    case 'react':
    case 'react-ts': {
      const isTs = opts.target === 'react-ts';
      const ext = isTs ? 'tsx' : 'jsx';
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: `${compName}.${ext}`,
            language: isTs ? 'tsx' : 'jsx',
            content: `${importBlock}import './styles.css';\n\nexport function ${compName}() {\n  return (\n    <div className="craftpad-root">\n${jsxBody}\n    </div>\n  );\n}\n\nexport default ${compName};\n`,
          },
          ...extraComponentFiles,
          { path: 'styles.css', language: 'css', content: fullCss + '\n' },
        ],
      };
    }

    case 'nextjs':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: 'app/page.tsx',
            language: 'tsx',
            content: `'use client';\n${importBlock}import './styles.css';\n\nexport default function ${compName}Page() {\n  return (\n    <main className="craftpad-page">\n${jsxBody}\n    </main>\n  );\n}\n`,
          },
          ...extraComponentFiles,
          { path: 'app/styles.css', language: 'css', content: fullCss + '\n' },
        ],
      };

    case 'tailwind':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: `${compName}.tsx`,
            language: 'tsx',
            content: `${importBlock}export function ${compName}() {\n  return (\n    <div className="relative flex flex-col">\n${jsxBody}\n    </div>\n  );\n}\n`,
          },
          ...extraComponentFiles,
          { path: 'tokens.css', language: 'css', content: tokensCss + '\n' },
        ],
      };

    case 'vue':
    case 'nuxt': {
      const entry = opts.target === 'nuxt' ? 'pages/index.vue' : `${compName}.vue`;
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: entry,
            language: 'vue',
            content: `<template>\n  <main class="craftpad-root">\n${htmlBody}\n  </main>\n</template>\n\n<script setup lang="ts">\n// Generated from craftPadDesign: ${doc.name}\n</script>\n\n<style scoped>\n${cssRules.join('\n\n')}\n</style>\n`,
          },
          ...extraComponentFiles,
          { path: 'tokens.css', language: 'css', content: tokensCss + '\n' },
        ],
      };
    }

    case 'angular':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: `${toKebabCase(doc.name)}.component.ts`,
            language: 'typescript',
            content: `import { Component } from '@angular/core';\n\n@Component({\n  selector: 'app-${toKebabCase(doc.name)}',\n  standalone: true,\n  templateUrl: './${toKebabCase(doc.name)}.component.html',\n  styleUrl: './${toKebabCase(doc.name)}.component.css',\n})\nexport class ${compName}Component {}\n`,
          },
          { path: `${toKebabCase(doc.name)}.component.html`, language: 'html', content: `${htmlBody}\n` },
          { path: `${toKebabCase(doc.name)}.component.css`, language: 'css', content: fullCss + '\n' },
        ],
      };

    case 'svelte':
      return {
        previewHtml,
        warnings,
        files: [
          {
            path: `${compName}.svelte`,
            language: 'svelte',
            content: `<script lang="ts">\n  // Generated from craftPadDesign: ${doc.name}\n</script>\n\n${htmlBody}\n\n<style>\n${fullCss}\n</style>\n`,
          },
          ...extraComponentFiles,
        ],
      };

    default:
      return { files: [], previewHtml, warnings: [`Unsupported web target: ${opts.target}`] };
  }
}
