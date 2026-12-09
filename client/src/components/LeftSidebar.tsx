import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Circle,
  Component,
  CopyPlus,
  Eye,
  EyeOff,
  FolderKanban,
  Frame,
  Layers,
  LayoutPanelTop,
  Lock,
  Palette,
  Plus,
  Search,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Unlock,
} from 'lucide-react';
import {
  createId,
  resolveVariableValue,
  type ComponentDef,
  type DesignDocument,
  type DesignNode,
  type DesignStyle,
  type DesignVariable,
  type StyleKind,
  type VariableType,
} from '@craftpad/shared';

interface LeftSidebarProps {
  doc: DesignDocument;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onSelectPage: (pageId: string) => void;
  onAddPage: (name: string) => void;
  onRenamePage?: (pageId: string, name: string) => void;
  onDeletePage?: (pageId: string) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>) => void;
  onInstantiateComponent: (componentId: string) => void;
  onCreateComponent: () => void;
  onCreateVariant?: (componentId: string, variantName: string) => void;
  onUpdateComponentDef?: (
    componentId: string,
    patch: Partial<Pick<ComponentDef, 'name' | 'description' | 'publishedToLibrary'>>,
  ) => void;
  onReorderLayer?: (nodeId: string, dir: 'up' | 'down') => void;
  onReparentLayer?: (nodeId: string, newParentId: string | null, index?: number) => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onDuplicateSelected?: () => void;
  onDeleteSelected?: () => void;
  onUpsertStyle?: (style: DesignStyle) => void;
  onDeleteStyle?: (styleId: string) => void;
  onApplyStyle?: (nodeId: string, kind: StyleKind, styleId: string | null) => void;
  onEnsureThemeCollection?: () => string;
  onSetCollectionMode?: (collectionId: string, modeId: string) => void;
  onUpsertVariable?: (variable: DesignVariable) => void;
  onDeleteVariable?: (variableId: string) => void;
}

function NodeIcon({ type }: { type: DesignNode['type'] }) {
  if (type === 'frame') return <Frame size={13} aria-hidden="true" />;
  if (type === 'section') return <LayoutPanelTop size={13} color="#38bdf8" aria-hidden="true" />;
  if (type === 'ellipse') return <Circle size={13} aria-hidden="true" />;
  if (type === 'polygon') return <Triangle size={13} aria-hidden="true" />;
  if (type === 'star') return <Star size={13} aria-hidden="true" />;
  if (type === 'group') return <FolderKanban size={13} aria-hidden="true" />;
  if (type === 'text') return <Type size={13} aria-hidden="true" />;
  if (type === 'component' || type === 'instance') {
    return <Component size={13} color="#a855f7" aria-hidden="true" />;
  }
  return <Square size={13} aria-hidden="true" />;
}

