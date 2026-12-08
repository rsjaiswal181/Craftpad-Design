import { createServer, type Server } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import { createStarterTemplates, type DesignDocument } from '@craftpad/shared';
import { CollaborationHub } from './collab.js';
import { ProjectStore } from './store.js';

export interface CraftPadServerOptions {
  port?: number;
  host?: string;
  dataDir: string;
  clientDistDir?: string;
}

export interface CraftPadServerInstance {
  app: Express;
  server: Server;
  store: ProjectStore;
  hub: CollaborationHub;
  port: number;
  close: () => Promise<void>;
}

export async function startCraftPadServer(
  options: CraftPadServerOptions,
): Promise<CraftPadServerInstance> {
  const store = new ProjectStore(options.dataDir);
  await store.init();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      name: 'craftPadDesign',
      tagline: 'Design. Create. Collaborate.',
    });
  });

  app.get('/api/templates', (_req, res) => {
    const templates = createStarterTemplates().map((t) => ({
      templateId: t.templateId,
      title: t.title,
      subtitle: t.subtitle,
    }));
    res.json({ templates });
  });

  app.get('/api/projects', async (_req, res) => {
    const projects = await store.listProjects();
    res.json({ projects });
  });

  app.post('/api/projects', async (req, res) => {
    const body = req.body as {
      name?: string;
      templateId?: string;
      document?: DesignDocument;
    };
    const project = await store.createProject(body ?? {});
    res.status(201).json({ project });
  });

  app.get('/api/projects/:id', async (req, res) => {
    const project = await store.getProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project });
  });

  app.put('/api/projects/:id', async (req, res) => {
    const existing = await store.getProject(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const body = req.body as Partial<DesignDocument>;
    const updated = await store.saveDocument({
      ...existing,
      ...body,
      id: existing.id,
      version: Math.max(existing.version + 1, body.version ?? existing.version + 1),
    });
    res.json({ project: updated });
  });

  app.delete('/api/projects/:id', async (req, res) => {
    const deleted = await store.deleteProject(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/projects/:id/export', async (req, res) => {
    const project = await store.getProject(req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const safeName = project.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.craftpad"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(project, null, 2));
  });

  if (options.clientDistDir && existsSync(options.clientDistDir)) {
    app.use(express.static(options.clientDistDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(join(options.clientDistDir!, 'index.html'));
    });
  }

  const server = createServer(app);
  const hub = new CollaborationHub(store);
  server.on('upgrade', (request, socket, head) => {
    hub.handleUpgrade(request, socket, head);
  });

  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 4310;

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(requestedPort, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;

  return {
    app,
    server,
    store,
    hub,
    port: actualPort,
    close: async () => {
      await hub.close();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
