import { useEffect, useState } from 'react';
import { Code2, Copy, Eye, Layers, Link2, Sparkles, Trash2 } from 'lucide-react';
import {
  createId,
  toPascalCase,
  type CodeConnectFramework,
  type CodeConnectMapping,
  type DesignDocument,
  type DesignNode,
} from '@craftpad/shared';
import type { VersionSnapshot } from '../state/useDesignStore.js';
import { exportNodeToCss, exportNodeToSvg } from '../engine/export.js';
import { CodegenPanel } from './CodegenPanel.js';

export type InspectUnit = 'px' | 'rem' | '%';

interface DevInspectPanelProps {
  doc: DesignDocument;
  node: DesignNode;
  hoveredNode?: DesignNode | null;
  focusNodeId?: string | null;
  onToggleFocus?: (nodeId: string | null) => void;
  versionSnapshots?: VersionSnapshot[];
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>, recordHistory?: boolean, coalesceKey?: string) => void;
  onExportSelection?: (nodeId: string, format: 'png' | 'png2x' | 'png3x' | 'jpg' | 'svg' | 'pdf') => void;
  onExportHandoffPackage?: () => void;
  onUpsertCodeMapping?: (mapping: CodeConnectMapping) => void;
  onDeleteCodeMapping?: (mappingId: string) => void;
}

export function formatCssUnit(pxValue: number, unit: InspectUnit, parentRefPx = 100): string {
  if (unit === 'rem') {
    const rem = Math.round((pxValue / 16) * 1000) / 1000;
    return `${rem}rem`;
  }
  if (unit === '%') {
    const base = parentRefPx > 0 ? parentRefPx : 100;
    const pct = Math.round((pxValue / base) * 1000) / 10;
    return `${pct}%`;
  }
  return `${Math.round(pxValue * 10) / 10}px`;
}

