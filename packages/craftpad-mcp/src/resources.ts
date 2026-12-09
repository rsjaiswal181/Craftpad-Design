import { ResourceTemplate, type McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpProjectAccess } from './storage.js';

export function registerAllResources(server: McpServer, access: McpProjectAccess): void {
  server.registerResource(
    'projects',
    'craftpad://projects',
    {
      title: 'craftPadDesign Projects',
      description: 'Index of authorized design projects in the workspace.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const projects = await access.listProjects();
      return {
        contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(projects, null, 2) }],
      };
    },
  );

  server.registerResource(
    'project',
    new ResourceTemplate('craftpad://project/{projectId}', { list: undefined }),
    {
      title: 'craftPadDesign Project Document',
      description: 'Full JSON document for a project.',
      mimeType: 'application/json',
    },
    async (uri, { projectId }) => {
      const pid = String(projectId ?? '');
      const project = await access.getProject(pid);
      if (!project) throw new Error(`Project "${pid}" not found.`);
      return {
        contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(project, null, 2) }],
      };
    },
  );

  server.registerResource(
    'project-pages',
    new ResourceTemplate('craftpad://project/{projectId}/pages', { list: undefined }),
    {
      title: 'craftPadDesign Project Pages',
      description: 'Pages contained in a project.',
      mimeType: 'application/json',
    },
    async (uri, { projectId }) => {
      const pid = String(projectId ?? '');
      const project = await access.getProject(pid);
      if (!project) throw new Error(`Project "${pid}" not found.`);
      return {
        contents: [
          { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(project.pages, null, 2) },
        ],
      };
    },
  );

  server.registerResource(
    'page',
    new ResourceTemplate('craftpad://page/{pageId}', { list: undefined }),
    {
      title: 'craftPadDesign Page',
      description: 'Resolve a page by pageId across authorized projects.',
      mimeType: 'application/json',
    },
    async (uri, { pageId }) => {
      const targetId = String(pageId ?? '');
      const summaries = await access.listProjects();
      for (const s of summaries) {
        const doc = await access.getProject(s.id);
        const page = doc?.pages.find((p) => p.id === targetId);
        if (page) {
          return {
            contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(page, null, 2) }],
          };
        }
      }
      throw new Error(`Page "${targetId}" not found.`);
    },
  );

  server.registerResource(
    'node',
    new ResourceTemplate('craftpad://node/{nodeId}', { list: undefined }),
    {
      title: 'craftPadDesign Node',
      description: 'Resolve an individual layer node by nodeId.',
      mimeType: 'application/json',
    },
    async (uri, { nodeId }) => {
      const targetId = String(nodeId ?? '');
      const found = await access.findAcrossProjectsByNodeId(targetId);
      if (!found) throw new Error(`Node "${targetId}" not found.`);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify({ projectId: found.doc.id, node: found.node }, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    'tokens',
    new ResourceTemplate('craftpad://tokens/{projectId}', { list: undefined }),
    {
      title: 'craftPadDesign Tokens & Styles',
      description: 'Variables, modes, and design styles for a project.',
      mimeType: 'application/json',
    },
    async (uri, { projectId }) => {
      const pid = String(projectId ?? '');
      const project = await access.getProject(pid);
      if (!project) throw new Error(`Project "${pid}" not found.`);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                collections: project.variableCollections ?? {},
                variables: project.variables ?? {},
                styles: project.styles ?? {},
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerResource(
    'components',
    new ResourceTemplate('craftpad://components/{projectId}', { list: undefined }),
    {
      title: 'craftPadDesign Components',
      description: 'Component definitions for a project.',
      mimeType: 'application/json',
    },
    async (uri, { projectId }) => {
      const pid = String(projectId ?? '');
      const project = await access.getProject(pid);
      if (!project) throw new Error(`Project "${pid}" not found.`);
      return {
        contents: [
          { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(project.components, null, 2) },
        ],
      };
    },
  );

  server.registerResource(
    'assets',
    new ResourceTemplate('craftpad://assets/{projectId}', { list: undefined }),
    {
      title: 'craftPadDesign Assets',
      description: 'Image and vector asset nodes in a project.',
      mimeType: 'application/json',
    },
    async (uri, { projectId }) => {
      const pid = String(projectId ?? '');
      const project = await access.getProject(pid);
      if (!project) throw new Error(`Project "${pid}" not found.`);
      const assets = Object.values(project.nodes)
        .filter((n) => n.type === 'image' || n.type === 'path')
        .map((n) => ({ id: n.id, name: n.name, type: n.type, width: n.width, height: n.height }));
      return {
        contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(assets, null, 2) }],
      };
    },
  );
}
