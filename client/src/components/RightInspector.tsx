import { useState } from 'react';
import { Copy, Component, FlipHorizontal, FlipVertical, FolderKanban, Trash2, Unlink } from 'lucide-react';
import {
  createId,
  FRAME_PRESETS,
  type AxisAlign,
  type ComponentDef,
  type ConstraintAxis,
  type DesignDocument,
  type DesignNode,
  type LayoutMode,
  type PrototypeInteraction,
  type SizingMode,
  type StyleKind,
  type VariableBindings,
} from '@craftpad/shared';
import type { BooleanOpKind } from '../engine/boolean.js';
import type { InspectorMode } from '../state/useDesignStore.js';
import { exportNodeToCss, exportNodeToSvg } from '../engine/export.js';

interface RightInspectorProps {
  doc: DesignDocument;
  selectedIds: string[];
  mode: InspectorMode;
  setMode: (m: InspectorMode) => void;
  editingPathNodeId?: string | null;
  setEditingPathNodeId?: (id: string | null) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>, recordHistory?: boolean, coalesceKey?: string) => void;
  onDeleteSelected: () => void;
  onDuplicateSelected: () => void;
  onCreateComponent: () => void;
  onDetachInstance?: () => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  onAlignSelected?: (align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  onDistributeSelected?: (axis: 'horizontal' | 'vertical') => void;
  onTidyUpSelected?: () => void;
  onBooleanOp?: (op: BooleanOpKind) => void;
  onAddGuide?: (orientation: 'horizontal' | 'vertical', position: number) => void;
  onRemoveGuide?: (guideId: string) => void;
  onApplyStyle?: (nodeId: string, kind: StyleKind, styleId: string | null) => void;
  onCreateStyle?: (nodeId: string, kind: StyleKind, name: string) => void;
  onBindVariable?: (nodeId: string, field: keyof VariableBindings, variableId: string | null) => void;
  onUpdateComponentDef?: (
    componentId: string,
    patch: Partial<Pick<ComponentDef, 'name' | 'description' | 'variantGroup' | 'variantProperties' | 'props'>>,
  ) => void;
  onCreateVariant?: (componentId: string, variantName: string) => void;
  onSetInstanceProp?: (nodeId: string, propId: string, value: boolean | string) => void;
  onSwapInstance?: (nodeId: string, targetComponentId: string) => void;
  onExportSelection?: (nodeId: string, format: 'png' | 'png2x' | 'svg' | 'pdf') => void;
}