export function DevInspectPanel(props: DevInspectPanelProps) {
  const { doc, node, hoveredNode } = props;
  const [unit, setUnit] = useState<InspectUnit>('px');
  const [subView, setSubView] = useState<'properties' | 'code'>('properties');
  const [compareVersionId, setCompareVersionId] = useState<string>('');
  const [copiedMsg, setCopiedMsg] = useState<string>('');

  // Component Playground ephemeral state (never mutates doc)
  const linkedComp = node.componentId ? doc.components[node.componentId] : undefined;
  const [playVariantId, setPlayVariantId] = useState<string>(linkedComp?.id ?? '');
  const [playModeId, setPlayModeId] = useState<string>('');
  const [playPropValues, setPlayPropValues] = useState<Record<string, boolean | string>>({});

  // Code Connect mapping editor state for linked component
  const existingMapping = linkedComp
    ? Object.values(doc.codeMappings ?? {}).find((m) => m.componentId === linkedComp.id)
    : undefined;
  const [ccName, setCcName] = useState(
    existingMapping?.codeName ?? (linkedComp ? toPascalCase(linkedComp.name, 'Component') : ''),
  );
  const [ccImportPath, setCcImportPath] = useState(
    existingMapping?.importPath ?? '@/components/ui/Component',
  );
  const [ccFramework, setCcFramework] = useState<CodeConnectFramework>(
    existingMapping?.framework ?? 'react-ts',
  );

  useEffect(() => {
    if (!linkedComp) return;
    setCcName(existingMapping?.codeName ?? toPascalCase(linkedComp.name, 'Component'));
    setCcImportPath(
      existingMapping?.importPath ?? `@/components/ui/${toPascalCase(linkedComp.name, 'Component')}`,
    );
    setCcFramework(existingMapping?.framework ?? 'react-ts');
  }, [linkedComp?.id, existingMapping?.id, existingMapping?.codeName, existingMapping?.importPath, existingMapping?.framework]);

  const parent = node.parentId ? doc.nodes[node.parentId] : null;
  const page = doc.pages.find((p) => p.id === doc.activePageId);
  const parentW = parent?.width ?? 1440;
  const parentH = parent?.height ?? 900;

  const copyText = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedMsg(label);
    setTimeout(() => setCopiedMsg(''), 1400);
  };

  const primaryFill = node.fills.find((f) => f.visible);
  const primaryStroke = node.strokes.find((s) => s.visible);
  const primaryShadow = node.effects.find((e) => e.visible);
  const strokeW = primaryStroke?.width ?? 0;
  const padT = node.paddingTop ?? (node.layoutMode && node.layoutMode !== 'none' ? 16 : 0);
  const padR = node.paddingRight ?? (node.layoutMode && node.layoutMode !== 'none' ? 16 : 0);
  const padB = node.paddingBottom ?? (node.layoutMode && node.layoutMode !== 'none' ? 16 : 0);
  const padL = node.paddingLeft ?? (node.layoutMode && node.layoutMode !== 'none' ? 16 : 0);

  const offsetT = parent ? Math.round(node.y) : 0;
  const offsetR = parent ? Math.round(parent.width - (node.x + node.width)) : 0;
  const offsetB = parent ? Math.round(parent.height - (node.y + node.height)) : 0;
  const offsetL = parent ? Math.round(node.x) : 0;

  // Hover distance measurement against hovered sibling
  const measuredSiblingGap =
    hoveredNode && hoveredNode.id !== node.id
      ? {
          targetName: hoveredNode.name,
          dx: Math.round(
            hoveredNode.x > node.x + node.width
              ? hoveredNode.x - (node.x + node.width)
              : node.x > hoveredNode.x + hoveredNode.width
                ? node.x - (hoveredNode.x + hoveredNode.width)
                : 0,
          ),
          dy: Math.round(
            hoveredNode.y > node.y + node.height
              ? hoveredNode.y - (node.y + node.height)
              : node.y > hoveredNode.y + hoveredNode.height
                ? node.y - (hoveredNode.y + hoveredNode.height)
                : 0,
          ),
        }
      : null;

  // Compute version diff entries from actual stored snapshots
  const comparedSnapshot = props.versionSnapshots?.find((s) => s.id === compareVersionId);
  const prevNode = comparedSnapshot?.document.nodes[node.id];
  const versionDiffs: Array<{ field: string; before: string; after: string }> = [];
  if (comparedSnapshot) {
    if (!prevNode) {
      versionDiffs.push({ field: 'node', before: '(absent)', after: `Added (${node.type})` });
    } else {
      const checkDiff = (field: string, a: unknown, b: unknown) => {
        const sa = JSON.stringify(a);
        const sb = JSON.stringify(b);
        if (sa !== sb) versionDiffs.push({ field, before: sa ?? '—', after: sb ?? '—' });
      };
      checkDiff('width', prevNode.width, node.width);
      checkDiff('height', prevNode.height, node.height);
      checkDiff('x', prevNode.x, node.x);
      checkDiff('y', prevNode.y, node.y);
      checkDiff('fills', prevNode.fills, node.fills);
      checkDiff('characters', prevNode.characters, node.characters);
      checkDiff('devStatus', prevNode.devStatus, node.devStatus);
    }
  }

  // Playground preview values
  const activePlayComp =
    (playVariantId && doc.components[playVariantId]) || linkedComp;
  const activePlayMaster = activePlayComp ? doc.nodes[activePlayComp.masterNodeId] : null;
  const playCollections = Object.values(doc.variableCollections ?? {});
  const siblingVariants = linkedComp
    ? Object.values(doc.components).filter(
        (c) =>
          c.id === linkedComp.id ||
          (linkedComp.variantGroup && c.variantGroup === linkedComp.variantGroup),
      )
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {/* Dev Mode Toolbar Bar: Units, View Switch, Focus View */}
      <div className="panel-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'inline-flex', gap: 2 }}>
            <button
              type="button"
              className={subView === 'properties' ? 'primary-btn' : 'secondary-btn'}
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => setSubView('properties')}
            >
              <Layers size={11} aria-hidden="true" /> Properties
            </button>
            <button
              type="button"
              className={subView === 'code' ? 'primary-btn' : 'secondary-btn'}
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => setSubView('code')}
            >
              <Code2 size={11} aria-hidden="true" /> Code
            </button>
          </div>
          <select
            aria-label="Inspect Unit"
            className="field-input"
            style={{ width: 'auto', fontSize: 11, padding: '3px 6px' }}
            value={unit}
            onChange={(e) => setUnit(e.target.value as InspectUnit)}
          >
            <option value="px">px</option>
            <option value="rem">rem</option>
            <option value="%">%</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
          {props.onToggleFocus && (
            <button
              type="button"
              className={props.focusNodeId === node.id ? 'primary-btn' : 'secondary-btn'}
              style={{ flex: 1, fontSize: 11 }}
              onClick={() =>
                props.onToggleFocus?.(props.focusNodeId === node.id ? null : node.id)
              }
            >
              <Eye size={12} aria-hidden="true" />
              {props.focusNodeId === node.id ? 'Exit Focus View' : 'Isolate in Focus View'}
            </button>
          )}
          {copiedMsg && (
            <span role="status" style={{ fontSize: 10, color: 'var(--success)' }}>
              Copied {copiedMsg}
            </span>
          )}
        </div>
      </div>

      {/* 5-Stage Dev Status & Notes */}
      <div className="panel-section">
        <h3 className="panel-title">Developer Status & Annotation</h3>
        <label className="field-label">
          Handoff Status
          <select
            aria-label="Developer Status"
            className="field-input"
            value={node.devStatus ?? 'none'}
            onChange={(e) =>
              props.onUpdateNode(node.id, {
                devStatus: e.target.value as DesignNode['devStatus'],
              })
            }
          >
            <option value="none">Not Marked</option>
            <option value="draft">Draft</option>
            <option value="in-progress">In Progress</option>
            <option value="ready-for-dev">Ready for Development</option>
            <option value="ready">Ready for Dev (Legacy)</option>
            <option value="in-development">In Development</option>
            <option value="completed">Completed</option>
            <option value="changes-requested">Changes Requested</option>
          </select>
        </label>
        <label className="field-label">
          Engineering Note
          <textarea
            aria-label="Developer Note"
            className="field-input"
            rows={2}
            placeholder="Document interaction states, tokens, or edge cases…"
            value={node.devNote ?? ''}
            onChange={(e) => props.onUpdateNode(node.id, { devNote: e.target.value }, true, 'devNote')}
          />
        </label>
      </div>

      {subView === 'properties' ? (
        <>
          {/* Interactive Visual Box Model */}
          <div className="panel-section">
            <h3 className="panel-title">Box Model ({unit})</h3>
            <div
              aria-label="Visual Box Model"
              style={{
                border: '1px dashed var(--border-strong)',
                borderRadius: 8,
                padding: 8,
                background: 'rgba(244, 63, 94, 0.06)',
                fontSize: 10,
                textAlign: 'center',
              }}
            >
              <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>
                Offset: {offsetT}/{offsetR}/{offsetB}/{offsetL}
              </div>
              <div
                style={{
                  border: `1px solid ${primaryStroke?.color ?? 'var(--border-subtle)'}`,
                  borderRadius: 6,
                  padding: 8,
                  background: 'rgba(245, 158, 11, 0.08)',
                }}
              >
                <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>
                  Border: {formatCssUnit(strokeW, unit, parentW)} · Padding: {padT}/{padR}/{padB}/{padL}
                </div>
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ width: '100%', justifyContent: 'center', fontSize: 11 }}
                  onClick={() =>
                    copyText(
                      `${formatCssUnit(node.width, unit, parentW)} × ${formatCssUnit(node.height, unit, parentH)}`,
                      'dimensions',
                    )
                  }
                >
                  {formatCssUnit(node.width, unit, parentW)} × {formatCssUnit(node.height, unit, parentH)}
                </button>
              </div>
            </div>
          </div>

          {/* General */}
          <div className="panel-section">
            <h3 className="panel-title">General</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
              <div><strong>Name:</strong> {node.name}</div>
              <div><strong>Type:</strong> {node.type}</div>
              <div><strong>ID:</strong> {node.id}</div>
              <div><strong>Page:</strong> {page?.name ?? '—'}</div>
              <div><strong>Parent:</strong> {parent?.name ?? 'Page Root'}</div>
              <div><strong>Rot:</strong> {Math.round(node.rotation * 10) / 10}°</div>
              <div><strong>Visible:</strong> {node.visible ? 'Yes' : 'Hidden'}</div>
              <div><strong>Locked:</strong> {node.locked ? 'Yes' : 'No'}</div>
            </div>
          </div>

          {/* Layout & Spacing */}
          <div className="panel-section">
            <h3 className="panel-title">Layout & Spacing</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
              <div style={{ padding: 6, borderRadius: 6, background: 'var(--bg-elevated)' }}>
                Size: <strong>{formatCssUnit(node.width, unit, parentW)} × {formatCssUnit(node.height, unit, parentH)}</strong>
              </div>
              <div style={{ padding: 6, borderRadius: 6, background: 'var(--bg-elevated)' }}>
                Pos: <strong>{formatCssUnit(node.x, unit, parentW)}, {formatCssUnit(node.y, unit, parentH)}</strong>
              </div>
              <div><strong>Flow:</strong> {node.layoutMode ?? 'none'}</div>
              <div><strong>Pos Mode:</strong> {node.layoutPositioning ?? 'auto'}</div>
              {node.layoutMode && node.layoutMode !== 'none' && (
                <>
                  <div><strong>Gap:</strong> {formatCssUnit(node.itemSpacing ?? 12, unit, parentW)}</div>
                  <div><strong>Align:</strong> {node.primaryAxisAlign ?? 'start'} / {node.counterAxisAlign ?? 'start'}</div>
                </>
              )}
              {parent && (
                <div style={{ gridColumn: '1 / -1', padding: 6, borderRadius: 6, background: 'var(--bg-elevated)' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Parent Offsets (T/R/B/L): </span>
                  <strong>{offsetT} / {offsetR} / {offsetB} / {offsetL} px</strong>
                </div>
              )}
              {measuredSiblingGap && (
                <div style={{ gridColumn: '1 / -1', padding: 6, borderRadius: 6, background: 'rgba(244, 63, 94, 0.12)' }}>
                  Distance to {measuredSiblingGap.targetName}: dX {formatCssUnit(measuredSiblingGap.dx, unit, parentW)}, dY {formatCssUnit(measuredSiblingGap.dy, unit, parentH)}
                </div>
              )}
            </div>
          </div>

          {/* Appearance */}
          <div className="panel-section">
            <h3 className="panel-title">Appearance</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
              <div><strong>Opacity:</strong> {Math.round(node.opacity * 100)}%</div>
              <div><strong>Radius:</strong> {formatCssUnit(node.cornerRadius ?? 0, unit, node.width)}</div>
              {primaryFill && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>
                    <strong>Fill:</strong>{' '}
                    {primaryFill.type === 'solid'
                      ? primaryFill.color
                      : `${primaryFill.startColor} → ${primaryFill.endColor}`}
                  </span>
                  {primaryFill.type === 'solid' && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Copy Fill Hex"
                      onClick={() => copyText(primaryFill.color, primaryFill.color)}
                    >
                      <Copy size={11} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
              {primaryStroke && (
                <div><strong>Stroke:</strong> {formatCssUnit(primaryStroke.width, unit, parentW)} {primaryStroke.color}</div>
              )}
              {primaryShadow && (
                <div><strong>Shadow:</strong> {primaryShadow.offsetX}/{primaryShadow.offsetY} blur {primaryShadow.blur}px</div>
              )}
            </div>
          </div>

          {/* Typography */}
          {node.type === 'text' && (
            <div className="panel-section">
              <h3 className="panel-title">Typography</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 11 }}>
                <div style={{ gridColumn: '1 / -1' }}><strong>Font:</strong> {node.fontFamily ?? 'Inter, sans-serif'}</div>
                <div><strong>Size:</strong> {formatCssUnit(node.fontSize ?? 16, unit, parentH)}</div>
                <div><strong>Weight:</strong> {node.fontWeight ?? 400}</div>
                <div><strong>Line H:</strong> {node.lineHeight ?? 1.3}</div>
                <div><strong>Track:</strong> {node.letterSpacing ?? 0}px</div>
              </div>
            </div>
          )}

          {/* Components & Isolated Playground */}
          {(linkedComp || node.fillStyleId || node.textStyleId || node.variableBindings) && (
            <div className="panel-section">
              <h3 className="panel-title">Components & Tokens</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                {linkedComp && (
                  <div>
                    Component: <strong>{linkedComp.name}</strong>
                    {linkedComp.variantProperties?.Variant
                      ? ` (${linkedComp.variantProperties?.Variant})`
                      : ''}
                  </div>
                )}
                {node.fillStyleId && doc.styles?.[node.fillStyleId] && (
                  <div>Fill Style: {doc.styles[node.fillStyleId].name}</div>
                )}
                {node.textStyleId && doc.styles?.[node.textStyleId] && (
                  <div>Text Style: {doc.styles[node.textStyleId].name}</div>
                )}
                {node.variableBindings?.fillColor &&
                  doc.variables?.[node.variableBindings.fillColor] && (
                    <div>Color Token: {doc.variables[node.variableBindings.fillColor].name}</div>
                  )}
                {node.overriddenFields && node.overriddenFields.length > 0 && (
                  <div><strong>Overrides:</strong> {node.overriddenFields.join(', ')}</div>
                )}
              </div>

              {linkedComp && (
                <div
                  aria-label="Component Playground"
                  style={{
                    marginTop: 8,
                    padding: 8,
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Sparkles size={11} aria-hidden="true" /> Component Playground (Sandbox)
                  </div>
                  {siblingVariants.length > 1 && (
                    <label className="field-label">
                      Preview Variant
                      <select
                        aria-label="Playground Variant"
                        className="field-input"
                        value={playVariantId || linkedComp.id}
                        onChange={(e) => setPlayVariantId(e.target.value)}
                      >
                        {siblingVariants.map((sv) => (
                          <option key={sv.id} value={sv.id}>
                            {sv.variantProperties?.Variant ?? sv.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {playCollections[0] && (
                    <label className="field-label">
                      Preview Mode
                      <select
                        aria-label="Playground Theme Mode"
                        className="field-input"
                        value={playModeId || playCollections[0].activeModeId}
                        onChange={(e) => setPlayModeId(e.target.value)}
                      >
                        {playCollections[0].modes.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(activePlayComp?.props ?? []).map((cp) => {
                    const val =
                      playPropValues[cp.id] !== undefined
                        ? playPropValues[cp.id]
                        : node.componentPropValues?.[cp.id] ?? cp.defaultValue;
                    return cp.type === 'boolean' ? (
                      <label key={cp.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) =>
                            setPlayPropValues((p) => ({ ...p, [cp.id]: e.target.checked }))
                          }
                        />
                        {cp.name}
                      </label>
                    ) : (
                      <label key={cp.id} className="field-label">
                        {cp.name}
                        <input
                          className="field-input"
                          value={String(val)}
                          onChange={(e) =>
                            setPlayPropValues((p) => ({ ...p, [cp.id]: e.target.value }))
                          }
                        />
                      </label>
                    );
                  })}
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 6,
                      background: '#0f172a',
                      color: '#f8fafc',
                      fontSize: 11,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span>{activePlayMaster?.name ?? node.name}</span>
                    <span>
                      {Object.values(playPropValues).find((v) => typeof v === 'string') ??
                        activePlayMaster?.characters ??
                        ''}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Code Connect Component Mapping */}
          {linkedComp && (
            <div className="panel-section" aria-label="Code Connect Mapping">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Link2 size={12} aria-hidden="true" /> Code Connect
                </h3>
                {existingMapping && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove Code Connect Mapping"
                    onClick={() => props.onDeleteCodeMapping?.(existingMapping.id)}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="field-label">
                  Code Component Name
                  <input
                    aria-label="Code Component Name"
                    className="field-input"
                    value={ccName}
                    onChange={(e) => setCcName(e.target.value)}
                  />
                </label>
                <label className="field-label">
                  Import Path
                  <input
                    aria-label="Code Import Path"
                    className="field-input"
                    value={ccImportPath}
                    onChange={(e) => setCcImportPath(e.target.value)}
                  />
                </label>
                <label className="field-label">
                  Mapping Framework
                  <select
                    aria-label="Code Connect Framework"
                    className="field-input"
                    value={ccFramework}
                    onChange={(e) => setCcFramework(e.target.value as CodeConnectFramework)}
                  >
                    <option value="react-ts">React + TypeScript</option>
                    <option value="react">React (JSX)</option>
                    <option value="nextjs">Next.js</option>
                    <option value="react-native-ts">React Native + TS</option>
                    <option value="react-native">React Native</option>
                    <option value="vue">Vue</option>
                    <option value="flutter">Flutter</option>
                    <option value="swiftui">SwiftUI</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={!ccName.trim() || !ccImportPath.trim()}
                  onClick={() =>
                    props.onUpsertCodeMapping?.({
                      id: existingMapping?.id ?? createId('cc'),
                      componentId: linkedComp.id,
                      codeName: ccName.trim(),
                      importPath: ccImportPath.trim(),
                      framework: ccFramework,
                      propMap: existingMapping?.propMap ?? {},
                      variantMap: existingMapping?.variantMap ?? {},
                    })
                  }
                >
                  Save Code Mapping
                </button>
                {existingMapping && (
                  <div style={{ fontSize: 11, color: '#22c55e' }}>
                    Connected: <code>{`import { ${existingMapping.codeName} } from '${existingMapping.importPath}'`}</code>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Prototype Specs */}
          {node.interactions && node.interactions.length > 0 && (
            <div className="panel-section">
              <h3 className="panel-title">Prototype Specs</h3>
              {node.interactions.map((inter) => (
                <div key={inter.id} style={{ fontSize: 11 }}>
                  <strong>{inter.trigger}</strong> → {inter.action}{' '}
                  {inter.targetFrameId ? `(${doc.nodes[inter.targetFrameId]?.name ?? inter.targetFrameId})` : ''} · {inter.transition} ({inter.durationMs ?? 280}ms)
                </div>
              ))}
            </div>
          )}

          {/* Version Property Comparison */}
          {props.versionSnapshots && props.versionSnapshots.length > 0 && (
            <div className="panel-section">
              <h3 className="panel-title">Compare Saved Version</h3>
              <select
                aria-label="Compare Saved Version"
                className="field-input"
                value={compareVersionId}
                onChange={(e) => setCompareVersionId(e.target.value)}
              >
                <option value="">Select checkpoint…</option>
                {props.versionSnapshots.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({new Date(v.savedAt).toLocaleTimeString()})
                  </option>
                ))}
              </select>
              {compareVersionId && (
                <div style={{ marginTop: 6, fontSize: 11 }}>
                  {versionDiffs.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }}>No property changes since checkpoint.</span>
                  ) : (
                    versionDiffs.map((d) => (
                      <div key={d.field} style={{ padding: '2px 0' }}>
                        <strong>{d.field}:</strong> {d.before} → {d.after}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </>
      ) : null}

      {/* Multi-Target Design-to-Code Generator in Code Sub-view */}
      {subView === 'code' && (
        <div className="panel-section">
          <CodegenPanel doc={doc} selectedIds={[node.id]} />
        </div>
      )}

      {/* Export & Code Blocks (visible in Code sub-view and accessible directly for CSS/SVG inspection) */}
      {props.onExportSelection && (
        <div className="panel-section">
          <h3 className="panel-title">Export Selected Asset</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'png')}
            >
              Download PNG
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'png2x')}
            >
              Download PNG @2x
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'png3x')}
            >
              Download PNG @3x
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'jpg')}
            >
              Download JPG
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'svg')}
            >
              Download SVG
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => props.onExportSelection?.(node.id, 'pdf')}
            >
              Download PDF
            </button>
          </div>
          {props.onExportHandoffPackage && (
            <button
              type="button"
              className="primary-btn"
              style={{ marginTop: 8, inlineSize: '100%' }}
              onClick={props.onExportHandoffPackage}
            >
              Download Developer Handoff ZIP
            </button>
          )}
        </div>
      )}

      <div className="panel-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="panel-title">CSS Properties</h3>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => copyText(exportNodeToCss(node, doc, unit), 'CSS')}
          >
            <Copy size={12} aria-hidden="true" /> Copy CSS
          </button>
        </div>
        <pre
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 8,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            fontSize: 11,
            overflowX: 'auto',
            lineHeight: 1.5,
          }}
        >
          <code>{exportNodeToCss(node, doc, unit)}</code>
        </pre>
      </div>

      <div className="panel-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 className="panel-title">SVG Markup</h3>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => copyText(exportNodeToSvg(doc, node.id), 'SVG')}
          >
            <Copy size={12} aria-hidden="true" /> Copy SVG
          </button>
        </div>
        <pre
          style={{
            margin: 0,
            padding: 10,
            borderRadius: 8,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            fontSize: 10,
            overflowX: 'auto',
            maxHeight: 160,
            lineHeight: 1.45,
          }}
        >
          <code>{exportNodeToSvg(doc, node.id)}</code>
        </pre>
      </div>
    </div>
  );
}
