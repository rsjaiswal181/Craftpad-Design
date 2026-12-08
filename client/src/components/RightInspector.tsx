import { Copy, Component, Trash2 } from 'lucide-react';
import {
  createId,
  FRAME_PRESETS,
  type DesignDocument,
  type DesignNode,
  type LayoutMode,
  type PrototypeInteraction,
} from '@craftpad/shared';
import type { InspectorMode } from '../state/useDesignStore.js';
import { exportNodeToCss } from '../engine/export.js';

interface RightInspectorProps {
  doc: DesignDocument;
  selectedIds: string[];
  mode: InspectorMode;
  setMode: (m: InspectorMode) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onCreateComponent: () => void;
}

export function RightInspector(props: RightInspectorProps) {
  const { doc, selectedIds, mode, setMode, onUpdateNode } = props;
  const node = selectedIds.length === 1 ? doc.nodes[selectedIds[0]] : null;
  const frames = Object.values(doc.nodes).filter(
    (n) => (n.type === 'frame' || n.type === 'component') && !n.parentId,
  );

  const primaryFill = node?.fills[0];
  const primaryStroke = node?.strokes[0];
  const primaryShadow = node?.effects[0];

  const handleColorChange = (hex: string) => {
    if (!node) return;
    if (primaryFill?.type === 'linear-gradient') {
      onUpdateNode(node.id, {
        fills: [{ ...primaryFill, startColor: hex }],
      });
    } else {
      onUpdateNode(node.id, {
        fills: [{ type: 'solid', color: hex, opacity: primaryFill?.opacity ?? 1, visible: true }],
      });
    }
  };

  const handleToggleGradient = () => {
    if (!node) return;
    if (primaryFill?.type === 'linear-gradient') {
      onUpdateNode(node.id, {
        fills: [{ type: 'solid', color: primaryFill.startColor, opacity: 1, visible: true }],
      });
    } else {
      const base = primaryFill?.type === 'solid' ? primaryFill.color : '#6366f1';
      onUpdateNode(node.id, {
        fills: [
          {
            type: 'linear-gradient',
            startColor: base,
            endColor: '#06b6d4',
            angle: 135,
            opacity: 1,
            visible: true,
          },
        ],
      });
    }
  };

  const handleAddInteraction = () => {
    if (!node) return;
    const defaultTarget = frames.find((f) => f.id !== node.id && f.id !== node.parentId)?.id ?? null;
    const nextInteraction: PrototypeInteraction = {
      id: createId('int'),
      trigger: 'on-click',
      action: 'navigate',
      targetFrameId: defaultTarget,
      transition: 'slide-left',
    };
    onUpdateNode(node.id, {
      interactions: [...(node.interactions ?? []), nextInteraction],
    });
  };

  return (
    <aside className="inspector" aria-label="Properties Inspector">
      <div className="tab-bar" role="tablist" aria-label="Inspector Mode">
        {(['design', 'prototype', 'inspect'] as InspectorMode[]).map((tabId) => (
          <button
            key={tabId}
            type="button"
            role="tab"
            aria-selected={mode === tabId}
            className="tab-btn"
            style={{ textTransform: 'capitalize' }}
            onClick={() => setMode(tabId)}
          >
            {tabId}
          </button>
        ))}
      </div>

      {!node ? (
        <div className="panel-section">
          <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: 0 }}>
            {selectedIds.length > 1
              ? `${selectedIds.length} layers selected.`
              : 'Select a layer on the canvas to edit design properties, prototype flows, or inspect CSS.'}
          </p>
          {selectedIds.length > 1 && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="secondary-btn" onClick={props.onDuplicateSelected}>
                <Copy size={13} aria-hidden="true" /> Duplicate
              </button>
              <button type="button" className="secondary-btn" onClick={props.onDeleteSelected}>
                <Trash2 size={13} aria-hidden="true" /> Delete
              </button>
            </div>
          )}
        </div>
      ) : mode === 'design' ? (
        <>
          <div className="panel-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <label htmlFor="node-name" className="visually-hidden">
                Layer Name
              </label>
              <input
                id="node-name"
                className="field-input"
                value={node.name}
                onChange={(e) => onUpdateNode(node.id, { name: e.target.value })}
                style={{ fontWeight: 600 }}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label="Create Component"
                onClick={props.onCreateComponent}
              >
                <Component size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Duplicate Layer"
                onClick={props.onDuplicateSelected}
              >
                <Copy size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Delete Layer"
                onClick={props.onDeleteSelected}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>

            {node.type === 'frame' && !node.parentId && (
              <label className="field-label">
                Device Frame Preset
                <select
                  className="field-input"
                  value=""
                  onChange={(e) => {
                    const preset = FRAME_PRESETS.find((p) => p.id === e.target.value);
                    if (preset) {
                      onUpdateNode(node.id, {
                        name: preset.label,
                        width: preset.width,
                        height: preset.height,
                      });
                    }
                  }}
                >
                  <option value="">Apply frame preset…</option>
                  {FRAME_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.width}×{p.height})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="panel-section">
            <h3 className="panel-title">Layout & Geometry</h3>
            <div className="field-grid">
              <label className="field-label">
                X
                <input
                  type="number"
                  className="field-input"
                  value={Math.round(node.x)}
                  onChange={(e) => onUpdateNode(node.id, { x: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                Y
                <input
                  type="number"
                  className="field-input"
                  value={Math.round(node.y)}
                  onChange={(e) => onUpdateNode(node.id, { y: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                Width
                <input
                  type="number"
                  min={1}
                  className="field-input"
                  value={Math.round(node.width)}
                  onChange={(e) => onUpdateNode(node.id, { width: Math.max(1, Number(e.target.value)) })}
                />
              </label>
              <label className="field-label">
                Height
                <input
                  type="number"
                  min={1}
                  className="field-input"
                  value={Math.round(node.height)}
                  onChange={(e) => onUpdateNode(node.id, { height: Math.max(1, Number(e.target.value)) })}
                />
              </label>
              <label className="field-label">
                Rotation °
                <input
                  type="number"
                  className="field-input"
                  value={Math.round(node.rotation)}
                  onChange={(e) => onUpdateNode(node.id, { rotation: Number(e.target.value) })}
                />
              </label>
              <label className="field-label">
                Radius
                <input
                  type="number"
                  min={0}
                  className="field-input"
                  value={node.cornerRadius ?? 0}
                  onChange={(e) => onUpdateNode(node.id, { cornerRadius: Math.max(0, Number(e.target.value)) })}
                />
              </label>
            </div>
            <label className="field-label">
              Opacity ({Math.round(node.opacity * 100)}%)
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={node.opacity}
                onChange={(e) => onUpdateNode(node.id, { opacity: Number(e.target.value) })}
              />
            </label>
          </div>

          {(node.type === 'frame' || node.type === 'component') && (
            <div className="panel-section">
              <h3 className="panel-title">Auto Layout</h3>
              <div className="field-grid">
                <label className="field-label">
                  Direction
                  <select
                    className="field-input"
                    value={node.layoutMode ?? 'none'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { layoutMode: e.target.value as LayoutMode })
                    }
                  >
                    <option value="none">Freeform</option>
                    <option value="horizontal">Horizontal (Row)</option>
                    <option value="vertical">Vertical (Column)</option>
                  </select>
                </label>
                <label className="field-label">
                  Gap
                  <input
                    type="number"
                    min={0}
                    className="field-input"
                    value={node.itemSpacing ?? 12}
                    onChange={(e) =>
                      onUpdateNode(node.id, { itemSpacing: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </label>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={Boolean(node.clipsContent)}
                  onChange={(e) => onUpdateNode(node.id, { clipsContent: e.target.checked })}
                />
                Clip content inside frame
              </label>
            </div>
          )}

          {node.type === 'text' && (
            <div className="panel-section">
              <h3 className="panel-title">Typography</h3>
              <label className="field-label">
                Text Content
                <textarea
                  className="field-input"
                  rows={3}
                  value={node.characters ?? ''}
                  onChange={(e) => onUpdateNode(node.id, { characters: e.target.value })}
                />
              </label>
              <div className="field-grid">
                <label className="field-label">
                  Size
                  <input
                    type="number"
                    min={8}
                    className="field-input"
                    value={node.fontSize ?? 16}
                    onChange={(e) =>
                      onUpdateNode(node.id, { fontSize: Math.max(8, Number(e.target.value)) })
                    }
                  />
                </label>
                <label className="field-label">
                  Weight
                  <select
                    className="field-input"
                    value={String(node.fontWeight ?? 400)}
                    onChange={(e) => onUpdateNode(node.id, { fontWeight: Number(e.target.value) })}
                  >
                    <option value="400">Regular (400)</option>
                    <option value="500">Medium (500)</option>
                    <option value="600">Semibold (600)</option>
                    <option value="700">Bold (700)</option>
                    <option value="800">ExtraBold (800)</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="panel-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 className="panel-title">Fill</h3>
              <button type="button" className="secondary-btn" onClick={handleToggleGradient}>
                {primaryFill?.type === 'linear-gradient' ? 'Use Solid' : 'Use Gradient'}
              </button>
            </div>
            <div className="field-grid">
              <label className="field-label">
                {primaryFill?.type === 'linear-gradient' ? 'Start Color' : 'Color'}
                <input
                  type="color"
                  className="field-input"
                  style={{ blockSize: 32, padding: 2 }}
                  value={
                    primaryFill?.type === 'linear-gradient'
                      ? primaryFill.startColor
                      : primaryFill?.type === 'solid' && primaryFill.color.startsWith('#')
                        ? primaryFill.color
                        : '#6366f1'
                  }
                  onChange={(e) => handleColorChange(e.target.value)}
                />
              </label>
              {primaryFill?.type === 'linear-gradient' && (
                <label className="field-label">
                  End Color
                  <input
                    type="color"
                    className="field-input"
                    style={{ blockSize: 32, padding: 2 }}
                    value={primaryFill.endColor}
                    onChange={(e) =>
                      onUpdateNode(node.id, {
                        fills: [{ ...primaryFill, endColor: e.target.value }],
                      })
                    }
                  />
                </label>
              )}
            </div>
          </div>

          <div className="panel-section">
            <h3 className="panel-title">Stroke & Shadow</h3>
            <div className="field-grid">
              <label className="field-label">
                Stroke Color
                <input
                  type="color"
                  className="field-input"
                  style={{ blockSize: 32, padding: 2 }}
                  value={
                    primaryStroke?.color.startsWith('#') ? primaryStroke.color : '#64748b'
                  }
                  onChange={(e) =>
                    onUpdateNode(node.id, {
                      strokes: [
                        {
                          color: e.target.value,
                          width: primaryStroke?.width ?? 2,
                          opacity: 1,
                          visible: true,
                        },
                      ],
                    })
                  }
                />
              </label>
              <label className="field-label">
                Stroke Width
                <input
                  type="number"
                  min={0}
                  max={24}
                  className="field-input"
                  value={primaryStroke?.visible ? primaryStroke.width : 0}
                  onChange={(e) => {
                    const width = Math.max(0, Number(e.target.value));
                    onUpdateNode(node.id, {
                      strokes:
                        width === 0
                          ? []
                          : [
                              {
                                color: primaryStroke?.color ?? '#94a3b8',
                                width,
                                opacity: 1,
                                visible: true,
                              },
                            ],
                    });
                  }}
                />
              </label>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={Boolean(primaryShadow?.visible)}
                onChange={(e) =>
                  onUpdateNode(node.id, {
                    effects: e.target.checked
                      ? [
                          {
                            type: 'drop-shadow',
                            color: 'rgba(15, 23, 42, 0.28)',
                            offsetX: 0,
                            offsetY: 12,
                            blur: 28,
                            visible: true,
                          },
                        ]
                      : [],
                  })
                }
              />
              Drop Shadow
            </label>
          </div>
        </>
      ) : mode === 'prototype' ? (
        <div className="panel-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="panel-title">Interactions</h3>
            <button type="button" className="primary-btn" onClick={handleAddInteraction}>
              + Add Flow
            </button>
          </div>
          {(node.interactions ?? []).length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: 12, margin: 0 }}>
              No interactions yet. Add a flow to wire this layer to another screen in Prototype mode.
            </p>
          ) : (
            (node.interactions ?? []).map((inter, idx) => (
              <div
                key={inter.id}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  padding: 10,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  background: 'var(--bg-elevated)',
                }}
              >
                <label className="field-label">
                  Action
                  <select
                    className="field-input"
                    value={inter.action}
                    onChange={(e) => {
                      const next = [...(node.interactions ?? [])];
                      next[idx] = { ...inter, action: e.target.value as 'navigate' | 'back' };
                      onUpdateNode(node.id, { interactions: next });
                    }}
                  >
                    <option value="navigate">On Click → Navigate to</option>
                    <option value="back">On Click → Back</option>
                  </select>
                </label>
                {inter.action === 'navigate' && (
                  <label className="field-label">
                    Target Frame
                    <select
                      className="field-input"
                      value={inter.targetFrameId ?? ''}
                      onChange={(e) => {
                        const next = [...(node.interactions ?? [])];
                        next[idx] = { ...inter, targetFrameId: e.target.value || null };
                        onUpdateNode(node.id, { interactions: next });
                      }}
                    >
                      <option value="">Select destination frame…</option>
                      {frames.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field-label">
                  Animation
                  <select
                    className="field-input"
                    value={inter.transition}
                    onChange={(e) => {
                      const next = [...(node.interactions ?? [])];
                      next[idx] = {
                        ...inter,
                        transition: e.target.value as 'instant' | 'dissolve' | 'slide-left',
                      };
                      onUpdateNode(node.id, { interactions: next });
                    }}
                  >
                    <option value="instant">Instant</option>
                    <option value="dissolve">Dissolve</option>
                    <option value="slide-left">Slide Left</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    const next = (node.interactions ?? []).filter((item) => item.id !== inter.id);
                    onUpdateNode(node.id, { interactions: next });
                  }}
                >
                  Remove Flow
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="panel-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="panel-title">CSS Properties</h3>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => navigator.clipboard?.writeText(exportNodeToCss(node))}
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
            <code>{exportNodeToCss(node)}</code>
          </pre>
        </div>
      )}
    </aside>
  );
}
