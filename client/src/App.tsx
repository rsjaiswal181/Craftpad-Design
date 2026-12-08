import { useEffect, useRef, useState } from 'react';
import { createId, type DesignDocument } from '@craftpad/shared';
import { apiFetch, clearCsrfToken, setCsrfToken } from './api.js';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette.js';
import { DesignCanvas } from './components/DesignCanvas.js';
import { LeftSidebar } from './components/LeftSidebar.js';
import { LoginScreen, type UserSession } from './components/LoginScreen.js';
import { PrototypePlayer } from './components/PrototypePlayer.js';
import { RightInspector } from './components/RightInspector.js';
import { TopBar } from './components/TopBar.js';
import { WorkspaceHub } from './components/WorkspaceHub.js';
import { downloadTextFile, exportPageToSvg } from './engine/export.js';
import { renderDesignCanvas } from './engine/renderer.js';
import { useDesignStore } from './state/useDesignStore.js';

export function App() {
  const [userSession, setUserSession] = useState<UserSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('project');
  });
  const [prototypeOpen, setPrototypeOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const collabDialogRef = useRef<HTMLDialogElement>(null);

  const store = useDesignStore(projectId, Boolean(userSession));

  useEffect(() => {
    let active = true;
    apiFetch('/api/auth/me')
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user: UserSession; csrfToken: string };
          setCsrfToken(data.csrfToken);
          store.updateUserProfile({ name: data.user.name, color: data.user.color });
          setUserSession(data.user);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const openProject = (id: string) => {
    setProjectId(id);
    const url = new URL(window.location.href);
    url.searchParams.set('project', id);
    window.history.replaceState({}, '', url);
  };

  const backToHub = () => {
    setProjectId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('project');
    window.history.replaceState({}, '', url);
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (!store.doc) return;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if (mod && e.key.toLowerCase() === 'z' && e.shiftKey) {
        e.preventDefault();
        store.redo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        store.duplicateSelected();
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && store.selectedIds.length > 0) {
        e.preventDefault();
        store.deleteSelected();
      } else if (!mod && e.key.toLowerCase() === 'v') store.setTool('select');
      else if (!mod && e.key.toLowerCase() === 'f') store.setTool('frame');
      else if (!mod && e.key.toLowerCase() === 'r') store.setTool('rect');
      else if (!mod && e.key.toLowerCase() === 'o') store.setTool('ellipse');
      else if (!mod && e.key.toLowerCase() === 'l') store.setTool('line');
      else if (!mod && e.key.toLowerCase() === 'p') store.setTool('path');
      else if (!mod && e.key.toLowerCase() === 't') store.setTool('text');
      else if (!mod && e.key.toLowerCase() === 'c') store.setTool('comment');
      else if (!mod && e.key.toLowerCase() === 'h') store.setTool('hand');
      else if (e.shiftKey && e.key === '!') store.zoomToFit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  useEffect(() => {
    const dialog = collabDialogRef.current;
    if (!dialog) return;
    if (collabOpen && !dialog.open) dialog.showModal();
    else if (!collabOpen && dialog.open) dialog.close();
  }, [collabOpen]);

  const handleExportPng = () => {
    if (!store.doc) return;
    const offscreen = document.createElement('canvas');
    offscreen.width = 1600;
    offscreen.height = 1000;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;
    renderDesignCanvas(ctx, {
      doc: store.doc,
      pageId: store.doc.activePageId,
      selectedIds: [],
      hoveredId: null,
      pan: { x: 40, y: 40 },
      zoom: 0.75,
      width: 1600,
      height: 1000,
      dpr: 1,
      mode: 'design',
      snapGuides: [],
      marqueeBox: null,
      draftPathPoints: [],
      peers: [],
    });
    const link = document.createElement('a');
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    link.download = `${safeName}.png`;
    link.href = offscreen.toDataURL('image/png');
    link.click();
  };

  if (!authChecked) {
    return (
      <main style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Loading craftPadDesign…</p>
      </main>
    );
  }

  if (!userSession) {
    return (
      <LoginScreen
        initialSession={null}
        onLogin={(session) => {
          store.updateUserProfile({ name: session.name, color: session.color });
          setUserSession(session);
        }}
      />
    );
  }

  if (!projectId) {
    return (
      <WorkspaceHub
        user={userSession}
        onSwitchAccount={async () => {
          await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
          clearCsrfToken();
          setUserSession(null);
        }}
        onOpenProject={openProject}
      />
    );
  }

  if (!store.doc) {
    return (
      <main style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Connecting to craftPadDesign studio…</p>
      </main>
    );
  }

  const activeDoc: DesignDocument = store.doc;

  const commands: PaletteCommand[] = [
    { id: 'fit', label: 'Zoom to Fit', shortcut: 'Shift+1', run: store.zoomToFit },
    { id: 'present', label: 'Present Prototype', run: () => setPrototypeOpen(true) },
    {
      id: 'component',
      label: 'Create Component from Selection',
      run: store.createComponentFromSelection,
    },
    {
      id: 'theme',
      label: `Switch to ${store.theme === 'dark' ? 'Light' : 'Dark'} Mode`,
      run: () => store.setTheme(store.theme === 'dark' ? 'light' : 'dark'),
    },
    {
      id: 'export-svg',
      label: 'Export Active Page as SVG',
      run: () =>
        downloadTextFile(
          `${activeDoc.name}.svg`,
          exportPageToSvg(activeDoc, activeDoc.activePageId),
          'image/svg+xml',
        ),
    },
    { id: 'export-png', label: 'Export Canvas as PNG', run: handleExportPng },
  ];

  return (
    <div className="studio-shell">
      <TopBar
        doc={activeDoc}
        tool={store.tool}
        setTool={store.setTool}
        zoom={store.zoom}
        setZoom={(z) => store.setZoom(z)}
        zoomToFit={store.zoomToFit}
        theme={store.theme}
        toggleTheme={() => store.setTheme(store.theme === 'dark' ? 'light' : 'dark')}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
        onRenameDocument={(name) => store.sendOp({ type: 'rename_document', name })}
        onBackToHub={backToHub}
        onOpenPrototype={() => setPrototypeOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenCollabModal={() => setCollabOpen(true)}
        peers={store.peers}
        wsStatus={store.wsStatus}
        onExportPng={handleExportPng}
      />

      <div className="workspace-body">
        <LeftSidebar
          doc={activeDoc}
          selectedIds={store.selectedIds}
          onSelect={store.updateSelection}
          onSelectPage={(pageId) => {
            store.setDoc((prev) => (prev ? { ...prev, activePageId: pageId } : prev));
            store.updateSelection([]);
          }}
          onAddPage={(name) => {
            const pageId = createId('page');
            const frameId = createId('frame');
            store.sendOp({
              type: 'add_page',
              page: {
                id: pageId,
                name,
                rootIds: [],
                backgroundColor: '#18181f',
              },
            });
            store.sendOp(
              {
                type: 'add_node',
                pageId,
                node: {
                  id: frameId,
                  type: 'frame',
                  name: `${name} Frame`,
                  parentId: null,
                  x: 120,
                  y: 80,
                  width: 1440,
                  height: 900,
                  rotation: 0,
                  opacity: 1,
                  visible: true,
                  locked: false,
                  clipsContent: true,
                  cornerRadius: 8,
                  fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
                  strokes: [],
                  effects: [
                    {
                      type: 'drop-shadow',
                      color: 'rgba(15, 23, 42, 0.25)',
                      offsetX: 0,
                      offsetY: 16,
                      blur: 40,
                      visible: true,
                    },
                  ],
                  children: [],
                },
              },
              false,
            );
            store.setDoc((prev) => (prev ? { ...prev, activePageId: pageId } : prev));
            store.updateSelection([frameId]);
            store.zoomToFit();
          }}
          onUpdateNode={store.updateNode}
          onInstantiateComponent={store.instantiateComponent}
          onCreateComponent={store.createComponentFromSelection}
        />

        <DesignCanvas
          doc={activeDoc}
          selectedIds={store.selectedIds}
          onSelect={store.updateSelection}
          tool={store.tool}
          setTool={store.setTool}
          mode={store.mode}
          theme={store.theme}
          zoom={store.zoom}
          setZoom={store.setZoom}
          pan={store.pan}
          setPan={store.setPan}
          onSendOp={store.sendOp}
          onUpdateNode={store.updateNode}
          onSendPresence={store.sendPresence}
          peers={store.peers}
          userProfile={store.userProfile}
        />

        <RightInspector
          doc={activeDoc}
          selectedIds={store.selectedIds}
          mode={store.mode}
          setMode={store.setMode}
          onUpdateNode={store.updateNode}
          onDeleteSelected={store.deleteSelected}
          onDuplicateSelected={store.duplicateSelected}
          onCreateComponent={store.createComponentFromSelection}
        />
      </div>

      <PrototypePlayer
        open={prototypeOpen}
        doc={activeDoc}
        onClose={() => setPrototypeOpen(false)}
      />

      <CommandPalette
        open={paletteOpen}
        commands={commands}
        onClose={() => setPaletteOpen(false)}
      />

      <dialog
        ref={collabDialogRef}
        aria-labelledby="collab-title"
        onClose={() => setCollabOpen(false)}
        style={{ inlineSize: 420 }}
      >
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h1 id="collab-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Live Collaboration
          </h1>
          <label className="field-label">
            Your Display Name
            <input
              className="field-input"
              value={store.userProfile.name}
              onChange={(e) => store.updateUserName(e.target.value)}
            />
          </label>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Share this room URL with teammates on your session to edit simultaneously:
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input readOnly className="field-input" value={window.location.href} />
            <button
              type="button"
              className="primary-btn"
              onClick={() => navigator.clipboard?.writeText(window.location.href)}
            >
              Copy Link
            </button>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Active Peers ({store.peers.length + 1}): {store.userProfile.name} (You)
            {store.peers.map((p) => `, ${p.name}`).join('')}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="secondary-btn" onClick={() => setCollabOpen(false)}>
              Done
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
