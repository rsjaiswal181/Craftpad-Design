import { createServer, type Server } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  createStarterTemplates,
  isSafeIdentifier,
  parseCraftpadInterchange,
  parseSvgToDocument,
  validateDesignDocument,
  type DesignDocument,
} from '@craftpad/shared';
import {
  extractAuthToken,
  isAllowedOrigin,
  SESSION_COOKIE_NAME,
  SessionManager,
  type AuthenticatedUser,
} from './auth.js';
import { CollaborationHub } from './collab.js';
import {
  FigmaImportError,
  importFromFigmaApi,
  retryFigmaAssets,
  type FetchLike,
} from './figma.js';
import { ProjectStore } from './store.js';

export interface CraftPadServerOptions {
  port?: number;
  host?: string;
  dataDir: string;
  clientDistDir?: string;
  sessionSecret?: string;
  allowedOrigins?: string[];
  figmaFetch?: FetchLike;
}

export interface CraftPadServerInstance {
  app: Express;
  server: Server;
  store: ProjectStore;
  hub: CollaborationHub;
  sessions: SessionManager;
  port: number;
  close: () => Promise<void>;
}

interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function startCraftPadServer(
  options: CraftPadServerOptions,
): Promise<CraftPadServerInstance> {
  const store = new ProjectStore(options.dataDir);
  await store.init();

  const sessions = new SessionManager(options.sessionSecret ?? process.env.CRAFTPAD_SESSION_SECRET);
  const extraOrigins = [
    ...(options.allowedOrigins ?? []),
    ...(process.env.CRAFTPAD_ALLOWED_ORIGINS
      ? process.env.CRAFTPAD_ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
      : []),
  ];

  let actualPort = options.port ?? 4310;
  const app = express();
  app.disable('x-powered-by');

  // Security response headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    );
    next();
  });

  // Strict origin allowlist CORS
  app.use(
    cors({
      credentials: true,
      origin: (origin, callback) => {
        if (isAllowedOrigin(origin, actualPort, extraOrigins)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
    }),
  );

  app.use(express.json({ limit: '5mb' }));

  // Lightweight per-IP rate limiter on API routes
  const rateCounters = new Map<string, { resetAt: number; count: number }>();
  app.use('/api', (req, res, next) => {
    const ip = req.ip || 'local';
    const now = Date.now();
    let bucket = rateCounters.get(ip);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { resetAt: now + 60_000, count: 0 };
      rateCounters.set(ip, bucket);
    }
    bucket.count += 1;
    if (bucket.count > 600) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    next();
  });

  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const { token, viaCookie } = extractAuthToken(req);
    const user = sessions.verifyToken(token);
    if (!user || !token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const csrf = req.headers['x-csrf-token'];
      if (typeof csrf !== 'string' || !sessions.verifyCsrf(token, csrf)) {
        res.status(403).json({ error: 'Invalid or missing CSRF token' });
        return;
      }
    }
    req.user = user;
    next();
  };

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      name: 'craftPadDesign',
      tagline: 'Design. Create. Collaborate.',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body ?? {}) as { name?: unknown; email?: unknown; color?: unknown };
    if (typeof body.name !== 'string' || !body.name.trim()) {
      res.status(400).json({ error: 'Display name is required' });
      return;
    }
    const { token, csrfToken, user } = sessions.issueToken({
      name: body.name,
      email: typeof body.email === 'string' ? body.email : undefined,
      color: typeof body.color === 'string' ? body.color : undefined,
    });
    const secureAttr = req.secure ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${secureAttr}`,
    );
    res.json({ user, csrfToken, token });
  });

  app.get('/api/auth/me', (req, res) => {
    const { token } = extractAuthToken(req);
    const user = sessions.verifyToken(token);
    if (!user || !token) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user, csrfToken: sessions.deriveCsrfToken(token) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const secureAttr = req.secure ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureAttr}`,
    );
    res.json({ ok: true });
  });

  app.get('/api/templates', (_req, res) => {
    const templates = createStarterTemplates().map((t) => ({
      templateId: t.templateId,
      title: t.title,
      subtitle: t.subtitle,
    }));
    res.json({ templates });
  });

  app.get('/api/projects', requireAuth, async (_req, res) => {
    const projects = await store.listProjects();
    res.json({ projects });
  });

  app.post('/api/projects', requireAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      name?: string;
      templateId?: string;
      document?: DesignDocument;
    };
    if (body.document !== undefined) {
      const check = validateDesignDocument(body.document);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }
    const project = await store.createProject(body);
    res.status(201).json({ project });
  });

  app.get('/api/projects/:id', requireAuth, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid project id' });
      return;
    }
    const project = await store.getProject(id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project });
  });

  app.put('/api/projects/:id', requireAuth, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid project id' });
      return;
    }
    const existing = await store.getProject(id);
    if (!existing) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const check = validateDesignDocument({ ...existing, ...(req.body as object), id: existing.id });
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const updated = await store.saveDocument({
      ...check.document,
      id: existing.id,
      version: Math.max(existing.version + 1, check.document.version),
    });
    res.json({ project: updated });
  });

  app.delete('/api/projects/:id', requireAuth, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid project id' });
      return;
    }
    const deleted = await store.deleteProject(id);
    if (!deleted) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/projects/:id/export', requireAuth, async (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isSafeIdentifier(id)) {
      res.status(400).json({ error: 'Invalid project id' });
      return;
    }
    const project = await store.getProject(id);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    const safeName = project.name.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 64).toLowerCase() || 'design';
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.craftpad"`);
    res.setHeader('Content-Type', 'application/json');
    res.send(JSON.stringify(project, null, 2));
  });

  app.post('/api/import/interchange', requireAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      kind?: string;
      name?: string;
      svg?: string;
      payload?: unknown;
    };
    if (body.kind === 'svg' && typeof body.svg === 'string') {
      if (body.svg.length > 2_000_000) {
        res.status(400).json({ error: 'SVG payload exceeds 2 MB limit' });
        return;
      }
      const { document, report } = parseSvgToDocument(body.svg, {
        projectName: body.name,
        sourceName: body.name,
      });
      const check = validateDesignDocument(document);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const project = await store.createProject({ document: check.document });
      res.status(201).json({ project, report: project.importReport ?? report });
      return;
    }

    const parsed = parseCraftpadInterchange(body.payload ?? body, {
      projectName: typeof body.name === 'string' ? body.name : undefined,
    });
    if (!parsed) {
      res.status(400).json({ error: 'Unrecognized .craftpad, .craftpad.json, or Figma JSON structure' });
      return;
    }
    const check = validateDesignDocument(parsed.document);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const project = await store.createProject({ document: check.document });
    res.status(201).json({ project, report: project.importReport ?? parsed.report });
  });

  app.post('/api/import/figma', requireAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      fileUrlOrKey?: unknown;
      token?: unknown;
      depth?: unknown;
      projectName?: unknown;
    };
    if (typeof body.fileUrlOrKey !== 'string' || typeof body.token !== 'string') {
      res.status(400).json({ error: 'fileUrlOrKey and token are required' });
      return;
    }
    try {
      const { document, report } = await importFromFigmaApi(
        {
          fileUrlOrKey: body.fileUrlOrKey,
          token: body.token,
          depth: typeof body.depth === 'number' ? body.depth : undefined,
          projectName: typeof body.projectName === 'string' ? body.projectName : undefined,
        },
        options.figmaFetch ?? fetch,
      );
      const check = validateDesignDocument(document);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const project = await store.createProject({ document: check.document });
      res.status(201).json({ project, report: project.importReport ?? report });
    } catch (err) {
      if (err instanceof FigmaImportError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: 'Unable to reach Figma API' });
    }
  });

  app.post('/api/import/figma/retry-assets', requireAuth, async (req, res) => {
    const body = (req.body ?? {}) as {
      projectId?: unknown;
      fileUrlOrKey?: unknown;
      token?: unknown;
    };
    if (
      typeof body.projectId !== 'string' ||
      !isSafeIdentifier(body.projectId) ||
      typeof body.fileUrlOrKey !== 'string' ||
      typeof body.token !== 'string'
    ) {
      res.status(400).json({ error: 'projectId, fileUrlOrKey, and token are required' });
      return;
    }
    const existing = await store.getProject(body.projectId);
    if (!existing) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    try {
      const { document, recoveredCount } = await retryFigmaAssets(
        existing,
        { fileUrlOrKey: body.fileUrlOrKey, token: body.token },
        options.figmaFetch ?? fetch,
      );
      const saved = await store.saveDocument(document);
      res.json({ project: saved, recoveredCount, report: saved.importReport });
    } catch (err) {
      if (err instanceof FigmaImportError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: 'Unable to retry Figma assets' });
    }
  });

  if (options.clientDistDir && existsSync(options.clientDistDir)) {
    app.use(express.static(options.clientDistDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(join(options.clientDistDir!, 'index.html'));
    });
  }

  // Reject malformed JSON or disallowed CORS cleanly without stack traces
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message === 'Origin not allowed by CORS') {
      res.status(403).json({ error: 'Origin not allowed' });
      return;
    }
    res.status(400).json({ error: 'Invalid request' });
  });

  const server = createServer(app);
  const hub = new CollaborationHub(store, sessions, () => actualPort, extraOrigins);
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
  actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;

  return {
    app,
    server,
    store,
    hub,
    sessions,
    port: actualPort,
    close: async () => {
      await hub.close();
      await store.flushAll();
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections?.();
      });
    },
  };
}
