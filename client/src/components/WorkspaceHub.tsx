import { useEffect, useState } from 'react';
import { FolderOpen, Layers, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import type { DesignDocument, ProjectSummary } from '@craftpad/shared';

interface TemplateInfo {
  templateId: string;
  title: string;
  subtitle: string;
}

interface WorkspaceHubProps {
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

export function WorkspaceHub({ onOpenProject }: WorkspaceHubProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [pRes, tRes] = await Promise.all([fetch('/api/projects'), fetch('/api/templates')]);
      const pJson = (await pRes.json()) as { projects: ProjectSummary[] };
      const tJson = (await tRes.json()) as { templates: TemplateInfo[] };
      setProjects(pJson.projects);
      setTemplates(tJson.templates);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const createFromTemplate = async (templateId: string) => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newName.trim() || undefined,
        templateId,
      }),
    });
    const { project } = (await res.json()) as { project: DesignDocument };
    onOpenProject(project.id);
  };

  const handleImportJson = async (doc: DesignDocument) => {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document: doc }),
    });
    const { project } = (await res.json()) as { project: DesignDocument };
    onOpenProject(project.id);
  };

  const handleNativeOpen = async () => {
    const doc = await window.craftPadShell?.openCraftpadFile?.();
    if (doc) {
      await handleImportJson(doc);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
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
          marginBlockEnd: 28,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                inlineSize: 36,
                blockSize: 36,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #6366f1, #06b6d4)',
                display: 'grid',
                placeItems: 'center',
                color: '#fff',
              }}
            >
              <Layers size={18} aria-hidden="true" />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>craftPadDesign</h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Design. Create. Collaborate.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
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
                const text = await file.text();
                const parsed = JSON.parse(text) as DesignDocument;
                await handleImportJson(parsed);
              }}
            />
          </label>
          <button
            type="button"
            className="primary-btn"
            onClick={() => createFromTemplate('blank-canvas')}
          >
            <Plus size={15} aria-hidden="true" /> New Design File
          </button>
        </div>
      </header>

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
        <h2 id="recent-heading" style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700 }}>
          Collaborative Design Projects
        </h2>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading workspace…</p>
        ) : (
          <div className="card-grid">
            {projects.map((p) => (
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
        )}
      </section>
    </main>
  );
}
