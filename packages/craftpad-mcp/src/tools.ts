import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  applyOperation,
  createId,
  generateDesignCode,
  isSafeIdentifier,
  parseCraftpadInterchange,
  type CodegenTarget,
  type DesignDocument,
  type DesignNode,
} from '@craftpad/shared';
import {
  buildNodeSubtreeTree,
  McpSecurityError,
  serializeNodeSvg,
  type McpProjectAccess,
} from './storage.js';

function textJson(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

function toolError(err: unknown) {
  const message = err instanceof Error ? err.message : 'Unexpected MCP tool error';
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

function getAllColors(doc: DesignDocument) {
  const palette = new Map<string, number>();
  for (const n of Object.values(doc.nodes)) {
    for (const f of n.fills) {
      if (f.visible && f.type === 'solid') {
        palette.set(f.color, (palette.get(f.color) ?? 0) + 1);
      } else if (f.visible && f.type === 'linear-gradient') {
        palette.set(f.startColor, (palette.get(f.startColor) ?? 0) + 1);
        palette.set(f.endColor, (palette.get(f.endColor) ?? 0) + 1);
      }
    }
    for (const s of n.strokes) {
      if (s.visible) palette.set(s.color, (palette.get(s.color) ?? 0) + 1);
    }
  }
  return [...palette.entries()].map(([color, usages]) => ({ color, usages }));
}

function getTypographySummary(doc: DesignDocument) {
  return Object.values(doc.nodes)
    .filter((n) => n.type === 'text')
    .map((n) => ({
      id: n.id,
      name: n.name,
      characters: n.characters ?? '',
      fontFamily: n.fontFamily ?? 'Inter, system-ui, sans-serif',
      fontSize: n.fontSize ?? 16,
      fontWeight: n.fontWeight ?? 400,
      lineHeight: n.lineHeight ?? 1.4,
      letterSpacing: n.letterSpacing ?? 0,
      textAlign: n.textAlign ?? 'left',
    }));
}

function findPageContainingNode(doc: DesignDocument, nodeId: string): string | null {
  for (const p of doc.pages) {
    const stack = [...p.rootIds];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (cur === nodeId) return p.id;
      const n = doc.nodes[cur];
      if (n?.children) stack.push(...n.children);
    }
  }
  return null;
}

function computeAbsolutePos(doc: DesignDocument, nodeId: string): { x: number; y: number; width: number; height: number } | null {
  const target = doc.nodes[nodeId];
  if (!target) return null;
  let ax = target.x;
  let ay = target.y;
  let cur = target.parentId;
  while (cur) {
    const parent = doc.nodes[cur];
    if (!parent) break;
    ax += parent.x;
    ay += parent.y;
    cur = parent.parentId;
  }
  return { x: ax, y: ay, width: target.width, height: target.height };
}

export function registerAllTools(server: McpServer, access: McpProjectAccess): void {
  const safeIdSchema = z.string().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/);

  const loadProjectOrThrow = async (projectId: string): Promise<DesignDocument> => {
    const doc = await access.getProject(projectId);
    if (!doc) throw new McpSecurityError(404, `Project "${projectId}" not found.`);
    return doc;
  };

  // --- Document Tools ---
  server.registerTool(
    'list_projects',
    {
      description: 'List all authorized craftPadDesign projects available in the workspace.',
      inputSchema: {},
    },
    async () => {
      try {
        return textJson({ projects: await access.listProjects() });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_project',
    {
      description: 'Retrieve the full DesignDocument JSON structure for a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        return textJson({ project: await loadProjectOrThrow(projectId) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'list_pages',
    {
      description: 'List all pages within a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        return textJson({
          activePageId: doc.activePageId,
          pages: doc.pages.map((p) => ({
            id: p.id,
            name: p.name,
            backgroundColor: p.backgroundColor,
            rootCount: p.rootIds.length,
          })),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_page',
    {
      description: 'Inspect a specific page and its top-level layer hierarchy.',
      inputSchema: { projectId: safeIdSchema, pageId: safeIdSchema },
    },
    async ({ projectId, pageId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const page = doc.pages.find((p) => p.id === pageId);
        if (!page) throw new McpSecurityError(404, `Page "${pageId}" not found.`);
        return textJson({
          page,
          tree: page.rootIds.map((rid) => buildNodeSubtreeTree(doc, rid)).filter(Boolean),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_document_summary',
    {
      description: 'Return structural counts, components, design tokens, and top frames of a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const nodes = Object.values(doc.nodes);
        return textJson({
          id: doc.id,
          name: doc.name,
          version: doc.version,
          updatedAt: doc.updatedAt,
          pageCount: doc.pages.length,
          nodeCount: nodes.length,
          frameCount: nodes.filter((n) => n.type === 'frame' || n.type === 'section').length,
          componentCount: Object.keys(doc.components).length,
          variableCount: Object.keys(doc.variables ?? {}).length,
          frames: nodes
            .filter((n) => n.type === 'frame' || n.type === 'section')
            .map((f) => ({
              id: f.id,
              name: f.name,
              width: f.width,
              height: f.height,
              devStatus: f.devStatus ?? 'none',
            })),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  // --- Design Inspection Tools ---
  server.registerTool(
    'get_node',
    {
      description: 'Get full raw node properties for a specific node inside a project.',
      inputSchema: { projectId: safeIdSchema, nodeId: safeIdSchema },
    },
    async ({ projectId, nodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const node = doc.nodes[nodeId];
        if (!node) throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
        return textJson({ node, pageId: findPageContainingNode(doc, nodeId) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_node_tree',
    {
      description: 'Get the nested hierarchy subtree rooted at nodeId or active page.',
      inputSchema: { projectId: safeIdSchema, nodeId: safeIdSchema.optional() },
    },
    async ({ projectId, nodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        if (nodeId) {
          const tree = buildNodeSubtreeTree(doc, nodeId);
          if (!tree) throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
          return textJson({ tree });
        }
        const page = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
        return textJson({
          pageId: page?.id,
          roots: (page?.rootIds ?? []).map((rid) => buildNodeSubtreeTree(doc, rid)).filter(Boolean),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_selected_design',
    {
      description: 'Retrieve the target frame or node design specification (defaults to first frame on active page).',
      inputSchema: { projectId: safeIdSchema, nodeId: safeIdSchema.optional() },
    },
    async ({ projectId, nodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const page = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
        const targetId = nodeId ?? page?.rootIds[0];
        if (!targetId || !doc.nodes[targetId]) {
          throw new McpSecurityError(404, 'No frame or layer found to inspect.');
        }
        return textJson({
          node: doc.nodes[targetId],
          subtree: buildNodeSubtreeTree(doc, targetId),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_frame_details',
    {
      description: 'Return layout, auto-layout, constraints, children, and dev status for a frame.',
      inputSchema: { projectId: safeIdSchema, frameId: safeIdSchema },
    },
    async ({ projectId, frameId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const frame = doc.nodes[frameId];
        if (!frame) throw new McpSecurityError(404, `Frame "${frameId}" not found.`);
        return textJson({
          frame,
          children: (frame.children ?? []).map((cid) => doc.nodes[cid]).filter(Boolean),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_layout_properties',
    {
      description: 'Inspect Auto Layout, sizing modes, padding, gap, alignment, and constraints for a node.',
      inputSchema: { projectId: safeIdSchema, nodeId: safeIdSchema },
    },
    async ({ projectId, nodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const n = doc.nodes[nodeId];
        if (!n) throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
        return textJson({
          id: n.id,
          name: n.name,
          x: n.x,
          y: n.y,
          width: n.width,
          height: n.height,
          layoutMode: n.layoutMode ?? 'none',
          layoutWrap: n.layoutWrap ?? 'nowrap',
          itemSpacing: n.itemSpacing ?? 0,
          padding: {
            top: n.paddingTop ?? 0,
            right: n.paddingRight ?? 0,
            bottom: n.paddingBottom ?? 0,
            left: n.paddingLeft ?? 0,
          },
          primaryAxisAlign: n.primaryAxisAlign ?? 'start',
          counterAxisAlign: n.counterAxisAlign ?? 'start',
          sizingHorizontal: n.sizingHorizontal ?? 'fixed',
          sizingVertical: n.sizingVertical ?? 'fixed',
          constraints: n.constraints ?? { horizontal: 'min', vertical: 'min' },
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_typography',
    {
      description: 'List all typography definitions and text nodes in a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        return textJson({ textLayers: getTypographySummary(doc) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_colors',
    {
      description: 'Extract unique solid and gradient fill/stroke colors used in a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        return textJson({ colors: getAllColors(doc) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_design_tokens',
    {
      description: 'Return variable collections, variables across modes, and shared styles.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        return textJson({
          collections: Object.values(doc.variableCollections ?? {}),
          variables: Object.values(doc.variables ?? {}),
          styles: Object.values(doc.styles ?? {}),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_component_details',
    {
      description: 'Inspect components, variants, exposed properties, and instance counts.',
      inputSchema: { projectId: safeIdSchema, componentId: safeIdSchema.optional() },
    },
    async ({ projectId, componentId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        if (componentId) {
          const comp = doc.components[componentId];
          if (!comp) throw new McpSecurityError(404, `Component "${componentId}" not found.`);
          const instances = Object.values(doc.nodes).filter(
            (n) => n.type === 'instance' && n.componentId === componentId,
          );
          return textJson({ component: comp, instanceCount: instances.length });
        }
        return textJson({ components: Object.values(doc.components) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_prototype_details',
    {
      description: 'Return all prototype triggers, actions, target frames, and animations.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const interactions = Object.values(doc.nodes)
          .filter((n) => Array.isArray(n.interactions) && n.interactions.length > 0)
          .map((n) => ({ nodeId: n.id, nodeName: n.name, interactions: n.interactions }));
        return textJson({ interactions });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'measure_nodes',
    {
      description: 'Measure horizontal and vertical distances between two nodes on the canvas.',
      inputSchema: { projectId: safeIdSchema, fromNodeId: safeIdSchema, toNodeId: safeIdSchema },
    },
    async ({ projectId, fromNodeId, toNodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const a = computeAbsolutePos(doc, fromNodeId);
        const b = computeAbsolutePos(doc, toNodeId);
        if (!a || !b) throw new McpSecurityError(404, 'One or both nodes were not found.');
        const gapLeft = Math.max(0, b.x - (a.x + a.width));
        const gapRight = Math.max(0, a.x - (b.x + b.width));
        const gapTop = Math.max(0, b.y - (a.y + a.height));
        const gapBottom = Math.max(0, a.y - (b.y + b.height));
        return textJson({
          from: { id: fromNodeId, ...a },
          to: { id: toNodeId, ...b },
          horizontalDistance: Math.max(gapLeft, gapRight),
          verticalDistance: Math.max(gapTop, gapBottom),
          deltaX: b.x - a.x,
          deltaY: b.y - a.y,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  // --- Asset Tools ---
  server.registerTool(
    'list_assets',
    {
      description: 'List exportable image nodes and vector SVG paths in a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const assets = Object.values(doc.nodes)
          .filter((n) => n.type === 'image' || n.type === 'path' || n.type === 'component')
          .map((n) => ({
            nodeId: n.id,
            name: n.name,
            type: n.type,
            width: n.width,
            height: n.height,
            hasEmbeddedImage: Boolean(n.imageUrl),
          }));
        return textJson({ assets });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_asset',
    {
      description: 'Fetch image metadata or serialized SVG representation for a single asset node.',
      inputSchema: { projectId: safeIdSchema, nodeId: safeIdSchema },
    },
    async ({ projectId, nodeId }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const node = doc.nodes[nodeId];
        if (!node) throw new McpSecurityError(404, `Asset node "${nodeId}" not found.`);
        return textJson({
          nodeId: node.id,
          name: node.name,
          type: node.type,
          imageUrl: node.imageUrl,
          svg: serializeNodeSvg(doc, nodeId),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'export_asset',
    {
      description: 'Export SVG markup (or data URI asset descriptor) for a node.',
      inputSchema: {
        projectId: safeIdSchema,
        nodeId: safeIdSchema,
        format: z.enum(['svg', 'json']).default('svg'),
      },
    },
    async ({ projectId, nodeId, format }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const node = doc.nodes[nodeId];
        if (!node) throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
        if (format === 'json') return textJson({ node });
        return textJson({ nodeId, format: 'svg', content: serializeNodeSvg(doc, nodeId) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'export_selected_assets',
    {
      description: 'Batch export SVG/asset data for multiple node IDs.',
      inputSchema: { projectId: safeIdSchema, nodeIds: z.array(safeIdSchema).min(1).max(30) },
    },
    async ({ projectId, nodeIds }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const exported = nodeIds
          .filter((id) => Boolean(doc.nodes[id]))
          .map((id) => ({
            nodeId: id,
            name: doc.nodes[id]!.name,
            svg: serializeNodeSvg(doc, id),
          }));
        return textJson({ assets: exported });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  // --- Code Generation Tools (10 Framework Tools) ---
  const codegenTargets: Array<[string, CodegenTarget, string]> = [
    ['generate_react', 'react-ts', 'Generate React + TypeScript code for a node, frame, or page.'],
    ['generate_nextjs', 'nextjs', 'Generate Next.js App Router component code.'],
    ['generate_html_css', 'html-css', 'Generate semantic HTML & CSS output.'],
    ['generate_vue', 'vue', 'Generate Vue 3 Single File Component code.'],
    ['generate_angular', 'angular', 'Generate Angular standalone component code.'],
    ['generate_svelte', 'svelte', 'Generate Svelte component code.'],
    ['generate_react_native', 'react-native-ts', 'Generate React Native TypeScript component code.'],
    ['generate_flutter', 'flutter', 'Generate Flutter / Dart widget code.'],
    ['generate_swiftui', 'swiftui', 'Generate SwiftUI View code.'],
    ['generate_jetpack_compose', 'jetpack-compose', 'Generate Android Jetpack Compose @Composable code.'],
  ];

  for (const [toolName, target, description] of codegenTargets) {
    server.registerTool(
      toolName,
      {
        description,
        inputSchema: {
          projectId: safeIdSchema,
          nodeId: safeIdSchema.optional(),
          includeTokens: z.boolean().default(true),
        },
      },
      async ({ projectId, nodeId, includeTokens }) => {
        try {
          const doc = await loadProjectOrThrow(projectId);
          const result = generateDesignCode(doc, {
            target,
            scope: nodeId ? 'selection' : 'page',
            selectedIds: nodeId ? [nodeId] : undefined,
            useTokens: includeTokens,
            useProjectMappings: true,
          });
          return textJson(result);
        } catch (err) {
          return toolError(err);
        }
      },
    );
  }

  // --- Code Connect / Project Integration Tools ---
  server.registerTool(
    'list_code_mappings',
    {
      description: 'List configured Code Connect mappings linking design components to code files.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = (await loadProjectOrThrow(projectId)) as DesignDocument & {
          codeMappings?: Record<string, unknown>;
        };
        return textJson({ mappings: Object.values(doc.codeMappings ?? {}) });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'get_component_mapping',
    {
      description: 'Retrieve Code Connect mapping for a single component ID.',
      inputSchema: { projectId: safeIdSchema, componentId: safeIdSchema },
    },
    async ({ projectId, componentId }) => {
      try {
        const doc = (await loadProjectOrThrow(projectId)) as DesignDocument & {
          codeMappings?: Record<string, unknown>;
        };
        const mapping = Object.values(doc.codeMappings ?? {}).find(
          (m) => (m as { componentId?: string }).componentId === componentId,
        );
        return textJson({ mapped: Boolean(mapping), mapping: mapping ?? null });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'validate_design_mapping',
    {
      description: 'Validate Code Connect mappings in a project against defined components and import paths.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = (await loadProjectOrThrow(projectId)) as DesignDocument & {
          codeMappings?: Record<string, { componentId: string; codeName: string; importPath: string }>;
        };
        const mappings = Object.values(doc.codeMappings ?? {});
        const issues: Array<{ componentId: string; issue: string }> = [];
        for (const m of mappings) {
          if (!doc.components[m.componentId]) {
            issues.push({ componentId: m.componentId, issue: 'Referenced componentId does not exist.' });
          }
          if (!m.importPath?.trim() || !m.codeName?.trim()) {
            issues.push({ componentId: m.componentId, issue: 'Missing codeName or importPath.' });
          }
        }
        return textJson({
          valid: issues.length === 0,
          totalMappings: mappings.length,
          issues,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'compare_design_to_code',
    {
      description: 'Compare component coverage and connected code mappings across a project.',
      inputSchema: { projectId: safeIdSchema },
    },
    async ({ projectId }) => {
      try {
        const doc = (await loadProjectOrThrow(projectId)) as DesignDocument & {
          codeMappings?: Record<string, { componentId: string }>;
        };
        const comps = Object.values(doc.components);
        const mappedIds = new Set(Object.values(doc.codeMappings ?? {}).map((m) => m.componentId));
        return textJson({
          totalComponents: comps.length,
          connectedComponents: comps.filter((c) => mappedIds.has(c.id)).map((c) => c.name),
          unmappedComponents: comps.filter((c) => !mappedIds.has(c.id)).map((c) => c.name),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  // --- Authorized Write Operations (Read-Only Default + Explicit Approval Required) ---
  server.registerTool(
    'create_design_from_json',
    {
      description: 'Create or import a project from DesignDocument or .craftpad.json interchange JSON (requires write permission + explicitApproval).',
      inputSchema: {
        documentJson: z.record(z.string(), z.unknown()),
        explicitApproval: z.boolean().default(false),
      },
    },
    async ({ documentJson, explicitApproval }) => {
      try {
        const parsed = parseCraftpadInterchange(documentJson);
        if (!parsed) throw new McpSecurityError(400, 'Invalid craftPadDesign / interchange JSON payload.');
        const saved = await access.saveProjectAuthorized(parsed.document, explicitApproval);
        return textJson({ projectId: saved.id, name: saved.name });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'create_frame',
    {
      description: 'Add a new frame to an existing project (requires write permission + explicitApproval).',
      inputSchema: {
        projectId: safeIdSchema,
        name: z.string().min(1).max(80),
        x: z.number().finite(),
        y: z.number().finite(),
        width: z.number().finite().min(16).max(10000),
        height: z.number().finite().min(16).max(10000),
        backgroundColor: z.string().default('#ffffff'),
        explicitApproval: z.boolean().default(false),
      },
    },
    async ({ projectId, name, x, y, width, height, backgroundColor, explicitApproval }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        const frameId = createId('frame');
        const frame: DesignNode = {
          id: frameId,
          type: 'frame',
          name,
          parentId: null,
          x,
          y,
          width,
          height,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          clipsContent: true,
          fills: [{ type: 'solid', color: backgroundColor, opacity: 1, visible: true }],
          strokes: [],
          effects: [],
          children: [],
        };
        const updated = applyOperation(doc, { type: 'add_node', pageId: doc.activePageId, node: frame });
        const saved = await access.saveProjectAuthorized(updated, explicitApproval);
        return textJson({ projectId: saved.id, frameId, version: saved.version });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'create_component',
    {
      description: 'Promote an existing frame or node to a reusable component (requires write permission + explicitApproval).',
      inputSchema: {
        projectId: safeIdSchema,
        nodeId: safeIdSchema,
        componentName: z.string().min(1).max(80),
        explicitApproval: z.boolean().default(false),
      },
    },
    async ({ projectId, nodeId, componentName, explicitApproval }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        if (!doc.nodes[nodeId] || !isSafeIdentifier(nodeId)) {
          throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
        }
        const compId = createId('comp');
        const pageId = findPageContainingNode(doc, nodeId) ?? doc.activePageId;
        const updated = applyOperation(doc, {
          type: 'create_component',
          pageId,
          nodeId,
          component: {
            id: compId,
            name: componentName,
            masterNodeId: nodeId,
            pageId,
          },
        });
        const saved = await access.saveProjectAuthorized(updated, explicitApproval);
        return textJson({ projectId: saved.id, componentId: compId, version: saved.version });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    'update_node_properties',
    {
      description: 'Update safe visual properties on a node (requires write permission + explicitApproval).',
      inputSchema: {
        projectId: safeIdSchema,
        nodeId: safeIdSchema,
        patch: z.object({
          name: z.string().min(1).max(80).optional(),
          x: z.number().finite().optional(),
          y: z.number().finite().optional(),
          width: z.number().finite().min(1).max(20000).optional(),
          height: z.number().finite().min(1).max(20000).optional(),
          opacity: z.number().min(0).max(1).optional(),
          characters: z.string().max(5000).optional(),
          devNote: z.string().max(500).optional(),
        }),
        explicitApproval: z.boolean().default(false),
      },
    },
    async ({ projectId, nodeId, patch, explicitApproval }) => {
      try {
        const doc = await loadProjectOrThrow(projectId);
        if (!doc.nodes[nodeId]) throw new McpSecurityError(404, `Node "${nodeId}" not found.`);
        const updated = applyOperation(doc, { type: 'update_node', nodeId, patch });
        const saved = await access.saveProjectAuthorized(updated, explicitApproval);
        return textJson({ projectId: saved.id, node: saved.nodes[nodeId], version: saved.version });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