export function LeftSidebar(props: LeftSidebarProps) {
  const { doc, selectedIds } = props;
  const [tab, setTab] = useState<'layers' | 'assets' | 'tokens'>('layers');
  const [layerQuery, setLayerQuery] = useState('');
  const [newVarName, setNewVarName] = useState('primary');
  const [newVarType, setNewVarType] = useState<VariableType>('color');
  const [newVarAliasId, setNewVarAliasId] = useState('');
  const [newStyleName, setNewStyleName] = useState('Brand Primary');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [layerMenu, setLayerMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [pageDraft, setPageDraft] = useState('');
  const activePage = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
  const components = Object.values(doc.components);
  const styles = Object.values(doc.styles ?? {});
  const collections = Object.values(doc.variableCollections ?? {});
  const variables = Object.values(doc.variables ?? {});
  const normalizedQuery = layerQuery.trim().toLowerCase();

  const matchesQuery = (nodeId: string): boolean => {
    if (!normalizedQuery) return true;
    const node = doc.nodes[nodeId];
    if (!node) return false;
    if (node.name.toLowerCase().includes(normalizedQuery)) return true;
    return Boolean(node.children?.some((cid) => matchesQuery(cid)));
  };

  const renderLayerTree = (nodeId: string, depth: number) => {
    const node = doc.nodes[nodeId];
    if (!node || !matchesQuery(nodeId)) return null;
    const isSelected = selectedIds.includes(node.id);
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isCollapsed = collapsedIds.has(node.id) && !normalizedQuery;
    const isContainer =
      node.type === 'frame' ||
      node.type === 'section' ||
      node.type === 'group' ||
      node.type === 'component';

    return (
      <div key={node.id}>
        <div
          className={`layer-row ${isSelected ? 'selected' : ''}`}
          draggable={renamingId !== node.id}
          onDragStart={(e) => {
            setDragLayerId(node.id);
            e.dataTransfer.setData('text/plain', node.id);
          }}
          onDragOver={(e) => {
            if (dragLayerId && dragLayerId !== node.id) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            const sourceId = dragLayerId || e.dataTransfer.getData('text/plain');
            setDragLayerId(null);
            if (!sourceId || sourceId === node.id || !props.onReparentLayer) return;
            if (isContainer) {
              props.onReparentLayer(sourceId, node.id);
            } else {
              const targetParent = node.parentId;
              const siblingList = targetParent
                ? doc.nodes[targetParent]?.children ?? []
                : activePage.rootIds;
              const idx = siblingList.indexOf(node.id);
              props.onReparentLayer(sourceId, targetParent, idx >= 0 ? idx : undefined);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            props.onSelect([node.id]);
            setLayerMenu({ nodeId: node.id, x: e.clientX, y: e.clientY });
          }}
          style={{ paddingInlineStart: 6 + depth * 14 }}
          onClick={(e) => {
            setLayerMenu(null);
            if (e.shiftKey) {
              const next = isSelected
                ? selectedIds.filter((id) => id !== node.id)
                : [...selectedIds, node.id];
              props.onSelect(next);
            } else {
              props.onSelect([node.id]);
            }
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="icon-btn"
              style={{ minInlineSize: 16, minBlockSize: 16, paddingInline: 0 }}
              aria-label={isCollapsed ? `Expand ${node.name}` : `Collapse ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setCollapsedIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(node.id)) next.delete(node.id);
                  else next.add(node.id);
                  return next;
                });
              }}
            >
              {isCollapsed ? (
                <ChevronRight size={11} aria-hidden="true" />
              ) : (
                <ChevronDown size={11} aria-hidden="true" />
              )}
            </button>
          ) : (
            <span style={{ display: 'inline-block', inlineSize: 16, flexShrink: 0 }} />
          )}
          <NodeIcon type={node.type} />
          {renamingId === node.id ? (
            <input
              autoFocus
              aria-label={`Rename ${node.name}`}
              className="field-input"
              style={{ flex: 1, padding: '2px 4px', fontSize: 12 }}
              value={renameDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => {
                if (renameDraft.trim()) {
                  props.onUpdateNode(node.id, { name: renameDraft.trim() });
                }
                setRenamingId(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (renameDraft.trim()) {
                    props.onUpdateNode(node.id, { name: renameDraft.trim() });
                  }
                  setRenamingId(null);
                } else if (e.key === 'Escape') {
                  setRenamingId(null);
                }
              }}
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setRenamingId(node.id);
                setRenameDraft(node.name);
              }}
              style={{
                flex: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color:
                  node.type === 'component' || node.type === 'instance'
                    ? '#c084fc'
                    : undefined,
              }}
            >
              {node.name}
            </span>
          )}
          {isSelected && props.onReorderLayer && (
            <>
              <button
                type="button"
                className="icon-btn"
                style={{ minInlineSize: 20, minBlockSize: 20, paddingInline: 2 }}
                aria-label={`Move ${node.name} forward`}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onReorderLayer?.(node.id, 'up');
                }}
              >
                <ArrowUp size={11} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ minInlineSize: 20, minBlockSize: 20, paddingInline: 2 }}
                aria-label={`Move ${node.name} backward`}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onReorderLayer?.(node.id, 'down');
                }}
              >
                <ArrowDown size={11} aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-btn"
            style={{ minInlineSize: 22, minBlockSize: 22, paddingInline: 2 }}
            aria-label={node.locked ? `Unlock ${node.name}` : `Lock ${node.name}`}
            onClick={(e) => {
              e.stopPropagation();
              props.onUpdateNode(node.id, { locked: !node.locked });
            }}
          >
            {node.locked ? <Lock size={12} aria-hidden="true" /> : <Unlock size={12} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ minInlineSize: 22, minBlockSize: 22, paddingInline: 2 }}
            aria-label={node.visible ? `Hide ${node.name}` : `Show ${node.name}`}
            onClick={(e) => {
              e.stopPropagation();
              props.onUpdateNode(node.id, { visible: !node.visible });
            }}
          >
            {node.visible ? <Eye size={12} aria-hidden="true" /> : <EyeOff size={12} aria-hidden="true" />}
          </button>
        </div>
        {!isCollapsed && node.children?.map((cid) => renderLayerTree(cid, depth + 1))}
      </div>
    );
  };

  return (
    <aside className="sidebar" aria-label="Layers and Assets" onClick={() => setLayerMenu(null)}>
      {layerMenu && doc.nodes[layerMenu.nodeId] && (
        <div
          role="menu"
          aria-label="Layer Context Menu"
          style={{
            position: 'fixed',
            left: layerMenu.x,
            top: layerMenu.y,
            zIndex: 50,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 8,
            padding: 4,
            minWidth: 160,
            boxShadow: '0 12px 28px rgba(0,0,0,0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              const n = doc.nodes[layerMenu.nodeId];
              setRenamingId(n.id);
              setRenameDraft(n.name);
              setLayerMenu(null);
            }}
          >
            Rename Layer
          </button>
          {props.onDuplicateSelected && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                props.onSelect([layerMenu.nodeId]);
                props.onDuplicateSelected?.();
                setLayerMenu(null);
              }}
            >
              Duplicate
            </button>
          )}
          {props.onReorderLayer && (
            <>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onReorderLayer?.(layerMenu.nodeId, 'up');
                  setLayerMenu(null);
                }}
              >
                Bring Forward
              </button>
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  props.onReorderLayer?.(layerMenu.nodeId, 'down');
                  setLayerMenu(null);
                }}
              >
                Send Backward
              </button>
            </>
          )}
          {props.onDeleteSelected && (
            <button
              type="button"
              className="menu-item"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                props.onSelect([layerMenu.nodeId]);
                props.onDeleteSelected?.();
                setLayerMenu(null);
              }}
            >
              Delete Layer
            </button>
          )}
        </div>
      )}
      <div className="panel-section">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 className="panel-title">Pages</h2>
          <button
            type="button"
            className="icon-btn"
            style={{ minInlineSize: 24, minBlockSize: 24, paddingInline: 4 }}
            aria-label="Add Page"
            onClick={() => props.onAddPage(`Page ${doc.pages.length + 1}`)}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {doc.pages.map((page) => (
            <div
              key={page.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                background: page.id === doc.activePageId ? 'var(--bg-active)' : undefined,
                borderRadius: 6,
                paddingInlineEnd: 4,
              }}
            >
              {renamingPageId === page.id ? (
                <input
                  autoFocus
                  aria-label={`Rename page ${page.name}`}
                  className="field-input"
                  style={{ flex: 1, fontSize: 12, padding: '4px 6px' }}
                  value={pageDraft}
                  onChange={(e) => setPageDraft(e.target.value)}
                  onBlur={() => {
                    if (pageDraft.trim()) props.onRenamePage?.(page.id, pageDraft.trim());
                    setRenamingPageId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (pageDraft.trim()) props.onRenamePage?.(page.id, pageDraft.trim());
                      setRenamingPageId(null);
                    } else if (e.key === 'Escape') {
                      setRenamingPageId(null);
                    }
                  }}
                />
              ) : (
                <button
                  type="button"
                  className={`menu-item ${page.id === doc.activePageId ? 'selected' : ''}`}
                  style={{
                    flex: 1,
                    background: 'transparent',
                    fontWeight: page.id === doc.activePageId ? 600 : 400,
                  }}
                  onClick={() => props.onSelectPage(page.id)}
                  onDoubleClick={() => {
                    if (props.onRenamePage) {
                      setRenamingPageId(page.id);
                      setPageDraft(page.name);
                    }
                  }}
                >
                  <span>{page.name}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{page.rootIds.length}</span>
                </button>
              )}
              {doc.pages.length > 1 && props.onDeletePage && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ minInlineSize: 22, minBlockSize: 22, paddingInline: 2 }}
                  aria-label={`Delete ${page.name}`}
                  onClick={() => props.onDeletePage?.(page.id)}
                >
                  <Trash2 size={11} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="tab-bar" role="tablist" aria-label="Left Panel Mode">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'layers'}
          className="tab-btn"
          onClick={() => setTab('layers')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Layers size={13} aria-hidden="true" /> Layers
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'assets'}
          className="tab-btn"
          onClick={() => setTab('assets')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Component size={13} aria-hidden="true" /> Assets ({components.length})
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'tokens'}
          className="tab-btn"
          onClick={() => setTab('tokens')}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Palette size={13} aria-hidden="true" /> Tokens
          </span>
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
        {tab === 'layers' ? (
          <>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={12}
                  aria-hidden="true"
                  style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)' }}
                />
                <input
                  aria-label="Search layers"
                  className="field-input"
                  style={{ paddingInlineStart: 26, fontSize: 11 }}
                  placeholder="Search layers…"
                  value={layerQuery}
                  onChange={(e) => setLayerQuery(e.target.value)}
                />
              </div>
              {selectedIds.length >= 2 && props.onGroup && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Group Selected"
                  title="Group Selection (⌘G)"
                  onClick={props.onGroup}
                >
                  <FolderKanban size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            {activePage && activePage.rootIds.length > 0 ? (
              [...activePage.rootIds].reverse().map((rid) => renderLayerTree(rid, 0))
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: 12, padding: 8 }}>
                Draw a frame or shape to add layers.
              </p>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="secondary-btn"
              disabled={selectedIds.length !== 1}
              onClick={props.onCreateComponent}
            >
              <Component size={14} aria-hidden="true" />
              <span>Create Component from Selection</span>
            </button>
            {tab === 'assets' ? (
              components.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: 12, padding: 6 }}>
                  Select any frame or shape and click "Create Component" to build reusable UI assets.
                </p>
              ) : (
                components.map((comp: ComponentDef) => (
                  <div
                    key={comp.id}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 8,
                      padding: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      background: 'var(--bg-elevated)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#c084fc' }}>
                        ❖ {comp.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {comp.variantGroup
                          ? `Group: ${comp.variantGroup}${comp.variantProperties ? ` (${Object.values(comp.variantProperties).join(', ')})` : ''}`
                          : comp.description ?? 'Reusable Component'}
                        {' · '}
                        {Object.values(doc.nodes).filter((n) => n.type === 'instance' && n.componentId === comp.id).length}{' '}
                        uses
                        {comp.publishedToLibrary ? ' · Published' : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {props.onUpdateComponentDef && (
                        <button
                          type="button"
                          className={comp.publishedToLibrary ? 'primary-btn' : 'icon-btn'}
                          style={{ paddingInline: 6, fontSize: 10, minBlockSize: 22 }}
                          title="Publish component to shared library"
                          aria-label={`Publish ${comp.name}`}
                          onClick={() =>
                            props.onUpdateComponentDef?.(comp.id, {
                              publishedToLibrary: !comp.publishedToLibrary,
                            })
                          }
                        >
                          {comp.publishedToLibrary ? 'Lib' : 'Pub'}
                        </button>
                      )}
                      {props.onCreateVariant && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Add Variant"
                          aria-label={`Add variant to ${comp.name}`}
                          onClick={() => props.onCreateVariant?.(comp.id, 'Secondary')}
                        >
                          <Plus size={13} aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Insert ${comp.name} instance`}
                        onClick={() => props.onInstantiateComponent(comp.id)}
                      >
                        <CopyPlus size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Variable Modes
                </div>
                {collections.length === 0 ? (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      const colId = props.onEnsureThemeCollection?.() ?? 'col_theme';
                      props.onUpsertVariable?.({
                        id: createId('var'),
                        collectionId: colId,
                        name: 'surface/primary',
                        type: 'color',
                        valuesByMode: { mode_light: '#ffffff', mode_dark: '#18181f' },
                      });
                    }}
                  >
                    + Initialize Theme Tokens (Light / Dark)
                  </button>
                ) : (
                  collections.map((col) => (
                    <div
                      key={col.id}
                      style={{
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 8,
                        padding: 8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{col.name}</div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {col.modes.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            className={col.activeModeId === m.id ? 'primary-btn' : 'secondary-btn'}
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() => props.onSetCollectionMode?.(col.id, m.id)}
                          >
                            {m.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <input
                      aria-label="New variable name"
                      className="field-input"
                      style={{ fontSize: 11, padding: '4px 6px' }}
                      value={newVarName}
                      onChange={(e) => setNewVarName(e.target.value)}
                      placeholder="Variable name"
                    />
                    <select
                      aria-label="New variable type"
                      className="field-input"
                      style={{ fontSize: 11, padding: '4px 4px', maxInlineSize: 88 }}
                      value={newVarType}
                      onChange={(e) => setNewVarType(e.target.value as VariableType)}
                    >
                      <option value="color">color</option>
                      <option value="spacing">spacing</option>
                      <option value="radius">radius</option>
                      <option value="shadow">shadow</option>
                      <option value="typography">typography</option>
                      <option value="number">number</option>
                      <option value="string">string</option>
                      <option value="boolean">boolean</option>
                    </select>
                    <button
                      type="button"
                      className="secondary-btn"
                      style={{ padding: '4px 8px', fontSize: 11, whiteSpace: 'nowrap' }}
                      onClick={() => {
                        const colId = props.onEnsureThemeCollection?.() ?? collections[0]?.id ?? 'col_theme';
                        const col = doc.variableCollections?.[colId];
                        const valuesByMode: Record<string, string | number | boolean> = {};
                        for (const m of col?.modes ?? [{ id: 'mode_light', name: 'Light' }, { id: 'mode_dark', name: 'Dark' }]) {
                          if (newVarType === 'color') {
                            valuesByMode[m.id] = m.id.includes('dark') ? '#38bdf8' : '#6366f1';
                          } else if (newVarType === 'spacing' || newVarType === 'radius' || newVarType === 'number') {
                            valuesByMode[m.id] = newVarType === 'radius' ? 8 : 16;
                          } else if (newVarType === 'boolean') {
                            valuesByMode[m.id] = true;
                          } else if (newVarType === 'shadow') {
                            valuesByMode[m.id] = '0 8px 24px rgba(15,23,42,0.22)';
                          } else {
                            valuesByMode[m.id] = 'Inter, sans-serif';
                          }
                        }
                        props.onUpsertVariable?.({
                          id: createId('var'),
                          collectionId: colId,
                          name: newVarName.trim() || 'token',
                          type: newVarType,
                          valuesByMode,
                          ...(newVarAliasId ? { aliasOfVarId: newVarAliasId } : {}),
                        });
                      }}
                    >
                      + Var
                    </button>
                  </div>
                  {variables.length > 0 && (
                    <select
                      aria-label="New variable alias"
                      className="field-input"
                      style={{ fontSize: 10, padding: '3px 6px' }}
                      value={newVarAliasId}
                      onChange={(e) => setNewVarAliasId(e.target.value)}
                    >
                      <option value="">Direct value (no alias)</option>
                      {variables.map((ov) => (
                        <option key={ov.id} value={ov.id}>
                          Alias → {ov.name} ({ov.type})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {variables.map((v) => {
                  const col = doc.variableCollections?.[v.collectionId];
                  const activeMode = col?.activeModeId ?? Object.keys(v.valuesByMode)[0] ?? 'mode_light';
                  const currentVal = resolveVariableValue(doc, v.id) ?? v.valuesByMode[activeMode];
                  return (
                    <div
                      key={v.id}
                      style={{
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 6,
                        padding: 6,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        fontSize: 11,
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {v.name} <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>({v.type}{v.aliasOfVarId ? ' ↪' : ''})</span>
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {v.type === 'color' && (
                          <input
                            type="color"
                            aria-label={`Color for ${v.name}`}
                            value={typeof currentVal === 'string' && currentVal.startsWith('#') ? currentVal : '#6366f1'}
                            onChange={(e) =>
                              props.onUpsertVariable?.({
                                ...v,
                                aliasOfVarId: undefined,
                                valuesByMode: { ...v.valuesByMode, [activeMode]: e.target.value },
                              })
                            }
                          />
                        )}
                        {(v.type === 'spacing' || v.type === 'radius' || v.type === 'number') && (
                          <input
                            type="number"
                            aria-label={`Value for ${v.name}`}
                            className="field-input"
                            style={{ inlineSize: 56, padding: '2px 4px', fontSize: 10 }}
                            value={Number(currentVal ?? 0)}
                            onChange={(e) =>
                              props.onUpsertVariable?.({
                                ...v,
                                aliasOfVarId: undefined,
                                valuesByMode: { ...v.valuesByMode, [activeMode]: Number(e.target.value) || 0 },
                              })
                            }
                          />
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete variable ${v.name}`}
                          onClick={() => props.onDeleteVariable?.(v.id)}
                        >
                          <Trash2 size={11} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginTop: 4 }}>
                  Design Styles ({styles.length})
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    aria-label="New color style name"
                    className="field-input"
                    style={{ fontSize: 11, padding: '4px 6px' }}
                    value={newStyleName}
                    onChange={(e) => setNewStyleName(e.target.value)}
                    placeholder="Style name"
                  />
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ padding: '4px 8px', fontSize: 11, whiteSpace: 'nowrap' }}
                    onClick={() => {
                      props.onUpsertStyle?.({
                        id: createId('sty'),
                        name: newStyleName.trim() || 'Color Style',
                        kind: 'color',
                        paint: { type: 'solid', color: '#6366f1', opacity: 1, visible: true },
                      });
                    }}
                  >
                    + Style
                  </button>
                </div>
                {styles.map((st) => (
                  <div
                    key={st.id}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 6,
                      padding: 6,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      fontSize: 11,
                    }}
                  >
                    <button
                      type="button"
                      className="menu-item"
                      style={{ flex: 1, padding: '2px 4px', background: 'transparent' }}
                      disabled={selectedIds.length !== 1}
                      title="Apply style to selected layer"
                      onClick={() => {
                        if (selectedIds.length === 1) {
                          props.onApplyStyle?.(selectedIds[0], st.kind, st.id);
                        }
                      }}
                    >
                      <span>{st.name}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>{st.kind}</span>
                    </button>
                    {st.kind === 'color' && st.paint?.type === 'solid' && (
                      <input
                        type="color"
                        aria-label={`Color for ${st.name}`}
                        value={st.paint.color.startsWith('#') ? st.paint.color : '#6366f1'}
                        onChange={(e) =>
                          props.onUpsertStyle?.({
                            ...st,
                            paint: { ...st.paint!, type: 'solid', color: e.target.value },
                          })
                        }
                      />
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete style ${st.name}`}
                      onClick={() => props.onDeleteStyle?.(st.id)}
                    >
                      <Trash2 size={11} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="panel-section" style={{ borderBlockEnd: 'none', borderBlockStart: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            craftPadDesign · v{doc.version}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {Object.keys(doc.nodes).length} nodes
          </span>
        </div>
      </div>
    </aside>
  );
}
