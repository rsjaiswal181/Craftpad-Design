import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCode2, Link2, RefreshCw, Upload, X } from 'lucide-react';
import {
  createId,
  sanitizeImageDataUrl,
  type DesignDocument,
  type ImportQualityReport,
} from '@craftpad/shared';
import { apiFetch } from '../api.js';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportedProject: (project: DesignDocument) => void;
  existingReport?: ImportQualityReport | null;
}

export function ImportModal({ open, onClose, onImportedProject, existingReport }: ImportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'figma' | 'file' | 'plugin'>('figma');
  const [figmaUrl, setFigmaUrl] = useState('');
  const [figmaToken, setFigmaToken] = useState('');
  const [projectName, setProjectName] = useState('');
  const [rawPasteText, setRawPasteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [importedDoc, setImportedDoc] = useState<DesignDocument | null>(null);
  const [report, setReport] = useState<ImportQualityReport | null>(existingReport ?? null);

  useEffect(() => {
    setReport(existingReport ?? null);
  }, [existingReport]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  const handleFigmaImport = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/import/figma', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileUrlOrKey: figmaUrl.trim(),
          token: figmaToken.trim(),
          projectName: projectName.trim() || undefined,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        project?: DesignDocument;
        report?: ImportQualityReport;
        error?: string;
      };
      if (!res.ok || !body.project) {
        setError(body.error || 'Figma API import failed');
        return;
      }
      setImportedDoc(body.project);
      setReport(body.report ?? body.project.importReport ?? null);
    } catch {
      setError('Network error while importing from Figma');
    } finally {
      setBusy(false);
    }
  };

  const handleRetryFailedAssets = async () => {
    if (!importedDoc) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiFetch('/api/import/figma/retry-assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: importedDoc.id,
          fileUrlOrKey: figmaUrl.trim(),
          token: figmaToken.trim(),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        project?: DesignDocument;
        report?: ImportQualityReport;
        error?: string;
      };
      if (!res.ok || !body.project) {
        setError(body.error || 'Unable to retry Figma assets');
        return;
      }
      setImportedDoc(body.project);
      setReport(body.report ?? body.project.importReport ?? null);
    } finally {
      setBusy(false);
    }
  };

  const importInterchangePayload = async (
    kind: 'json' | 'svg',
    content: string,
    sourceFileName?: string,
  ) => {
    setError('');
    setBusy(true);
    try {
      let bodyPayload: Record<string, unknown>;
      if (kind === 'svg') {
        bodyPayload = {
          kind: 'svg',
          name: projectName.trim() || sourceFileName || 'Imported SVG',
          svg: content,
        };
      } else {
        const parsed = JSON.parse(content) as unknown;
        bodyPayload = {
          kind: 'json',
          name: projectName.trim() || undefined,
          payload: parsed,
        };
      }
      const res = await apiFetch('/api/import/interchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        project?: DesignDocument;
        report?: ImportQualityReport;
        error?: string;
      };
      if (!res.ok || !data.project) {
        setError(data.error || 'Import failed');
        return;
      }
      setImportedDoc(data.project);
      setReport(data.report ?? data.project.importReport ?? null);
    } catch {
      setError('Selected file or pasted content is not valid JSON/SVG.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.size > 5 * 1024 * 1024) {
      setError('File exceeds 5 MB import limit.');
      return;
    }
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.svg')) {
      const text = await file.text();
      await importInterchangePayload('svg', text, file.name);
      return;
    }
    if (lower.endsWith('.json') || lower.endsWith('.craftpad')) {
      const text = await file.text();
      await importInterchangePayload('json', text, file.name);
      return;
    }
    if (lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.webp')) {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = sanitizeImageDataUrl(reader.result);
        if (!dataUrl) {
          setError('Unsupported or oversized image encoding.');
          return;
        }
        const img = new Image();
        img.onload = async () => {
          const w = Math.max(80, Math.min(2400, img.naturalWidth || 800));
          const h = Math.max(80, Math.min(2400, img.naturalHeight || 600));
          const frameId = createId('node');
          const imgId = createId('node');
          const pageId = createId('page');
          const imgReport: ImportQualityReport = {
            source: 'image',
            sourceName: file.name,
            importedAt: new Date().toISOString(),
            pages: 1,
            frames: 1,
            layers: 2,
            components: 0,
            textElements: 0,
            images: 1,
            preservedProperties: 3,
            unsupportedProperties: 0,
            warnings: [
              {
                code: 'RASTER_IMAGE_NON_EDITABLE',
                severity: 'info',
                nodeId: imgId,
                nodeName: file.name,
                message: 'Raster image imported cleanly as an embedded image node.',
              },
            ],
            failedAssets: [],
          };
          const doc: DesignDocument = {
            id: createId('proj'),
            name: projectName.trim() || file.name.replace(/\.[^.]+$/, ''),
            version: 1,
            updatedAt: imgReport.importedAt,
            activePageId: pageId,
            pages: [{ id: pageId, name: 'Image Import', rootIds: [frameId], backgroundColor: '#16161d' }],
            nodes: {
              [frameId]: {
                id: frameId,
                type: 'frame',
                name: 'Image Canvas',
                parentId: null,
                x: 120,
                y: 80,
                width: w,
                height: h,
                rotation: 0,
                opacity: 1,
                visible: true,
                locked: false,
                fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
                strokes: [],
                effects: [],
                clipsContent: true,
                children: [imgId],
              },
              [imgId]: {
                id: imgId,
                type: 'image',
                name: file.name,
                parentId: frameId,
                x: 0,
                y: 0,
                width: w,
                height: h,
                rotation: 0,
                opacity: 1,
                visible: true,
                locked: false,
                fills: [],
                strokes: [],
                effects: [],
                imageUrl: dataUrl,
              },
            },
            components: {},
            comments: [],
            importReport: imgReport,
          };
          await importInterchangePayload('json', JSON.stringify(doc), file.name);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
      return;
    }
    if (lower.endsWith('.pdf')) {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const ascii = new TextDecoder('latin1').decode(rawBytes.slice(0, 64_000));
      const mbMatch = /\/MediaBox\s*\[\s*([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)\s*\]/.exec(ascii);
      const pw = mbMatch ? Math.max(120, Math.round(Number(mbMatch[3]) - Number(mbMatch[1]))) : 794;
      const ph = mbMatch ? Math.max(120, Math.round(Number(mbMatch[4]) - Number(mbMatch[2]))) : 1123;
      const frameId = createId('node');
      const noteId = createId('node');
      const pageId = createId('page');
      const pdfReport: ImportQualityReport = {
        source: 'pdf',
        sourceName: file.name,
        importedAt: new Date().toISOString(),
        pages: 1,
        frames: 1,
        layers: 2,
        components: 0,
        textElements: 1,
        images: 0,
        preservedProperties: 2,
        unsupportedProperties: 1,
        warnings: [
          {
            code: 'PDF_ARTBOARD_DIMENSIONS_ONLY',
            severity: 'warning',
            nodeId: frameId,
            nodeName: file.name,
            message: 'PDF page dimensions extracted; export SVG from Figma or use the craftPad Figma Plugin for editable vector paths.',
          },
        ],
        failedAssets: [],
      };
      const doc: DesignDocument = {
        id: createId('proj'),
        name: projectName.trim() || file.name.replace(/\.pdf$/i, ''),
        version: 1,
        updatedAt: pdfReport.importedAt,
        activePageId: pageId,
        pages: [{ id: pageId, name: 'PDF Artboard', rootIds: [frameId], backgroundColor: '#16161d' }],
        nodes: {
          [frameId]: {
            id: frameId,
            type: 'frame',
            name: `${file.name} (${pw}×${ph})`,
            parentId: null,
            x: 120,
            y: 80,
            width: pw,
            height: ph,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
            strokes: [],
            effects: [],
            clipsContent: true,
            children: [noteId],
          },
          [noteId]: {
            id: noteId,
            type: 'text',
            name: 'PDF Import Note',
            parentId: frameId,
            x: 32,
            y: 32,
            width: Math.max(240, pw - 64),
            height: 60,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            fills: [{ type: 'solid', color: '#334155', opacity: 1, visible: true }],
            strokes: [],
            effects: [],
            characters: `Imported PDF Artboard: ${file.name} (${pw}×${ph}pt)`,
            fontSize: 18,
            fontWeight: 600,
          },
        },
        components: {},
        comments: [],
        importReport: pdfReport,
      };
      await importInterchangePayload('json', JSON.stringify(doc), file.name);
      return;
    }
    setError('Unsupported file extension. Choose .craftpad, .craftpad.json, .json, .svg, .png, .jpg, or .pdf.');
  };

  return (
    <dialog ref={dialogRef} className="modal-dialog" aria-labelledby="import-modal-title" style={{ maxInlineSize: 640 }}>
      <div className="modal-head">
        <div>
          <h2 id="import-modal-title" style={{ margin: 0, fontSize: 16 }}>
            Import from Figma & Design Files
          </h2>
          <p className="muted-note" style={{ margin: '2px 0 0' }}>
            Migrate Figma files, .craftpad.json exports, SVGs, or assets into editable craftPadDesign nodes.
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close Import Modal"
          onClick={() => {
            dialogRef.current?.close();
            onClose();
          }}
        >
          <X size={16} />
        </button>
      </div>

      <div className="panel-tabs" style={{ marginBlockEnd: 12 }}>
        <button
          type="button"
          className="panel-tab"
          aria-pressed={tab === 'figma'}
          onClick={() => setTab('figma')}
        >
          <Link2 size={13} /> Figma API / URL
        </button>
        <button
          type="button"
          className="panel-tab"
          aria-pressed={tab === 'file'}
          onClick={() => setTab('file')}
        >
          <FileCode2 size={13} /> JSON / SVG / Image
        </button>
        <button
          type="button"
          className="panel-tab"
          aria-pressed={tab === 'plugin'}
          onClick={() => setTab('plugin')}
        >
          <Upload size={13} /> Plugin & Clipboard
        </button>
      </div>

      {tab === 'figma' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="field-label">
            <span>Figma File URL or File Key</span>
            <input
              aria-label="Figma File URL or Key"
              className="field-input"
              placeholder="https://www.figma.com/design/abc123XYZ/Design-System"
              value={figmaUrl}
              onChange={(e) => setFigmaUrl(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Figma Access Token (OAuth / Personal Access Token)</span>
            <input
              aria-label="Figma Access Token"
              type="password"
              className="field-input"
              placeholder="figd_..."
              value={figmaToken}
              onChange={(e) => setFigmaToken(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Project Name (optional)</span>
            <input
              aria-label="Imported Project Name"
              className="field-input"
              placeholder="Auto-detect from Figma file title"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </label>
          <p className="muted-note" style={{ margin: 0 }}>
            Tokens are forwarded only for this request over TLS to api.figma.com and never persisted on disk or logs.
          </p>
          <button
            type="button"
            className="primary-btn"
            disabled={busy || !figmaUrl.trim() || !figmaToken.trim()}
            onClick={() => void handleFigmaImport()}
          >
            {busy ? 'Importing from Figma…' : 'Import from Figma'}
          </button>
        </div>
      )}

      {tab === 'file' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="secondary-btn" style={{ justifyContent: 'center', cursor: 'pointer', padding: '12px' }}>
            <Upload size={14} />
            <span>Select .craftpad, .craftpad.json, .svg, .png, .jpg, or .pdf</span>
            <input
              type="file"
              accept=".craftpad,.json,.svg,.png,.jpg,.jpeg,.webp,.pdf"
              className="visually-hidden"
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
            />
          </label>
          <label className="field-label">
            <span>Or Paste SVG / Figma JSON / .craftpad.json Markup</span>
            <textarea
              aria-label="Paste SVG or Interchange JSON"
              className="field-input"
              rows={5}
              style={{ fontFamily: 'monospace', fontSize: 11 }}
              placeholder="<svg ...>...</svg> or { &quot;format&quot;: &quot;craftpad-interchange&quot;, ... }"
              value={rawPasteText}
              onChange={(e) => setRawPasteText(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="primary-btn"
            disabled={busy || !rawPasteText.trim()}
            onClick={() => {
              const trimmed = rawPasteText.trim();
              void importInterchangePayload(trimmed.startsWith('<') ? 'svg' : 'json', trimmed);
            }}
          >
            {busy ? 'Converting…' : 'Parse & Import'}
          </button>
        </div>
      )}

      {tab === 'plugin' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, lineHeight: 1.5 }}>
          <div className="panel-card">
            <strong style={{ display: 'block', marginBlockEnd: 4 }}>1. Figma Bridge Plugin (Recommended)</strong>
            <span className="muted-note">
              Load <code>figma-plugin/manifest.json</code> inside Figma Desktop (Plugins → Development → Import plugin from manifest), select frames or pages, and export <code>.craftpad.json</code> with editable auto layout, components, fills, and text styles.
            </span>
          </div>
          <div className="panel-card">
            <strong style={{ display: 'block', marginBlockEnd: 4 }}>2. Clipboard Copy/Paste</strong>
            <span className="muted-note">
              In Figma, use <strong>Copy as SVG</strong> or copy layers and press <code>Cmd/Ctrl+V</code> inside the craftPadDesign canvas. Vector SVG payloads convert directly into editable shapes and paths; raster-only clipboard screenshots insert with an informational banner.
            </span>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" style={{ color: 'var(--danger)', fontSize: 12, margin: '10px 0 0' }}>
          {error}
        </p>
      )}

      {report && (
        <section
          aria-label="Import Quality Report"
          style={{
            marginBlockStart: 14,
            padding: 12,
            borderRadius: 10,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBlockEnd: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
              <CheckCircle2 size={15} style={{ color: '#22c55e' }} />
              <span>Import Quality Report ({report.source})</span>
            </div>
            {importedDoc && (
              <button
                type="button"
                className="primary-btn"
                style={{ paddingBlock: 5, fontSize: 12 }}
                onClick={() => {
                  onImportedProject(importedDoc);
                  onClose();
                }}
              >
                Open Imported Design
              </button>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 6,
              fontSize: 11,
              marginBlockEnd: 10,
            }}
          >
            <div>Pages: <strong>{report.pages}</strong></div>
            <div>Frames: <strong>{report.frames}</strong></div>
            <div>Layers: <strong>{report.layers}</strong></div>
            <div>Components: <strong>{report.components}</strong></div>
            <div>Text: <strong>{report.textElements}</strong></div>
            <div>Images: <strong>{report.images}</strong></div>
            <div>Preserved Props: <strong>{report.preservedProperties}</strong></div>
            <div>Unsupported: <strong>{report.unsupportedProperties}</strong></div>
          </div>

          {report.warnings.length > 0 && (
            <div style={{ maxBlockSize: 120, overflow: 'auto', marginBlockEnd: 8 }}>
              <strong style={{ fontSize: 11, display: 'block', marginBlockEnd: 4 }}>
                Conversion Warnings ({report.warnings.length})
              </strong>
              {report.warnings.map((w, idx) => (
                <div key={idx} style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', gap: 5, marginBlockEnd: 3 }}>
                  <AlertTriangle size={12} style={{ flexShrink: 0, color: '#f59e0b', marginTop: 2 }} />
                  <span>
                    {w.nodeName ? `[${w.nodeName}] ` : ''}{w.message}
                  </span>
                </div>
              ))}
            </div>
          )}

          {report.failedAssets.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingBlockStart: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBlockEnd: 4 }}>
                <strong style={{ fontSize: 11, color: '#f59e0b' }}>
                  Failed Assets ({report.failedAssets.length})
                </strong>
                {importedDoc && figmaUrl.trim() && figmaToken.trim() && (
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ fontSize: 11, paddingBlock: 3 }}
                    disabled={busy}
                    onClick={() => void handleRetryFailedAssets()}
                  >
                    <RefreshCw size={11} /> Retry Failed Assets
                  </button>
                )}
              </div>
              {report.failedAssets.map((a, idx) => (
                <div key={idx} style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  • {a.nodeName}: {a.reason}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </dialog>
  );
}
