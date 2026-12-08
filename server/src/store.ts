import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  applyOperation,
  createEmptyDocument,
  createId,
  createStarterTemplates,
  type DesignDocument,
  type DesignOperation,
  type ProjectSummary,
} from '@craftpad/shared';

export class ProjectStore {
  private readonly projectsDir: string;
  private readonly cache = new Map<string, DesignDocument>();
  private initialized = false;

  constructor(dataDir: string) {
    this.projectsDir = join(dataDir, 'projects');
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await mkdir(this.projectsDir, { recursive: true });
    const entries = await readdir(this.projectsDir);
    const jsonFiles = entries.filter((name) => name.endsWith('.json'));

    for (const file of jsonFiles) {
      try {
        const raw = await readFile(join(this.projectsDir, file), 'utf8');
        const doc = JSON.parse(raw) as DesignDocument;
        if (doc?.id && Array.isArray(doc.pages) && doc.nodes) {
          this.cache.set(doc.id, doc);
        }
      } catch {
        // Ignore corrupt/partial files outside atomic rename
      }
    }

    if (this.cache.size === 0) {
      const templates = createStarterTemplates();
      for (const tpl of templates.slice(0, 2)) {
        const id = createId('proj');
        const doc = tpl.create(id);
        await this.persistDocument(doc);
      }
    }

    this.initialized = true;
  }

  async listProjects(): Promise<ProjectSummary[]> {
    await this.init();
    return [...this.cache.values()]
      .map((doc) => ({
        id: doc.id,
        name: doc.name,
        updatedAt: doc.updatedAt,
        pageCount: doc.pages.length,
        nodeCount: Object.keys(doc.nodes).length,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getProject(id: string): Promise<DesignDocument | null> {
    await this.init();
    const found = this.cache.get(id);
    return found ? structuredClone(found) : null;
  }

  async createProject(options: {
    name?: string;
    templateId?: string;
    document?: DesignDocument;
  }): Promise<DesignDocument> {
    await this.init();
    const id = createId('proj');
    let doc: DesignDocument;

    if (options.document) {
      doc = {
        ...structuredClone(options.document),
        id,
        name: options.name?.trim() || options.document.name || 'Imported Design',
        updatedAt: new Date().toISOString(),
      };
    } else {
      const templates = createStarterTemplates();
      const matched = templates.find((t) => t.templateId === options.templateId);
      if (matched) {
        doc = matched.create(id);
        if (options.name?.trim()) {
          doc.name = options.name.trim();
        }
      } else {
        doc = createEmptyDocument(id, options.name?.trim() || 'Untitled Design');
      }
    }

    await this.saveDocument(doc);
    return structuredClone(doc);
  }

  async saveDocument(doc: DesignDocument): Promise<DesignDocument> {
    await this.init();
    return this.persistDocument(doc);
  }

  private async persistDocument(doc: DesignDocument): Promise<DesignDocument> {
    const normalized: DesignDocument = {
      ...structuredClone(doc),
      updatedAt: new Date().toISOString(),
    };
    this.cache.set(normalized.id, normalized);
    const targetPath = join(this.projectsDir, `${sanitizeId(normalized.id)}.json`);
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tempPath, JSON.stringify(normalized, null, 2), 'utf8');
    await rename(tempPath, targetPath);
    return structuredClone(normalized);
  }

  async applyOp(projectId: string, op: DesignOperation): Promise<DesignDocument | null> {
    await this.init();
    const current = this.cache.get(projectId);
    if (!current) return null;
    const next = applyOperation(current, op);
    return this.saveDocument(next);
  }

  async deleteProject(id: string): Promise<boolean> {
    await this.init();
    if (!this.cache.has(id)) return false;
    this.cache.delete(id);
    const targetPath = join(this.projectsDir, `${sanitizeId(id)}.json`);
    await rm(targetPath, { force: true });
    return true;
  }
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}
