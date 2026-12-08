import { useState } from 'react';
import {
  Circle,
  Component,
  CopyPlus,
  Eye,
  EyeOff,
  Frame,
  Layers,
  Lock,
  Plus,
  Square,
  Type,
  Unlock,
} from 'lucide-react';
import { createId, type DesignDocument, type DesignNode } from '@craftpad/shared';

interface LeftSidebarProps {
  doc: DesignDocument;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onSelectPage: (pageId: string) => void;
  onAddPage: (name: string) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>) => void;
  onInstantiateComponent: (componentId: string) => void;
  onCreateComponent: () => void;
}

function NodeIcon({ type }: { type: DesignNode['type'] }) {
  if (type === 'frame') return <Frame size={13} aria-hidden="true" />;
  if (type === 'ellipse') return <Circle size={13} aria-hidden="true" />;
  if (type === 'text') return <Type size={13} aria-hidden="true" />;
  if (type === 'component' || type === 'instance') {
    return <Component size={13} color="#a855f7" aria-hidden="true" />;
  }
  return <Square size={13} aria-hidden="true" />;
}

export function LeftSidebar(props: LeftSidebarProps) {
  const { doc, selectedIds } = props;
  const [tab, setTab] = useState<'layers' | 'assets'>('layers');
  const activePage = doc.pages.find((p) => p.id === doc.activePageId) ?? doc.pages[0];
  const components = Object.values(doc.components);

  const renderLayerTree = (nodeId: string, depth: number) => {
    const node = doc.nodes[nodeId];
    if (!node) return null;
    const isSelected = selectedIds.includes(node.id);

    return (
      <div key={node.id}>
        <div
          className={`layer-row ${isSelected ? 'selected' : ''}`}
          style={{ paddingInlineStart: 8 + depth * 14 }}
          onClick={(e) => {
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
          <NodeIcon type={node.type} />
          <span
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
        {node.children?.map((cid) => renderLayerTree(cid, depth + 1))}
      </div>
    );
  };

  return (
    <aside className="sidebar" aria-label="Layers and Assets">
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
            <button
              key={page.id}
              type="button"
              className={`menu-item ${page.id === doc.activePageId ? 'selected' : ''}`}
              style={{
                background: page.id === doc.activePageId ? 'var(--bg-active)' : undefined,
                fontWeight: page.id === doc.activePageId ? 600 : 400,
              }}
              onClick={() => props.onSelectPage(page.id)}
            >
              <span>{page.name}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{page.rootIds.length}</span>
            </button>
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
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
        {tab === 'layers' ? (
          activePage && activePage.rootIds.length > 0 ? (
            [...activePage.rootIds].reverse().map((rid) => renderLayerTree(rid, 0))
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: 12, padding: 8 }}>
              Draw a frame or shape to add layers.
            </p>
          )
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
            {components.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: 12, padding: 6 }}>
                Select any frame or shape and click "Create Component" to build reusable UI assets.
              </p>
            ) : (
              components.map((comp) => (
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
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#c084fc' }}>
                      ❖ {comp.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {comp.description ?? 'Reusable Component'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Insert ${comp.name} instance`}
                    onClick={() => props.onInstantiateComponent(comp.id)}
                  >
                    <CopyPlus size={14} aria-hidden="true" />
                  </button>
                </div>
              ))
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
