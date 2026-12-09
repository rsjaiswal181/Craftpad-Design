import { useMemo, useState } from 'react';
import { Archive, Code2, Copy, Download, Eye, FileCode2, RefreshCw } from 'lucide-react';
import {
  buildZipArchive,
  CODEGEN_TARGETS,
  generateDesignCode,
  type CodegenScope,
  type CodegenTarget,
  type DesignDocument,
} from '@craftpad/shared';
import { downloadBytesFile, downloadTextFile } from '../engine/export.js';

interface CodegenPanelProps {
  doc: DesignDocument;
  selectedIds: string[];
}

export function CodegenPanel({ doc, selectedIds }: CodegenPanelProps) {
  const [target, setTarget] = useState<CodegenTarget>('react-ts');
  const [scope, setScope] = useState<CodegenScope>('frame');
  const [useTokens, setUseTokens] = useState(true);
  const [useProjectMappings, setUseProjectMappings] = useState(true);
  const [regenSeed, setRegenSeed] = useState(0);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  const result = useMemo(
    () =>
      generateDesignCode(doc, {
        target,
        scope,
        selectedIds,
        pageId: doc.activePageId,
        useTokens,
        useProjectMappings,
      }),
    [doc, target, scope, selectedIds, useTokens, useProjectMappings, regenSeed],
  );

  const activeFile = result.files[selectedFileIndex] ?? result.files[0];

  const handleDownloadZip = () => {
    const zipBytes = buildZipArchive(
      result.files.map((f) => ({ path: f.path, data: f.content })),
    );
    const slug = doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'craftpad';
    downloadBytesFile(`${slug}-${target}.zip`, zipBytes, 'application/zip');
  };

  return (
    <div
      aria-label="Design-to-Code Generator"
      style={{
        borderTop: '1px solid var(--border-subtle)',
        paddingTop: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 5 }}>
          <Code2 size={12} aria-hidden="true" /> Code Generator (15 Targets)
        </h3>
        <button
          type="button"
          className="icon-btn"
          aria-label="Regenerate Code"
          title="Regenerate Code"
          onClick={() => setRegenSeed((s) => s + 1)}
        >
          <RefreshCw size={12} aria-hidden="true" />
        </button>
      </div>

      <div className="field-grid">
        <label className="field-label">
          Framework Target
          <select
            aria-label="Codegen Framework"
            className="field-input"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value as CodegenTarget);
              setSelectedFileIndex(0);
            }}
          >
            <optgroup label="Web Targets">
              {CODEGEN_TARGETS.filter((t) => t.group === 'web').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Mobile Targets">
              {CODEGEN_TARGETS.filter((t) => t.group === 'mobile').map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="field-label">
          Scope
          <select
            aria-label="Codegen Scope"
            className="field-input"
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as CodegenScope);
              setSelectedFileIndex(0);
            }}
          >
            <option value="selection">Selected Layer</option>
            <option value="frame">Active Frame</option>
            <option value="page">Active Page</option>
            <option value="project">Complete Project</option>
          </select>
        </label>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
        <input
          type="checkbox"
          checked={useTokens}
          onChange={(e) => setUseTokens(e.target.checked)}
        />
        Use Design System CSS Tokens
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
        <input
          type="checkbox"
          checked={useProjectMappings}
          onChange={(e) => setUseProjectMappings(e.target.checked)}
        />
        Use Code Connect Mappings
      </label>

      {/* Generated File Tree */}
      <div
        role="listbox"
        aria-label="Generated Files"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          padding: 4,
          borderRadius: 6,
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {result.files.map((file, idx) => (
          <button
            key={file.path}
            type="button"
            role="option"
            aria-selected={idx === selectedFileIndex}
            className={`menu-item ${idx === selectedFileIndex ? 'selected' : ''}`}
            style={{ fontSize: 11, padding: '4px 6px' }}
            onClick={() => setSelectedFileIndex(idx)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <FileCode2 size={11} aria-hidden="true" />
              {file.path}
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{file.language}</span>
          </button>
        ))}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {activeFile && (
          <>
            <button
              type="button"
              className="secondary-btn"
              style={{ fontSize: 11 }}
              onClick={() => navigator.clipboard?.writeText(activeFile.content)}
            >
              <Copy size={11} aria-hidden="true" /> Copy File
            </button>
            <button
              type="button"
              className="secondary-btn"
              style={{ fontSize: 11 }}
              onClick={() => downloadTextFile(activeFile.path.split('/').pop() ?? 'code.txt', activeFile.content)}
            >
              <Download size={11} aria-hidden="true" /> Export File
            </button>
          </>
        )}
        <button type="button" className="primary-btn" style={{ fontSize: 11 }} onClick={handleDownloadZip}>
          <Archive size={11} aria-hidden="true" /> Download ZIP
        </button>
        {result.previewHtml && (
          <button
            type="button"
            className="secondary-btn"
            style={{ fontSize: 11 }}
            onClick={() => setShowPreview((p) => !p)}
          >
            <Eye size={11} aria-hidden="true" /> {showPreview ? 'Hide Preview' : 'Live Preview'}
          </button>
        )}
      </div>

      {showPreview && result.previewHtml && (
        <iframe
          title="Generated Code Live Preview"
          sandbox=""
          srcDoc={result.previewHtml}
          style={{
            width: '100%',
            height: 180,
            borderRadius: 8,
            border: '1px solid var(--border-strong)',
            background: '#0f172a',
          }}
        />
      )}

      {activeFile && (
        <pre
          aria-label="Generated Code Output"
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 8,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            fontSize: 10,
            overflowX: 'auto',
            maxHeight: 240,
            lineHeight: 1.45,
          }}
        >
          <code>{activeFile.content}</code>
        </pre>
      )}
    </div>
  );
}
