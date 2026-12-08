import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  applyOperation,
  createEmptyDocument,
  createId,
  createStarterTemplates,
  isSafeIdentifier,
  validateDesignDocument,
  type DesignDocument,
  type DesignOperation,
  type ProjectSummary,
} from '@craftpad/shared';

export class ProjectStore {
  private readonly projectsDir: string;
  private readonly cache = new Map<string, DesignDocument>();
  private readonly writeChains = new Map<string, Promise<void>>();
  private readonly flushTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly dirtyIds = new Set<string>();
  private tempSeq = 0;
  private initialized = false;

  constructor(dataDir: string) {
    this.projectsDir = join(dataDir, 'projects');
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await mkdir(this.projectsDir, { recursive: true, mode: 0o700 });
    const entries = await readdir(this.projectsDir);
    const jsonFiles = entries.filter((name) => name.endsWith('.json'));

    for (const file of jsonFiles) {
      try {
        const raw = await readFile(join(this.projectsDir, file), 'utf8');
        const parsed = JSON.parse(raw) as unknown;
        const validated = validateDesignDocument(parsed);
        if (validated.ok) {
          this.cache.set(validated.document.id, validated.document);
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
    if (!isSafeIdentifier(id)) return null;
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
      const validated = validateDesignDocument(options.document);
      if (!validated.ok) {
        throw new Error(validated.error);
      }
      doc = {
        ...validated.document,
        id,
        name:
          (typeof options.name === 'string' && options.name.trim()
            ? options.name.trim().slice(0, 120)
            : validated.document.name) || 'Imported Design',
        updatedAt: new Date().toISOString(),
      };
    } else {
      const templates = createStarterTemplates();
      const matched = templates.find((t) => t.templateId === options.templateId);
      if (matched) {
        doc = matched.create(id);
        if (typeof options.name === 'string' && options.name.trim()) {
          doc.name = options.name.trim().slice(0, 120);
        }
      } else {
        const finalName =
          typeof options.name === 'string' && options.name.trim()
            ? options.name.trim().slice(0, 120)
            : 'Untitled Design';
        doc = createEmptyDocument(id, finalName);
      }
    }

    await this.persistDocument(doc, true);
    return structuredClone(doc);
  }

  async saveDocument(doc: DesignDocument): Promise<DesignDocument> {
    await this.init();
    return this.persistDocument(doc, true);
  }

  private async enqueueWrite(doc: DesignDocument): Promise<void> {
    this.dirtyIds.delete(doc.id);
    const snapshot = JSON.stringify(doc, null, 2);
    const seq = ++this.tempSeq;
    const prev = this.writeChains.get(doc.id) ?? Promise.resolve();
    const nextWrite = prev
      .catch(() => undefined)
      .then(async () => {
        const targetPath = join(this.projectsDir, `${doc.id}.json`);
        const tempPath = `${targetPath}.${process.pid}.${Date.now()}.${seq}.tmp`;
        await writeFile(tempPath, snapshot, {
          encoding: 'utf8',
          mode: 0o600,
        });
        await rename(tempPath, targetPath);
      });
    this.writeChains.set(doc.id, nextWrite);
    await nextWrite;
  }

  private async persistDocument(doc: DesignDocument, immediate = true): Promise<DesignDocument> {
    if (!isSafeIdentifier(doc.id)) {
      throw new Error('Invalid project identifier');
    }
    const normalized: DesignDocument = {
      ...structuredClone(doc),
      updatedAt: new Date().toISOString(),
    };
    this.cache.set(normalized.id, normalized);

    const existingTimer = this.flushTimers.get(normalized.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.flushTimers.delete(normalized.id);
    }

    if (immediate) {
      await this.enqueueWrite(normalized);
    } else {
      this.dirtyIds.add(normalized.id);
      const timer = setTimeout(() => {
        this.flushTimers.delete(normalized.id);
        const latest = this.cache.get(normalized.id);
        if (latest) {
          void this.enqueueWrite(latest);
        }
      }, 150);
      this.flushTimers.set(normalized.id, timer);
    }
    return structuredClone(normalized);
  }

  async flushAll(): Promise<void> {
    for (const [id, timer] of this.flushTimers.entries()) {
      clearTimeout(timer);
      this.flushTimers.delete(id);
    }
    const flushes: Promise<void>[] = [];
    for (const id of [...this.dirtyIds]) {
      const latest = this.cache.get(id);
      if (latest) {
        flushes.push(this.enqueueWrite(latest));
      }
    }
    await Promise.all(flushes);
    await Promise.all([...this.writeChains.values()].map((p) => p.catch(() => undefined)));
  }

  async applyOp(projectId: string, op: DesignOperation): Promise<DesignDocument | null> {
    if (!isSafeIdentifier(projectId)) return null;
    await this.init();
    const current = this.cache.get(projectId);
    if (!current) return null;
    const next = applyOperation(current, op);
    this.cache.set(projectId, next);
    await this.persistDocument(next, false);
    return structuredClone(next);
  }

  async deleteProject(id: string): Promise<boolean> {
    if (!isSafeIdentifier(id)) return false;
    await this.init();
    const timer = this.flushTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.flushTimers.delete(id);
    }
    this.dirtyIds.delete(id);
    if (!this.cache.has(id)) return false;
    this.cache.delete(id);
    await (this.writeChains.get(id) ?? Promise.resolve()).catch(() => undefined);
    const targetPath = join(this.projectsDir, `${id}.json`);
    await rm(targetPath, { force: true });
    return true;
  }
}