export function RightInspector(props: RightInspectorProps) {
  const { doc, selectedIds, mode, setMode, onUpdateNode } = props;
  const [guideOrientation, setGuideOrientation] = useState<'horizontal' | 'vertical'>('vertical');
  const [guidePos, setGuidePos] = useState('200');
  const activePage = doc.pages.find((p) => p.id === doc.activePageId);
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
      durationMs: 280,
      easing: 'ease-out',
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
            <>
              {props.onAlignSelected && (
                <div>
                  <div className="panel-title" style={{ marginBottom: 6 }}>Align</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('left')}>Left</button>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('center')}>Center</button>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('right')}>Right</button>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('top')}>Top</button>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('middle')}>Middle</button>
                    <button type="button" className="secondary-btn" onClick={() => props.onAlignSelected?.('bottom')}>Bottom</button>
                  </div>
                </div>
              )}
              {selectedIds.length >= 2 && (props.onDistributeSelected || props.onTidyUpSelected) && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {selectedIds.length >= 3 && props.onDistributeSelected && (
                    <>
                      <button type="button" className="secondary-btn" style={{ flex: 1 }} onClick={() => props.onDistributeSelected?.('horizontal')}>Distribute H</button>
                      <button type="button" className="secondary-btn" style={{ flex: 1 }} onClick={() => props.onDistributeSelected?.('vertical')}>Distribute V</button>
                    </>
                  )}
                  {props.onTidyUpSelected && (
                    <button type="button" className="secondary-btn" style={{ flex: 1 }} onClick={props.onTidyUpSelected}>
                      Tidy Up
                    </button>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {props.onGroupSelected && (
                  <button type="button" className="primary-btn" onClick={props.onGroupSelected}>
                    <FolderKanban size={13} aria-hidden="true" /> Group
                  </button>
                )}
                <button type="button" className="secondary-btn" onClick={props.onDuplicateSelected}>
                  <Copy size={13} aria-hidden="true" /> Duplicate
                </button>
                <button type="button" className="secondary-btn" onClick={props.onDeleteSelected}>
                  <Trash2 size={13} aria-hidden="true" /> Delete
                </button>
              </div>
              {props.onBooleanOp && (
                <div>
                  <div className="panel-title" style={{ marginBottom: 6 }}>Boolean Combine</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    <button type="button" className="secondary-btn" onClick={() => props.onBooleanOp?.('union')}>
                      Union
                    </button>
                    <button type="button" className="secondary-btn" onClick={() => props.onBooleanOp?.('subtract')}>
                      Subtract
                    </button>
                    <button type="button" className="secondary-btn" onClick={() => props.onBooleanOp?.('intersect')}>
                      Intersect
                    </button>
                    <button type="button" className="secondary-btn" onClick={() => props.onBooleanOp?.('exclude')}>
                      Exclude
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {selectedIds.length === 0 && props.onAddGuide && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, marginTop: 4 }}>
              <div className="panel-title" style={{ marginBottom: 6 }}>Page Guides</div>
              <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
                <select
                  aria-label="Guide Axis"
                  className="field-input"
                  value={guideOrientation}
                  onChange={(e) => setGuideOrientation(e.target.value as 'horizontal' | 'vertical')}
                >
                  <option value="vertical">Vertical (X)</option>
                  <option value="horizontal">Horizontal (Y)</option>
                </select>
                <input
                  aria-label="Guide Position"
                  type="number"
                  className="field-input"
                  value={guidePos}
                  onChange={(e) => setGuidePos(e.target.value)}
                  style={{ maxWidth: 72 }}
                />
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => props.onAddGuide?.(guideOrientation, Number(guidePos) || 0)}
                >
                  + Guide
                </button>
              </div>
              {(activePage?.guides ?? []).map((g) => (
                <div
                  key={g.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: 11,
                    padding: '3px 6px',
                    background: 'var(--bg-elevated)',
                    borderRadius: 6,
                    marginBottom: 4,
                  }}
                >
                  <span>
                    {g.orientation === 'vertical' ? 'X' : 'Y'}: {g.position}px
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${g.orientation} guide at ${g.position}`}
                    onClick={() => props.onRemoveGuide?.(g.id)}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </div>
              ))}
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
                onChange={(e) => onUpdateNode(node.id, { name: e.target.value }, true, 'name')}
                style={{ fontWeight: 600 }}
              />
              {node.type === 'instance' && props.onDetachInstance ? (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Detach Instance"
                  title="Detach Instance"
                  onClick={props.onDetachInstance}
                >
                  <Unlink size={14} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Create Component"
                  title="Create Component"
                  onClick={props.onCreateComponent}
                >
                  <Component size={14} aria-hidden="true" />
                </button>
              )}
              {node.type === 'group' && props.onUngroupSelected && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Ungroup Layers"
                  title="Ungroup (⌘⇧G)"
                  onClick={props.onUngroupSelected}
                >
                  <FolderKanban size={14} aria-hidden="true" />
                </button>
              )}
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

            {node.type === 'component' && node.componentId && doc.components[node.componentId] && (
              <div className="panel-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="panel-title">Component & Variants</h3>
                  {props.onCreateVariant && (
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => {
                        const existingVariants = Object.values(doc.components).filter(
                          (c) =>
                            c.variantGroup &&
                            c.variantGroup === doc.components[node.componentId!]?.variantGroup,
                        ).length;
                        props.onCreateVariant?.(node.componentId!, `Variant ${existingVariants + 1}`);
                      }}
                    >
                      + Variant
                    </button>
                  )}
                </div>
                <div className="field-grid">
                  <label className="field-label">
                    Variant Group
                    <input
                      className="field-input"
                      value={doc.components[node.componentId].variantGroup ?? ''}
                      placeholder="e.g. Button"
                      onChange={(e) =>
                        props.onUpdateComponentDef?.(node.componentId!, {
                          variantGroup: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="field-label">
                    Variant Value
                    <input
                      className="field-input"
                      value={doc.components[node.componentId].variantProperties?.Variant ?? ''}
                      placeholder="e.g. Primary"
                      onChange={(e) =>
                        props.onUpdateComponentDef?.(node.componentId!, {
                          variantProperties: {
                            ...(doc.components[node.componentId!].variantProperties ?? {}),
                            Variant: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ flex: 1, fontSize: 11 }}
                    onClick={() => {
                      const comp = doc.components[node.componentId!];
                      const firstText = (node.children ?? [])
                        .map((cid) => doc.nodes[cid])
                        .find((c) => c?.type === 'text');
                      const nextProps = [
                        ...(comp.props ?? []),
                        {
                          id: createId('prop'),
                          name: 'Label',
                          type: 'text' as const,
                          defaultValue: firstText?.characters ?? node.characters ?? 'Label',
                          ...(firstText ? { targetNodeId: firstText.id } : {}),
                        },
                      ];
                      props.onUpdateComponentDef?.(comp.id, { props: nextProps });
                    }}
                  >
                    + Text Prop
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ flex: 1, fontSize: 11 }}
                    onClick={() => {
                      const comp = doc.components[node.componentId!];
                      const firstChildId = node.children?.[0];
                      const nextProps = [
                        ...(comp.props ?? []),
                        {
                          id: createId('prop'),
                          name: 'Show Icon',
                          type: 'boolean' as const,
                          defaultValue: true,
                          ...(firstChildId ? { targetNodeId: firstChildId } : {}),
                        },
                      ];
                      props.onUpdateComponentDef?.(comp.id, { props: nextProps });
                    }}
                  >
                    + Boolean Prop
                  </button>
                </div>
                {(doc.components[node.componentId].props ?? []).map((cp) => (
                  <div
                    key={cp.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 11,
                      marginTop: 6,
                      padding: '4px 6px',
                      background: 'var(--bg-elevated)',
                      borderRadius: 6,
                    }}
                  >
                    <span>
                      {cp.name} ({cp.type})
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${cp.name} prop`}
                      onClick={() => {
                        const comp = doc.components[node.componentId!];
                        props.onUpdateComponentDef?.(comp.id, {
                          props: (comp.props ?? []).filter((p) => p.id !== cp.id),
                        });
                      }}
                    >
                      <Trash2 size={11} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {node.type === 'instance' && (
              <div className="panel-section">
                <h3 className="panel-title">Instance & Variants</h3>
                <label className="field-label">
                  Swap Component
                  <select
                    aria-label="Swap Component"
                    className="field-input"
                    value={node.componentId ?? ''}
                    onChange={(e) => {
                      if (e.target.value && e.target.value !== node.componentId) {
                        props.onSwapInstance?.(node.id, e.target.value);
                      }
                    }}
                  >
                    {Object.values(doc.components).map((comp) => (
                      <option key={comp.id} value={comp.id}>
                        {comp.name}
                      </option>
                    ))}
                  </select>
                </label>
                {node.componentId &&
                  (doc.components[node.componentId]?.props ?? []).map((cp) => {
                    const val =
                      node.componentPropValues?.[cp.id] !== undefined
                        ? node.componentPropValues[cp.id]
                        : cp.defaultValue;
                    return cp.type === 'boolean' ? (
                      <label
                        key={cp.id}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, marginTop: 6 }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => props.onSetInstanceProp?.(node.id, cp.id, e.target.checked)}
                        />
                        {cp.name}
                      </label>
                    ) : (
                      <label key={cp.id} className="field-label" style={{ marginTop: 6 }}>
                        {cp.name}
                        <input
                          className="field-input"
                          value={String(val)}
                          onChange={(e) => props.onSetInstanceProp?.(node.id, cp.id, e.target.value)}
                        />
                      </label>
                    );
                  })}
              </div>
            )}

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
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <label className="field-label" style={{ flex: 1 }}>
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
              <button
                type="button"
                className="icon-btn"
                aria-label="Flip Horizontal"
                aria-pressed={Boolean(node.flipX)}
                onClick={() => onUpdateNode(node.id, { flipX: !node.flipX })}
              >
                <FlipHorizontal size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Flip Vertical"
                aria-pressed={Boolean(node.flipY)}
                onClick={() => onUpdateNode(node.id, { flipY: !node.flipY })}
              >
                <FlipVertical size={14} aria-hidden="true" />
              </button>
            </div>
            {(node.type === 'polygon' || node.type === 'star') && (
              <div className="field-grid">
                <label className="field-label">
                  Sides
                  <input
                    type="number"
                    min={3}
                    max={12}
                    className="field-input"
                    value={node.sides ?? (node.type === 'star' ? 5 : 3)}
                    onChange={(e) =>
                      onUpdateNode(node.id, { sides: Math.max(3, Math.min(12, Number(e.target.value))) })
                    }
                  />
                </label>
                {node.type === 'star' && (
                  <label className="field-label">
                    Inner Ratio
                    <input
                      type="number"
                      min={0.2}
                      max={0.8}
                      step={0.05}
                      className="field-input"
                      value={node.innerRadiusRatio ?? 0.45}
                      onChange={(e) =>
                        onUpdateNode(node.id, {
                          innerRadiusRatio: Math.max(0.2, Math.min(0.8, Number(e.target.value))),
                        })
                      }
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          {node.type === 'image' && (
            <div className="panel-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="panel-title">Image Crop</h3>
                {node.crop && (
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ fontSize: 10, padding: '2px 6px' }}
                    onClick={() => onUpdateNode(node.id, { crop: undefined })}
                  >
                    Reset Crop
                  </button>
                )}
              </div>
              <div className="field-grid">
                <label className="field-label">
                  Crop X (%)
                  <input
                    type="number"
                    min={0}
                    max={90}
                    className="field-input"
                    value={Math.round((node.crop?.x ?? 0) * 100)}
                    onChange={(e) => {
                      const nx = Math.max(0, Math.min(0.9, Number(e.target.value) / 100));
                      onUpdateNode(node.id, {
                        crop: {
                          x: nx,
                          y: node.crop?.y ?? 0,
                          width: Math.min(1 - nx, node.crop?.width ?? 1),
                          height: node.crop?.height ?? 1,
                        },
                      });
                    }}
                  />
                </label>
                <label className="field-label">
                  Crop Y (%)
                  <input
                    type="number"
                    min={0}
                    max={90}
                    className="field-input"
                    value={Math.round((node.crop?.y ?? 0) * 100)}
                    onChange={(e) => {
                      const ny = Math.max(0, Math.min(0.9, Number(e.target.value) / 100));
                      onUpdateNode(node.id, {
                        crop: {
                          x: node.crop?.x ?? 0,
                          y: ny,
                          width: node.crop?.width ?? 1,
                          height: Math.min(1 - ny, node.crop?.height ?? 1),
                        },
                      });
                    }}
                  />
                </label>
                <label className="field-label">
                  Crop W (%)
                  <input
                    type="number"
                    min={10}
                    max={100}
                    className="field-input"
                    value={Math.round((node.crop?.width ?? 1) * 100)}
                    onChange={(e) => {
                      const curX = node.crop?.x ?? 0;
                      const nw = Math.max(0.1, Math.min(1 - curX, Number(e.target.value) / 100));
                      onUpdateNode(node.id, {
                        crop: { x: curX, y: node.crop?.y ?? 0, width: nw, height: node.crop?.height ?? 1 },
                      });
                    }}
                  />
                </label>
                <label className="field-label">
                  Crop H (%)
                  <input
                    type="number"
                    min={10}
                    max={100}
                    className="field-input"
                    value={Math.round((node.crop?.height ?? 1) * 100)}
                    onChange={(e) => {
                      const curY = node.crop?.y ?? 0;
                      const nh = Math.max(0.1, Math.min(1 - curY, Number(e.target.value) / 100));
                      onUpdateNode(node.id, {
                        crop: { x: node.crop?.x ?? 0, y: curY, width: node.crop?.width ?? 1, height: nh },
                      });
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {node.type === 'path' && node.points && node.points.length >= 2 && (
            <div className="panel-section">
              <h3 className="panel-title">Vector Path & Bézier Nodes</h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={props.editingPathNodeId === node.id ? 'primary-btn' : 'secondary-btn'}
                  onClick={() =>
                    props.setEditingPathNodeId?.(
                      props.editingPathNodeId === node.id ? null : node.id,
                    )
                  }
                >
                  {props.editingPathNodeId === node.id ? 'Done Editing Nodes' : 'Edit Vector Nodes'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => onUpdateNode(node.id, { closed: !node.closed })}
                >
                  {node.closed ? 'Open Path' : 'Close Path'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    const pts = node.points ?? [];
                    const smoothed = pts.map((pt, i) => {
                      const prev = pts[(i - 1 + pts.length) % pts.length];
                      const next = pts[(i + 1) % pts.length];
                      const dx = (next.x - prev.x) * 0.18;
                      const dy = (next.y - prev.y) * 0.18;
                      return {
                        ...pt,
                        cp1x: Math.round(pt.x - dx),
                        cp1y: Math.round(pt.y - dy),
                        cp2x: Math.round(pt.x + dx),
                        cp2y: Math.round(pt.y + dy),
                      };
                    });
                    onUpdateNode(node.id, { points: smoothed });
                  }}
                >
                  Smooth Curve
                </button>
              </div>
            </div>
          )}

          {node.parentId &&
            doc.nodes[node.parentId]?.layoutMode &&
            doc.nodes[node.parentId]?.layoutMode !== 'none' && (
              <div className="panel-section">
                <h3 className="panel-title">Auto Layout Child Sizing</h3>
                <div className="field-grid">
                  <label className="field-label">
                    Width Mode
                    <select
                      className="field-input"
                      value={node.sizingHorizontal ?? 'fixed'}
                      onChange={(e) =>
                        onUpdateNode(node.id, { sizingHorizontal: e.target.value as SizingMode })
                      }
                    >
                      <option value="fixed">Fixed</option>
                      <option value="fill">Fill Container</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Height Mode
                    <select
                      className="field-input"
                      value={node.sizingVertical ?? 'fixed'}
                      onChange={(e) =>
                        onUpdateNode(node.id, { sizingVertical: e.target.value as SizingMode })
                      }
                    >
                      <option value="fixed">Fixed</option>
                      <option value="fill">Fill Container</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Positioning
                    <select
                      aria-label="Layout Positioning"
                      className="field-input"
                      value={node.layoutPositioning ?? 'auto'}
                      onChange={(e) =>
                        onUpdateNode(node.id, {
                          layoutPositioning: e.target.value as 'auto' | 'absolute',
                        })
                      }
                    >
                      <option value="auto">Auto Flow</option>
                      <option value="absolute">Absolute (Pinned)</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

          {node.parentId &&
            (!doc.nodes[node.parentId]?.layoutMode ||
              doc.nodes[node.parentId]?.layoutMode === 'none') && (
              <div className="panel-section">
                <h3 className="panel-title">Responsive Constraints</h3>
                <div className="field-grid">
                  <label className="field-label">
                    Horiz Constraint
                    <select
                      aria-label="Horizontal Constraint"
                      className="field-input"
                      value={node.constraints?.horizontal ?? 'min'}
                      onChange={(e) =>
                        onUpdateNode(node.id, {
                          constraints: {
                            horizontal: e.target.value as ConstraintAxis,
                            vertical: node.constraints?.vertical ?? 'min',
                          },
                        })
                      }
                    >
                      <option value="min">Left</option>
                      <option value="max">Right</option>
                      <option value="center">Center</option>
                      <option value="stretch">Left & Right (Stretch)</option>
                      <option value="scale">Scale</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Vert Constraint
                    <select
                      aria-label="Vertical Constraint"
                      className="field-input"
                      value={node.constraints?.vertical ?? 'min'}
                      onChange={(e) =>
                        onUpdateNode(node.id, {
                          constraints: {
                            horizontal: node.constraints?.horizontal ?? 'min',
                            vertical: e.target.value as ConstraintAxis,
                          },
                        })
                      }
                    >
                      <option value="min">Top</option>
                      <option value="max">Bottom</option>
                      <option value="center">Center</option>
                      <option value="stretch">Top & Bottom (Stretch)</option>
                      <option value="scale">Scale</option>
                    </select>
                  </label>
                </div>
              </div>
            )}

          {(node.type === 'frame' || node.type === 'component') && (
            <div className="panel-section">
              <h3 className="panel-title">Auto Layout</h3>
              <div className="field-grid">
                <label className="field-label">
                  Direction
                  <select
                    className="field-input"
                    value={node.layoutMode ?? 'none'}
                    onChange={(e) => {
                      const nextMode = e.target.value as LayoutMode;
                      onUpdateNode(node.id, {
                        layoutMode: nextMode,
                        ...(nextMode === 'grid' ? { gridColumns: node.gridColumns ?? 2 } : {}),
                      });
                    }}
                  >
                    <option value="none">Freeform</option>
                    <option value="horizontal">Horizontal (Row)</option>
                    <option value="vertical">Vertical (Column)</option>
                    <option value="grid">Grid</option>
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
                {(node.layoutMode === 'horizontal' || node.layoutMode === 'vertical') && (
                  <label className="field-label">
                    Wrap
                    <select
                      aria-label="Auto Layout Wrap"
                      className="field-input"
                      value={node.layoutWrap ?? 'nowrap'}
                      onChange={(e) =>
                        onUpdateNode(node.id, { layoutWrap: e.target.value as 'nowrap' | 'wrap' })
                      }
                    >
                      <option value="nowrap">No Wrap</option>
                      <option value="wrap">Wrap</option>
                    </select>
                  </label>
                )}
                {node.layoutMode === 'grid' && (
                  <>
                    <label className="field-label">
                      Columns
                      <input
                        type="number"
                        min={1}
                        max={12}
                        aria-label="Grid Columns"
                        className="field-input"
                        value={node.gridColumns ?? 2}
                        onChange={(e) =>
                          onUpdateNode(node.id, {
                            gridColumns: Math.max(1, Math.min(12, Number(e.target.value))),
                          })
                        }
                      />
                    </label>
                    <label className="field-label">
                      Col Gap
                      <input
                        type="number"
                        min={0}
                        aria-label="Grid Column Gap"
                        className="field-input"
                        value={node.gridColumnGap ?? node.itemSpacing ?? 12}
                        onChange={(e) =>
                          onUpdateNode(node.id, { gridColumnGap: Math.max(0, Number(e.target.value)) })
                        }
                      />
                    </label>
                  </>
                )}
                <label className="field-label">
                  Pad X
                  <input
                    type="number"
                    min={0}
                    className="field-input"
                    value={node.paddingLeft ?? 16}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value));
                      onUpdateNode(node.id, { paddingLeft: v, paddingRight: v });
                    }}
                  />
                </label>
                <label className="field-label">
                  Pad Y
                  <input
                    type="number"
                    min={0}
                    className="field-input"
                    value={node.paddingTop ?? 16}
                    onChange={(e) => {
                      const v = Math.max(0, Number(e.target.value));
                      onUpdateNode(node.id, { paddingTop: v, paddingBottom: v });
                    }}
                  />
                </label>
                <label className="field-label">
                  Pad Top
                  <input
                    type="number"
                    min={0}
                    aria-label="Pad Top"
                    className="field-input"
                    value={node.paddingTop ?? 16}
                    onChange={(e) =>
                      onUpdateNode(node.id, { paddingTop: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </label>
                <label className="field-label">
                  Pad Bottom
                  <input
                    type="number"
                    min={0}
                    aria-label="Pad Bottom"
                    className="field-input"
                    value={node.paddingBottom ?? 16}
                    onChange={(e) =>
                      onUpdateNode(node.id, { paddingBottom: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </label>
                <label className="field-label">
                  Main Align
                  <select
                    className="field-input"
                    value={node.primaryAxisAlign ?? 'start'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { primaryAxisAlign: e.target.value as AxisAlign })
                    }
                  >
                    <option value="start">Start</option>
                    <option value="center">Center</option>
                    <option value="end">End</option>
                    <option value="space-between">Space Between</option>
                  </select>
                </label>
                <label className="field-label">
                  Cross Align
                  <select
                    className="field-input"
                    value={node.counterAxisAlign ?? 'start'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { counterAxisAlign: e.target.value as AxisAlign })
                    }
                  >
                    <option value="start">Start</option>
                    <option value="center">Center</option>
                    <option value="end">End</option>
                  </select>
                </label>
                <label className="field-label">
                  Width Sizing
                  <select
                    className="field-input"
                    value={node.sizingHorizontal ?? 'fixed'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { sizingHorizontal: e.target.value as SizingMode })
                    }
                  >
                    <option value="fixed">Fixed</option>
                    <option value="hug">Hug Contents</option>
                  </select>
                </label>
                <label className="field-label">
                  Height Sizing
                  <select
                    className="field-input"
                    value={node.sizingVertical ?? 'fixed'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { sizingVertical: e.target.value as SizingMode })
                    }
                  >
                    <option value="fixed">Fixed</option>
                    <option value="hug">Hug Contents</option>
                  </select>
                </label>
                <label className="field-label">
                  Min Width
                  <input
                    type="number"
                    min={1}
                    aria-label="Min Width"
                    className="field-input"
                    value={node.minWidth ?? ''}
                    placeholder="Auto"
                    onChange={(e) =>
                      onUpdateNode(node.id, {
                        minWidth: e.target.value ? Math.max(1, Number(e.target.value)) : undefined,
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  Max Width
                  <input
                    type="number"
                    min={1}
                    aria-label="Max Width"
                    className="field-input"
                    value={node.maxWidth ?? ''}
                    placeholder="None"
                    onChange={(e) =>
                      onUpdateNode(node.id, {
                        maxWidth: e.target.value ? Math.max(1, Number(e.target.value)) : undefined,
                      })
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="panel-title">Typography</h3>
                {props.onCreateStyle && (
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ fontSize: 10, padding: '2px 6px' }}
                    onClick={() => props.onCreateStyle?.(node.id, 'text', `${node.name} Text`)}
                  >
                    + Style
                  </button>
                )}
              </div>
              {Object.values(doc.styles ?? {}).some((s) => s.kind === 'text') && (
                <label className="field-label">
                  Text Style
                  <select
                    className="field-input"
                    value={node.textStyleId ?? ''}
                    onChange={(e) =>
                      props.onApplyStyle?.(node.id, 'text', e.target.value || null)
                    }
                  >
                    <option value="">Custom</option>
                    {Object.values(doc.styles ?? {})
                      .filter((s) => s.kind === 'text')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label className="field-label">
                Text Content
                <textarea
                  className="field-input"
                  rows={3}
                  value={node.characters ?? ''}
                  onChange={(e) => onUpdateNode(node.id, { characters: e.target.value }, true, 'chars')}
                />
              </label>
              <label className="field-label">
                Font Family
                <select
                  className="field-input"
                  value={node.fontFamily ?? 'Inter, system-ui, sans-serif'}
                  onChange={(e) => onUpdateNode(node.id, { fontFamily: e.target.value })}
                >
                  <option value="Inter, system-ui, sans-serif">Inter / System Sans</option>
                  <option value="Georgia, serif">Georgia Serif</option>
                  <option value="Menlo, Monaco, monospace">Menlo Monospace</option>
                  <option value="Arial, Helvetica, sans-serif">Arial / Helvetica</option>
                </select>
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
                <label className="field-label">
                  Line Height
                  <input
                    type="number"
                    min={0.8}
                    max={3}
                    step={0.1}
                    className="field-input"
                    value={node.lineHeight ?? 1.3}
                    onChange={(e) =>
                      onUpdateNode(node.id, { lineHeight: Math.max(0.8, Number(e.target.value)) })
                    }
                  />
                </label>
                <label className="field-label">
                  Letter Spacing
                  <input
                    type="number"
                    min={-4}
                    max={24}
                    className="field-input"
                    value={node.letterSpacing ?? 0}
                    onChange={(e) => onUpdateNode(node.id, { letterSpacing: Number(e.target.value) })}
                  />
                </label>
                <label className="field-label">
                  Align
                  <select
                    className="field-input"
                    value={node.textAlign ?? 'left'}
                    onChange={(e) =>
                      onUpdateNode(node.id, { textAlign: e.target.value as 'left' | 'center' | 'right' })
                    }
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </label>
                <label className="field-label">
                  Decoration
                  <select
                    className="field-input"
                    value={node.textDecoration ?? 'none'}
                    onChange={(e) =>
                      onUpdateNode(node.id, {
                        textDecoration: e.target.value as 'none' | 'underline' | 'line-through',
                      })
                    }
                  >
                    <option value="none">None</option>
                    <option value="underline">Underline</option>
                    <option value="line-through">Strikethrough</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="panel-section">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 className="panel-title">Fill</h3>
              <div style={{ display: 'flex', gap: 4 }}>
                {props.onCreateStyle && (
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ fontSize: 10, padding: '2px 6px' }}
                    onClick={() => props.onCreateStyle?.(node.id, 'color', `${node.name} Fill`)}
                  >
                    + Style
                  </button>
                )}
                <button type="button" className="secondary-btn" onClick={handleToggleGradient}>
                  {primaryFill?.type === 'linear-gradient' ? 'Use Solid' : 'Use Gradient'}
                </button>
              </div>
            </div>
            {(Object.values(doc.styles ?? {}).some((s) => s.kind === 'color') ||
              Object.values(doc.variables ?? {}).some((v) => v.type === 'color')) && (
              <div className="field-grid" style={{ marginBottom: 6 }}>
                <label className="field-label">
                  Fill Style
                  <select
                    aria-label="Fill Style"
                    className="field-input"
                    value={node.fillStyleId ?? ''}
                    onChange={(e) =>
                      props.onApplyStyle?.(node.id, 'color', e.target.value || null)
                    }
                  >
                    <option value="">None</option>
                    {Object.values(doc.styles ?? {})
                      .filter((s) => s.kind === 'color')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field-label">
                  Color Variable
                  <select
                    aria-label="Color Variable"
                    className="field-input"
                    value={node.variableBindings?.fillColor ?? ''}
                    onChange={(e) =>
                      props.onBindVariable?.(node.id, 'fillColor', e.target.value || null)
                    }
                  >
                    <option value="">Unbound</option>
                    {Object.values(doc.variables ?? {})
                      .filter((v) => v.type === 'color')
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            )}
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

          {(node.type === 'frame' || node.type === 'component') && (
            <div className="panel-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="panel-title">Layout Grid</h3>
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ fontSize: 11 }}
                  onClick={() =>
                    onUpdateNode(node.id, {
                      layoutGrids:
                        node.layoutGrids && node.layoutGrids.length > 0
                          ? []
                          : [
                              {
                                pattern: 'columns',
                                count: 12,
                                gutter: 16,
                                margin: 24,
                                color: 'rgba(99, 102, 241, 0.16)',
                                visible: true,
                              },
                            ],
                    })
                  }
                >
                  {node.layoutGrids && node.layoutGrids.length > 0 ? 'Remove Grid' : '+ 12-Col Grid'}
                </button>
              </div>
            </div>
          )}
        </>
      ) : mode === 'prototype' ? (
        <>
          {(node.type === 'frame' || node.type === 'component') && (
            <div className="panel-section">
              <h3 className="panel-title">Frame Flow & Scroll</h3>
              {!node.parentId && (
                <label className="field-label">
                  Flow Starting Name
                  <input
                    aria-label="Flow Starting Name"
                    className="field-input"
                    value={node.prototypeFlowName ?? ''}
                    placeholder="e.g. Onboarding Flow"
                    onChange={(e) =>
                      onUpdateNode(node.id, { prototypeFlowName: e.target.value }, true, 'flowName')
                    }
                  />
                </label>
              )}
              <label className="field-label">
                Scroll Overflow
                <select
                  aria-label="Scroll Overflow"
                  className="field-input"
                  value={node.overflowScroll ?? 'none'}
                  onChange={(e) =>
                    onUpdateNode(node.id, {
                      overflowScroll: e.target.value as 'none' | 'vertical' | 'horizontal' | 'both',
                    })
                  }
                >
                  <option value="none">No Scrolling</option>
                  <option value="vertical">Vertical Scroll</option>
                  <option value="horizontal">Horizontal Scroll</option>
                  <option value="both">Both Directions</option>
                </select>
              </label>
            </div>
          )}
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
                    Trigger
                    <select
                      className="field-input"
                      value={inter.trigger}
                      onChange={(e) => {
                        const next = [...(node.interactions ?? [])];
                        next[idx] = {
                          ...inter,
                          trigger: e.target.value as PrototypeInteraction['trigger'],
                        };
                        onUpdateNode(node.id, { interactions: next });
                      }}
                    >
                      <option value="on-click">On Click</option>
                      <option value="on-hover">On Hover</option>
                      <option value="on-drag">On Drag</option>
                      <option value="on-key">Key Press</option>
                    </select>
                  </label>
                  {inter.trigger === 'on-key' && (
                    <label className="field-label">
                      Key Name
                      <input
                        aria-label="Trigger Key Name"
                        className="field-input"
                        value={inter.keyTrigger ?? 'Enter'}
                        placeholder="e.g. Enter, ArrowRight, Space"
                        onChange={(e) => {
                          const next = [...(node.interactions ?? [])];
                          next[idx] = { ...inter, keyTrigger: e.target.value };
                          onUpdateNode(node.id, { interactions: next });
                        }}
                      />
                    </label>
                  )}
                  <label className="field-label">
                    Action
                    <select
                      className="field-input"
                      value={inter.action}
                      onChange={(e) => {
                        const next = [...(node.interactions ?? [])];
                        next[idx] = {
                          ...inter,
                          action: e.target.value as PrototypeInteraction['action'],
                        };
                        onUpdateNode(node.id, { interactions: next });
                      }}
                    >
                      <option value="navigate">Navigate to Frame</option>
                      <option value="overlay">Open Frame as Overlay</option>
                      <option value="back">Navigate Back</option>
                      <option value="set-variable">Set Variable</option>
                    </select>
                  </label>
                  {(inter.action === 'navigate' || inter.action === 'overlay') && (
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
                  {inter.action === 'set-variable' && (
                    <div className="field-grid">
                      <label className="field-label">
                        Variable
                        <select
                          aria-label="Set Variable Target"
                          className="field-input"
                          value={inter.variableId ?? ''}
                          onChange={(e) => {
                            const next = [...(node.interactions ?? [])];
                            next[idx] = { ...inter, variableId: e.target.value || undefined };
                            onUpdateNode(node.id, { interactions: next });
                          }}
                        >
                          <option value="">Select variable…</option>
                          {Object.values(doc.variables ?? {}).map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field-label">
                        New Value
                        <input
                          aria-label="New Variable Value"
                          className="field-input"
                          value={inter.variableValue !== undefined ? String(inter.variableValue) : ''}
                          onChange={(e) => {
                            const next = [...(node.interactions ?? [])];
                            const raw = e.target.value;
                            const parsed =
                              raw === 'true' ? true : raw === 'false' ? false : raw;
                            next[idx] = { ...inter, variableValue: parsed };
                            onUpdateNode(node.id, { interactions: next });
                          }}
                        />
                      </label>
                    </div>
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
                          transition: e.target.value as PrototypeInteraction['transition'],
                        };
                        onUpdateNode(node.id, { interactions: next });
                      }}
                    >
                      <option value="instant">Instant</option>
                      <option value="dissolve">Dissolve</option>
                      <option value="slide-left">Slide Left</option>
                      <option value="smart-animate">Smart Animate</option>
                    </select>
                  </label>
                  {inter.transition !== 'instant' && (
                    <div className="field-grid">
                      <label className="field-label">
                        Duration (ms)
                        <input
                          type="number"
                          min={0}
                          max={3000}
                          aria-label="Transition Duration"
                          className="field-input"
                          value={inter.durationMs ?? 280}
                          onChange={(e) => {
                            const next = [...(node.interactions ?? [])];
                            next[idx] = {
                              ...inter,
                              durationMs: Math.max(0, Math.min(3000, Number(e.target.value))),
                            };
                            onUpdateNode(node.id, { interactions: next });
                          }}
                        />
                      </label>
                      <label className="field-label">
                        Easing
                        <select
                          aria-label="Transition Easing"
                          className="field-input"
                          value={inter.easing ?? 'ease-out'}
                          onChange={(e) => {
                            const next = [...(node.interactions ?? [])];
                            next[idx] = {
                              ...inter,
                              easing: e.target.value as NonNullable<PrototypeInteraction['easing']>,
                            };
                            onUpdateNode(node.id, { interactions: next });
                          }}
                        >
                          <option value="ease-out">Ease Out</option>
                          <option value="ease-in-out">Ease In/Out</option>
                          <option value="linear">Linear</option>
                          <option value="spring">Spring</option>
                        </select>
                      </label>
                    </div>
                  )}
                  {Object.keys(doc.variables ?? {}).length > 0 && (
                    <div className="field-grid">
                      <label className="field-label">
                        If Variable
                        <select
                          aria-label="Condition Variable"
                          className="field-input"
                          value={inter.conditionVarId ?? ''}
                          onChange={(e) => {
                            const next = [...(node.interactions ?? [])];
                            next[idx] = { ...inter, conditionVarId: e.target.value || undefined };
                            onUpdateNode(node.id, { interactions: next });
                          }}
                        >
                          <option value="">Always run</option>
                          {Object.values(doc.variables ?? {}).map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {inter.conditionVarId && (
                        <label className="field-label">
                          Equals
                          <input
                            aria-label="Condition Equals Value"
                            className="field-input"
                            value={
                              inter.conditionValue !== undefined ? String(inter.conditionValue) : ''
                            }
                            onChange={(e) => {
                              const next = [...(node.interactions ?? [])];
                              next[idx] = { ...inter, conditionValue: e.target.value };
                              onUpdateNode(node.id, { interactions: next });
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}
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
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="panel-section">
            <h3 className="panel-title">Developer Status & Annotation</h3>
            <label className="field-label">
              Handoff Status
              <select
                aria-label="Developer Status"
                className="field-input"
                value={node.devStatus ?? 'none'}
                onChange={(e) =>
                  onUpdateNode(node.id, {
                    devStatus: e.target.value as DesignNode['devStatus'],
                  })
                }
              >
                <option value="none">Not Marked</option>
                <option value="ready">Ready for Dev</option>
                <option value="in-progress">In Progress</option>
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
                onChange={(e) => onUpdateNode(node.id, { devNote: e.target.value }, true, 'devNote')}
              />
            </label>
          </div>

          <div className="panel-section">
            <h3 className="panel-title">Layout & Spacing Spec</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
              <div style={{ padding: 6, borderRadius: 6, background: 'var(--bg-elevated)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Size: </span>
                <strong>
                  {Math.round(node.width)} × {Math.round(node.height)} px
                </strong>
              </div>
              <div style={{ padding: 6, borderRadius: 6, background: 'var(--bg-elevated)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Pos: </span>
                <strong>
                  {Math.round(node.x)}, {Math.round(node.y)} px
                </strong>
              </div>
              {node.parentId && doc.nodes[node.parentId] && (
                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: 6,
                    borderRadius: 6,
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>Parent Offsets (T/R/B/L): </span>
                  <strong>
                    {Math.round(node.y)} /{' '}
                    {Math.round(doc.nodes[node.parentId].width - (node.x + node.width))} /{' '}
                    {Math.round(doc.nodes[node.parentId].height - (node.y + node.height))} /{' '}
                    {Math.round(node.x)} px
                  </strong>
                </div>
              )}
              {(node.layoutMode && node.layoutMode !== 'none') && (
                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: 6,
                    borderRadius: 6,
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>Padding / Gap: </span>
                  <strong>
                    {node.paddingTop ?? 16}/{node.paddingRight ?? 16}/{node.paddingBottom ?? 16}/
                    {node.paddingLeft ?? 16} · gap {node.itemSpacing ?? 12}px
                  </strong>
                </div>
              )}
            </div>
          </div>

          {(node.componentId || node.fillStyleId || node.textStyleId || node.variableBindings) && (
            <div className="panel-section">
              <h3 className="panel-title">Component & Tokens</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
                {node.componentId && doc.components[node.componentId] && (
                  <div>
                    Component: <strong>{doc.components[node.componentId].name}</strong>
                    {doc.components[node.componentId].variantProperties?.Variant
                      ? ` (${doc.components[node.componentId].variantProperties?.Variant})`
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
              </div>
            </div>
          )}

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
            </div>
          )}

          <div className="panel-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="panel-title">CSS Properties</h3>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => navigator.clipboard?.writeText(exportNodeToCss(node, doc))}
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
              <code>{exportNodeToCss(node, doc)}</code>
            </pre>
          </div>

          <div className="panel-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="panel-title">SVG Markup</h3>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => navigator.clipboard?.writeText(exportNodeToSvg(doc, node.id))}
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
      )}
    </aside>
  );
}
