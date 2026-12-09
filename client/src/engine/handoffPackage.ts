import {
  buildZipArchive,
  generateDesignCode,
  resolveVariableValue,
  type CodegenTarget,
  type DesignDocument,
} from '@craftpad/shared';
import { exportNodeToSvg, exportPageToSvg } from './export.js';

export function buildTokensJson(doc: DesignDocument): string {
  const tokens: Record<string, unknown> = {
    project: doc.name,
    generatedAt: new Date().toISOString(),
    collections: doc.variableCollections ?? {},
    variables: Object.values(doc.variables ?? {}).map((v) => ({
      id: v.id,
      name: v.name,
      type: v.type,
      collectionId: v.collectionId,
      resolvedValue: resolveVariableValue(doc, v.id),
      valuesByMode: v.valuesByMode,
      ...(v.aliasOfVarId ? { aliasOfVarId: v.aliasOfVarId } : {}),
    })),
    styles: doc.styles ?? {},
  };
  return JSON.stringify(tokens, null, 2);
}

export function buildComponentsDocsMd(doc: DesignDocument): string {
  const lines: string[] = [
    `# Component Library — ${doc.name}`,
    '',
    `Generated on ${new Date().toISOString()} from \`craftPadDesign\`.`,
    '',
  ];
  const comps = Object.values(doc.components);
  if (comps.length === 0) {
    lines.push('_No components defined in this document._');
    return lines.join('\n');
  }
  const mappings = Object.values(doc.codeMappings ?? {});
  for (const comp of comps) {
    const usages = Object.values(doc.nodes).filter(
      (n) => n.type === 'instance' && n.componentId === comp.id,
    ).length;
    const mapping = mappings.find((m) => m.componentId === comp.id);
    lines.push(`## ${comp.name}`);
    lines.push(`- **ID:** \`${comp.id}\``);
    lines.push(`- **Published to Library:** ${comp.publishedToLibrary ? 'Yes' : 'No'}`);
    lines.push(`- **Instances in Document:** ${usages}`);
    if (comp.variantGroup) {
      lines.push(`- **Variant Group:** ${comp.variantGroup}`);
    }
    if (comp.variantProperties && Object.keys(comp.variantProperties).length > 0) {
      lines.push(`- **Variant Properties:** ${JSON.stringify(comp.variantProperties)}`);
    }
    if (comp.props && comp.props.length > 0) {
      lines.push(`- **Exposed Props:** ${comp.props.map((p) => `\`${p.name}: ${p.type}\``).join(', ')}`);
    }
    if (mapping) {
      lines.push(
        `- **Code Connect:** \`import { ${mapping.codeName} } from '${mapping.importPath}'\` (${mapping.framework})`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function buildAnnotationsMd(doc: DesignDocument): string {
  const lines: string[] = [`# Developer Status & Annotations — ${doc.name}`, ''];
  const annotated = Object.values(doc.nodes).filter(
    (n) => (n.devStatus && n.devStatus !== 'none') || (n.devNote && n.devNote.trim()),
  );
  if (annotated.length === 0) {
    lines.push('_No developer status badges or notes recorded._');
  } else {
    for (const n of annotated) {
      lines.push(`- **${n.name}** (\`${n.type}\`, ${Math.round(n.width)}×${Math.round(n.height)}): status=\`${n.devStatus ?? 'none'}\`${n.devNote ? ` — ${n.devNote}` : ''}`);
    }
  }
  return lines.join('\n');
}

export function buildBatchFramesZip(doc: DesignDocument): Uint8Array {
  const entries: Array<{ path: string; data: string | Uint8Array }> = [];
  for (const page of doc.pages) {
    const pSlug = page.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'page';
    entries.push({
      path: `${pSlug}/full-page.svg`,
      data: exportPageToSvg(doc, page.id),
    });
    for (const rid of page.rootIds) {
      const n = doc.nodes[rid];
      if (!n) continue;
      const nSlug = n.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || rid;
      entries.push({
        path: `${pSlug}/${nSlug}.svg`,
        data: exportNodeToSvg(doc, rid),
      });
    }
  }
  return buildZipArchive(entries);
}

export function buildDeveloperHandoffZip(
  doc: DesignDocument,
  target: CodegenTarget = 'react-ts',
): Uint8Array {
  const codeResult = generateDesignCode(doc, {
    target,
    scope: 'project',
    useTokens: true,
    useProjectMappings: true,
  });

  const frames = Object.values(doc.nodes).filter(
    (n) => n.type === 'frame' || n.type === 'component' || n.type === 'section',
  );
  const spec = {
    name: doc.name,
    version: doc.version,
    exportedAt: new Date().toISOString(),
    pages: doc.pages.map((p) => ({ id: p.id, name: p.name, rootCount: p.rootIds.length })),
    frames: frames.map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      layoutMode: f.layoutMode ?? 'none',
      devStatus: f.devStatus ?? 'none',
      devNote: f.devNote ?? '',
    })),
    document: doc,
  };

  const readme = [
    `# Developer Handoff Package — ${doc.name}`,
    '',
    `Exported from **craftPadDesign** (Target: \`${target}\`, Version: \`v${doc.version}\`).`,
    '',
    '## Included Artifacts',
    '- `spec/design-spec.json`: Complete node graph, layout rules, and developer status metadata',
    '- `spec/design-tokens.json`: Color, typography, spacing, radius, and shadow tokens across modes',
    '- `docs/components.md`: Component inventory, usage references, and Code Connect mappings',
    '- `docs/annotations.md`: Developer readiness statuses and implementation notes',
    '- `code/*`: Generated implementation files',
    '- `assets/*.svg`: Exported SVG frames and vector graphics',
    '',
  ].join('\n');

  const entries: Array<{ path: string; data: string | Uint8Array }> = [
    { path: 'README.md', data: readme },
    { path: 'spec/design-spec.json', data: JSON.stringify(spec, null, 2) },
    { path: 'spec/design-tokens.json', data: buildTokensJson(doc) },
    { path: 'docs/components.md', data: buildComponentsDocsMd(doc) },
    { path: 'docs/annotations.md', data: buildAnnotationsMd(doc) },
    ...codeResult.files.map((f) => ({ path: `code/${f.path}`, data: f.content })),
  ];

  for (const page of doc.pages) {
    const slug = page.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || page.id;
    entries.push({
      path: `assets/page-${slug}.svg`,
      data: exportPageToSvg(doc, page.id),
    });
  }
  for (const f of frames.slice(0, 24)) {
    const slug = f.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || f.id;
    entries.push({
      path: `assets/${slug}.svg`,
      data: exportNodeToSvg(doc, f.id),
    });
  }

  return buildZipArchive(entries);
}
