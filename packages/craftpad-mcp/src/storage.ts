import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import {
  isSafeIdentifier,
  validateDesignDocument,
  type DesignDocument,
  type DesignNode,
  type ProjectSummary,
} from '@craftpad/shared';

export interface McpAuditEntry {
  timestamp: string;
  action: string;
  projectId?: string;
  outcome: 'ok' | 'denied' | 'error';
  detail?: string;
}

export interface McpServerConfig {
  dataDir: string;
  allowWrite?: boolean;
  bearerToken?: string;
  rateLimitPerMinute?: number;
  onAudit?: (entry: McpAuditEntry) => void;
}

export function defaultCraftPadDataDir(): string {
  return process.env.CRAFTPAD_DATA_DIR || join(homedir(), '.craftpaddesign');
}

export class McpSecurityError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly maxPerMinute: number) {}

  consume(key: string): void {
    const now = Date.now();
    const cutoff = now - 60_000;
    const prev = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (prev.length >= this.maxPerMinute) {
      throw new McpSecurityError(429, `Rate limit exceeded (${this.maxPerMinute} ops/minute).`);
    }
    prev.push(now);
    this.hits.set(key, prev);
  }
}

export function verifyBearerToken(authHeader: string | undefined, expectedToken: string | undefined): boolean {
  if (!expectedToken) return false;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const presented = authHeader.slice('Bearer '.length).trim();
  const hPresented = createHash('sha256').update(presented).digest();
  const hExpected = createHash('sha256').update(expectedToken).digest();
  return timingSafeEqual(hPresented, hExpected);
}

export class McpProjectAccess {
  readonly projectsDir: string;
  readonly allowWrite: boolean;
  private readonly limiter: SlidingWindowRateLimiter;

  constructor(private readonly config: McpServerConfig) {
    this.projectsDir = resolve(config.dataDir, 'projects');
    this.allowWrite = Boolean(config.allowWrite);
    this.limiter = new SlidingWindowRateLimiter(config.rateLimitPerMinute ?? 120);
  }

  audit(action: string, outcome: McpAuditEntry['outcome'], projectId?: string, detail?: string): void {
    const safeDetail = detail ? detail.replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]').slice(0, 180) : undefined;
    const entry: McpAuditEntry = {
      timestamp: new Date().toISOString(),
      action,
      ...(projectId ? { projectId } : {}),
      outcome,
      ...(safeDetail ? { detail: safeDetail } : {}),
    };
    this.config.onAudit?.(entry);
  }

  consumeRateLimit(clientKey = 'mcp-client'): void {
    this.limiter.consume(clientKey);
  }

  async resolveProjectFilePath(projectId: string): Promise<string> {
    if (!isSafeIdentifier(projectId)) {
      this.audit('path_guard', 'denied', undefined, `Rejected unsafe projectId`);
      throw new McpSecurityError(400, 'Invalid project identifier.');
    }
    const baseReal = await realpath(this.projectsDir).catch(() => this.projectsDir);
    const candidate = resolve(baseReal, `${projectId}.json`);
    if (!candidate.startsWith(baseReal + sep)) {
      this.audit('path_guard', 'denied', projectId, 'Blocked path traversal outside dataDir');
      throw new McpSecurityError(403, 'Path traversal outside authorized data directory is blocked.');
    }
    return candidate;
  }

  async listProjects(): Promise<ProjectSummary[]> {
    this.consumeRateLimit();
    await mkdir(this.projectsDir, { recursive: true, mode: 0o700 });
    const entries = await readdir(this.projectsDir);
    const summaries: ProjectSummary[] = [];
    for (const file of entries) {
      if (!file.endsWith('.json')) continue;
      const id = file.slice(0, -5);
      if (!isSafeIdentifier(id)) continue;
      try {
        const raw = await readFile(join(this.projectsDir, file), 'utf8');
        const check = validateDesignDocument(JSON.parse(raw));
        if (!check.ok) continue;
        const d = check.document;
        summaries.push({
          id: d.id,
          name: d.name,
          updatedAt: d.updatedAt,
          pageCount: d.pages.length,
          nodeCount: Object.keys(d.nodes).length,
        });
      } catch {
        // Skip unreadable project file safely
      }
    }
    summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    this.audit('list_projects', 'ok');
    return summaries;
  }

  async getProject(projectId: string): Promise<DesignDocument | null> {
    this.consumeRateLimit();
    const target = await this.resolveProjectFilePath(projectId);
    try {
      const raw = await readFile(target, 'utf8');
      const check = validateDesignDocument(JSON.parse(raw));
      if (!check.ok) return null;
      this.audit('get_project', 'ok', projectId);
      return check.document;
    } catch {
      return null;
    }
  }

  async findAcrossProjectsByNodeId(nodeId: string): Promise<{ doc: DesignDocument; node: DesignNode } | null> {
    if (!isSafeIdentifier(nodeId)) {
      throw new McpSecurityError(400, 'Invalid node identifier.');
    }
    const projects = await this.listProjects();
    for (const summary of projects) {
      const doc = await this.getProject(summary.id);
      if (doc && doc.nodes[nodeId]) {
        return { doc, node: doc.nodes[nodeId]! };
      }
    }
    return null;
  }

  async saveProjectAuthorized(
    doc: DesignDocument,
    explicitApproval: boolean,
  ): Promise<DesignDocument> {
    this.consumeRateLimit();
    if (!this.allowWrite) {
      this.audit('write_project', 'denied', doc.id, 'MCP server is in read-only mode');
      throw new McpSecurityError(
        403,
        'MCP server is running in read-only mode. Set CRAFTPAD_MCP_ALLOW_WRITE=true or start with --allow-write to permit authorized document mutations.',
      );
    }
    if (explicitApproval !== true) {
      this.audit('write_project', 'denied', doc.id, 'Missing explicitApproval=true');
      throw new McpSecurityError(
        403,
        'Design modification requires explicitApproval: true to prevent accidental overwrites.',
      );
    }
    const check = validateDesignDocument(doc);
    if (!check.ok) {
      throw new McpSecurityError(400, `Document validation failed: ${check.error}`);
    }
    await mkdir(this.projectsDir, { recursive: true, mode: 0o700 });
    const target = await this.resolveProjectFilePath(check.document.id);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(check.document, null, 2), { mode: 0o600 });
    await rename(tmp, target);
    this.audit('write_project', 'ok', check.document.id);
    return check.document;
  }
}

