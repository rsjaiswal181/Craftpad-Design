import { useEffect, useState } from 'react';
import { FolderOpen, LogOut, Plus, Search, Sparkles, Trash2, Upload } from 'lucide-react';
import { validateDesignDocument, type DesignDocument, type ProjectSummary } from '@craftpad/shared';
import { apiFetch } from '../api.js';
import { ImportModal } from './ImportModal.js';
import type { UserSession } from './LoginScreen.js';

interface TemplateInfo {
  templateId: string;
  title: string;
  subtitle: string;
}

interface WorkspaceHubProps {
  user: UserSession;
  onSwitchAccount: () => void;
  onOpenProject: (projectId: string) => void;
}

declare global {
  interface Window {
    craftPadShell?: {
      platform: string;
      openCraftpadFile?: () => Promise<DesignDocument | null>;
      saveCraftpadFile?: (filename: string, contents: string) => Promise<boolean>;
      notifyNewTab?: (title: string, projectId: string) => void;
    };
  }
}

export function WorkspaceHub({ user, onSwitchAccount, onOpenProject }: WorkspaceHubProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [newName, setNewName] = useState('');
  const [projectSearch, setProjectSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [importError, setImportError] = useState('');

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [pRes, tRes] = await Promise.all([apiFetch('/api/projects'), apiFetch('/api/templates')]);
      const pJson = (await pRes.json()) as { projects?: ProjectSummary[] };
      const tJson = (await tRes.json()) as { templates?: TemplateInfo[] };
      setProjects(pJson.projects ?? []);
      setTemplates(tJson.templates ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const createFromTemplate = async (templateId: string) => {
    setImportError('');
    const res = await apiFetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim() || undefined,
        templateId,
      }),
    });
    if (!res.ok) return;
    const { project } = (await res.json()) as { project: DesignDocument };
    onOpenProject(project.id);
  };

  const handleImportJson = async (rawDoc: unknown) => {
    setImportError('');
    const check = validateDesignDocument(rawDoc);
    if (!check.ok) {
      setImportError(`Invalid .craftpad file: ${check.error}`);
      return;
    }
    const res = await apiFetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document: check.document }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setImportError(body.error || 'Failed to import project');
      return;
    }
    const { project } = (await res.json()) as { project: DesignDocument };
    onOpenProject(project.id);
  };

  const handleNativeOpen = async () => {
    try {
      const doc = await window.craftPadShell?.openCraftpadFile?.();
      if (doc) {
        await handleImportJson(doc);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to open file');
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/projects/${id}`, { method: 'DELETE' });
    await loadWorkspace();
  };

  return (
    <main className="hub-page">
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBlockEnd: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <img
            src="/brand/logo-horizontal.png"
            alt="craftPadDesign — Design. Create. Collaborate."
            style={{
              blockSize: 48,
              inlineSize: 'auto',
              objectFit: 'contain',
              background: '#ffffff',
              borderRadius: 10,
              padding: '4px 10px',
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '5px 10px',
              borderRadius: 999,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-panel)',
              fontSize: 12,
            }}
          >
            <span
              style={{
                inlineSize: 9,
                blockSize: 9,
                borderRadius: '50%',
                background: user.color,
              }}
            />
            <span style={{ fontWeight: 600 }}>{user.name}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Switch Account"
              style={{ minInlineSize: 24, minBlockSize: 24, paddingInline: 4 }}
              onClick={onSwitchAccount}
            >
              <LogOut size={13} aria-hidden="true" />
            </button>
          </div>
          {window.craftPadShell?.openCraftpadFile && (
            <button type="button" className="secondary-btn" onClick={handleNativeOpen}>
              <FolderOpen size={14} aria-hidden="true" /> Open .craftpad
            </button>
          )}
          <label className="secondary-btn" style={{ cursor: 'pointer' }}>
            <Upload size={14} aria-hidden="true" />
            <span>Import .craftpad</span>
            <input
              type="file"
              accept=".craftpad,.json"
              className="visually-hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  setImportError('File exceeds 5 MB limit.');
                  return;
                }
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text) as unknown;
                  await handleImportJson(parsed);
                } catch {
                  setImportError('Selected file is not valid JSON.');
                }
              }}
            />
          </label>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setImportOpen(true)}
          >
            <Upload size={14} aria-hidden="true" /> Import Figma / SVG
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => createFromTemplate('blank-canvas')}
          >
            <Plus size={15} aria-hidden="true" /> New Design File
          </button>
        </div>
      </header>

      {importError && (
        <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, margin: '0 0 14px' }}>
          {importError}
        </p>
      )}

      <section aria-label="craftPadDesign Studio Banner" className="hub-hero">
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            Design. Create. Collaborate.
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Build responsive UI/UX layouts, reusable components, interactive prototypes, and
            real-time multiplayer design projects on web and desktop with craftPadDesign.
          </p>
        </div>
        <div className="hub-hero-media">
          <img
            src="/brand/banner.jpg"
            alt="craftPadDesign — Design. Create. Collaborate."
            width={1024}
            height={682}
            className="login-banner-img"
            style={{ borderRadius: 10 }}
          />
        </div>
      </section>

      <section aria-labelledby="templates-heading" style={{ marginBlockEnd: 32 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBlockEnd: 12,
          }}
        >
          <h2 id="templates-heading" style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
            Start from a Template
          </h2>
          <input
            aria-label="Optional new project name"
            className="field-input"
            style={{ maxInlineSize: 240 }}
            placeholder="Custom project name…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="card-grid">
          {templates.map((tpl) => (
            <button
              key={tpl.templateId}
              type="button"
              className="project-card"
              style={{ textAlign: 'start', cursor: 'pointer' }}
              onClick={() => createFromTemplate(tpl.templateId)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)' }}>
                <Sparkles size={15} aria-hidden="true" />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                  {tpl.title}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {tpl.subtitle}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="recent-heading">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBlockEnd: 12,
          }}
        >
          <h2 id="recent-heading" style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
            Collaborative Design Projects
          </h2>
          <div style={{ position: 'relative', maxInlineSize: 240, width: '100%' }}>
            <Search
              size={13}
              aria-hidden="true"
              style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }}
            />
            <input
              aria-label="Search recent projects"
              className="field-input"
              style={{ paddingInlineStart: 30 }}
              placeholder="Search projects…"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
            />
          </div>
        </div>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading workspace…</p>
        ) : (
          (() => {
            const visibleProjects = projects.filter((p) =>
              p.name.toLowerCase().includes(projectSearch.trim().toLowerCase()),
            );
            if (visibleProjects.length === 0) {
              return (
                <div
                  style={{
                    border: '1px dashed var(--border-subtle)',
                    borderRadius: 12,
                    padding: 28,
                    textAlign: 'center',
                    color: 'var(--text-secondary)',
                    fontSize: 13,
                  }}
                >
                  {projects.length === 0
                    ? 'No design files yet. Start with a template above, click "New Design File", or import a .craftpad project.'
                    : `No projects matching "${projectSearch}".`}
                </div>
              );
            }
            return (
              <div className="card-grid">
                {visibleProjects.map((p) => (
                  <div key={p.id} className="project-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>{p.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                          {p.pageCount} page(s) · {p.nodeCount} layers
                        </div>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${p.name}`}
                        onClick={() => handleDelete(p.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Updated {new Date(p.updatedAt).toLocaleTimeString()}
                      </span>
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={() => onOpenProject(p.id)}
                      >
                        Open Studio
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()
        )}
      </section>
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImportedProject={(proj) => onOpenProject(proj.id)}
      />
    </main>
  );
}