export function buildNodeSubtreeTree(doc: DesignDocument, nodeId: string, depth = 0): unknown {
  const n = doc.nodes[nodeId];
  if (!n || depth > 25) return null;
  return {
    id: n.id,
    name: n.name,
    type: n.type,
    x: n.x,
    y: n.y,
    width: n.width,
    height: n.height,
    layoutMode: n.layoutMode ?? 'none',
    characters: n.characters,
    componentId: n.componentId,
    devStatus: n.devStatus,
    children: (n.children ?? [])
      .map((cid) => buildNodeSubtreeTree(doc, cid, depth + 1))
      .filter(Boolean),
  };
}

export function serializeNodeSvg(doc: DesignDocument, nodeId: string): string {
  const root = doc.nodes[nodeId];
  if (!root) return '';
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const renderRec = (id: string): string => {
    const n = doc.nodes[id];
    if (!n || !n.visible) return '';
    const fill =
      n.fills.find((f) => f.visible)?.type === 'solid'
        ? (n.fills.find((f) => f.visible && f.type === 'solid') as { color: string } | undefined)?.color ?? 'none'
        : 'none';
    const stroke = n.strokes.find((s) => s.visible)?.color ?? 'none';
    const sw = n.strokes.find((s) => s.visible)?.width ?? 0;

    if (n.type === 'text') {
      return `<text x="${n.x}" y="${n.y + (n.fontSize ?? 16)}" font-size="${n.fontSize ?? 16}" font-family="${esc(n.fontFamily ?? 'Inter, sans-serif')}" fill="${fill === 'none' ? '#ffffff' : fill}">${esc(n.characters ?? '')}</text>`;
    }
    if (n.type === 'ellipse') {
      return `<ellipse cx="${n.x + n.width / 2}" cy="${n.y + n.height / 2}" rx="${n.width / 2}" ry="${n.height / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    if (n.type === 'frame' || n.type === 'section' || n.type === 'group' || n.type === 'component' || n.type === 'instance') {
      const inner = (n.children ?? []).map(renderRec).join('');
      const bg =
        n.type !== 'group' && fill !== 'none'
          ? `<rect x="0" y="0" width="${n.width}" height="${n.height}" rx="${n.cornerRadius ?? 0}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
          : '';
      return `<g transform="translate(${n.x}, ${n.y})">${bg}${inner}</g>`;
    }
    return `<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="${n.cornerRadius ?? 0}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  };

  const inner = (root.children ?? []).map(renderRec).join('');
  const bg =
    root.fills[0]?.visible && root.fills[0].type === 'solid'
      ? `<rect x="0" y="0" width="${root.width}" height="${root.height}" rx="${root.cornerRadius ?? 0}" fill="${root.fills[0].color}" />`
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${root.width} ${root.height}" width="${root.width}" height="${root.height}">${root.children ? `${bg}${inner}` : renderRec(root.id)}</svg>`;
}
