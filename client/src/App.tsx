import { useEffect, useRef, useState } from 'react';
import { createId, type DesignDocument } from '@craftpad/shared';
import { apiFetch, clearCsrfToken, setCsrfToken } from './api.js';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette.js';
import { DesignCanvas } from './components/DesignCanvas.js';
import { ImportModal } from './components/ImportModal.js';
import { LeftSidebar } from './components/LeftSidebar.js';
import { LoginScreen, type UserSession } from './components/LoginScreen.js';
import { PrototypePlayer } from './components/PrototypePlayer.js';
import { RightInspector } from './components/RightInspector.js';
import { TopBar } from './components/TopBar.js';
import { WorkspaceHub } from './components/WorkspaceHub.js';
import {
  downloadBytesFile,
  downloadTextFile,
  exportCanvasToPdfBytes,
  exportNodeToSvg,
  exportPageToSvg,
} from './engine/export.js';
import {
  buildBatchFramesZip,
  buildDeveloperHandoffZip,
  buildTokensJson,
} from './engine/handoffPackage.js';
import { readClipboardDataEvent } from './engine/clipboardParser.js';
import { getAbsoluteBounds } from './engine/geometry.js';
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
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [versionLabel, setVersionLabel] = useState('');
  const [leftWidth, setLeftWidth] = useState(256);
  const [rightWidth, setRightWidth] = useState(296);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<{ text: string; isWarning?: boolean } | null>(null);
  const collabDialogRef = useRef<HTMLDialogElement>(null);
  const versionsDialogRef = useRef<HTMLDialogElement>(null);
  const shortcutsDialogRef = useRef<HTMLDialogElement>(null);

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
      } else if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        store.copySelected();
      } else if (mod && e.key.toLowerCase() === 'g' && !e.shiftKey) {
        e.preventDefault();
        store.groupSelected();
      } else if (mod && e.key.toLowerCase() === 'g' && e.shiftKey) {
        e.preventDefault();
        store.ungroupSelected();
      } else if ((e.key === 'Backspace' || e.key === 'Delete') && store.selectedIds.length > 0) {
        e.preventDefault();
        store.deleteSelected();
      } else if (!mod && e.key.toLowerCase() === 'v') store.setTool('select');
      else if (!mod && e.key.toLowerCase() === 'd' && e.shiftKey) {
        e.preventDefault();
        store.setMode((m) => (m === 'inspect' ? 'design' : 'inspect'));
      } else if (!mod && e.key.toLowerCase() === 'x' && e.shiftKey) store.setTool('section');
      else if (!mod && e.key.toLowerCase() === 'f') store.setTool('frame');
      else if (!mod && e.key.toLowerCase() === 'r') store.setTool('rect');
      else if (!mod && e.key.toLowerCase() === 'o') store.setTool('ellipse');
      else if (!mod && e.key.toLowerCase() === 'l' && e.shiftKey) store.setTool('arrow');
      else if (!mod && e.key.toLowerCase() === 'l') store.setTool('line');
      else if (!mod && e.key.toLowerCase() === 'p' && e.shiftKey) store.setTool('pencil');
      else if (!mod && e.key.toLowerCase() === 'p') store.setTool('path');
      else if (!mod && e.key.toLowerCase() === 'y' && e.shiftKey) store.setTool('polygon');
      else if (!mod && e.key.toLowerCase() === 's' && e.shiftKey) store.setTool('star');
      else if (!mod && e.key.toLowerCase() === 't') store.setTool('text');
      else if (!mod && e.key.toLowerCase() === 'c') store.setTool('comment');
      else if (!mod && e.key.toLowerCase() === 'h') store.setTool('hand');
      else if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) store.zoomToFit();
      else if (e.shiftKey && (e.code === 'Digit2' || e.key === '@')) store.zoomToSelection();
      else if (
        !mod &&
        store.selectedIds.length > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        const updates = store.selectedIds
          .map((id) => store.doc?.nodes[id])
          .filter((n): n is NonNullable<typeof n> => Boolean(n && !n.locked))
          .map((n) => ({ nodeId: n.id, patch: { x: n.x + dx, y: n.y + dy } }));
        if (updates.length > 0) {
          store.sendOp({ type: 'batch_update_nodes', updates });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [store]);

  // External Figma / SVG / JSON / Raster Clipboard Paste Handler
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (!store.doc) return;
      if (store.mode === 'inspect') return;
      const origin = {
        x: Math.round((-store.pan.x + 180) / store.zoom),
        y: Math.round((-store.pan.y + 120) / store.zoom),
      };
      const parsed = await readClipboardDataEvent(e.clipboardData, origin);
      if (parsed.kind === 'empty' || parsed.subtrees.length === 0) {
        store.pasteClipboard();
        return;
      }
      e.preventDefault();
      const insertedRootIds: string[] = [];
      for (const tree of parsed.subtrees) {
        store.sendOp({
          type: 'add_subtree',
          pageId: store.doc.activePageId,
          rootId: tree.rootId,
          parentId: null,
          nodes: tree.nodes,
        });
        insertedRootIds.push(tree.rootId);
      }
      if (insertedRootIds.length > 0) {
        store.updateSelection(insertedRootIds);
      }
      if (parsed.notice) {
        setPasteNotice({ text: parsed.notice, isWarning: parsed.isWarning });
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [store]);

  useEffect(() => {
    const dialog = collabDialogRef.current;
    if (!dialog) return;
    if (collabOpen && !dialog.open) dialog.showModal();
    else if (!collabOpen && dialog.open) dialog.close();
  }, [collabOpen]);

  useEffect(() => {
    const dialog = versionsDialogRef.current;
    if (!dialog) return;
    if (versionsOpen && !dialog.open) dialog.showModal();
    else if (!versionsOpen && dialog.open) dialog.close();
  }, [versionsOpen]);

  useEffect(() => {
    const dialog = shortcutsDialogRef.current;
    if (!dialog) return;
    if (shortcutsOpen && !dialog.open) dialog.showModal();
    else if (!shortcutsOpen && dialog.open) dialog.close();
  }, [shortcutsOpen]);

  const renderNodesToOffscreenCanvas = (targetIds?: string[], scaleMult = 1): HTMLCanvasElement | null => {
    if (!store.doc) return null;
    const page = store.doc.pages.find((p) => p.id === store.doc!.activePageId);
    const ids = targetIds && targetIds.length > 0 ? targetIds : (page?.rootIds ?? []);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const rid of ids) {
      const box = getAbsoluteBounds(store.doc.nodes, rid, true);
      if (!box) continue;
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.width);
      maxY = Math.max(maxY, box.y + box.height);
    }
    const pad = targetIds && targetIds.length > 0 ? 0 : 40;
    const width = Number.isFinite(minX) ? Math.max(16, Math.ceil(maxX - minX + pad * 2)) : 1600;
    const height = Number.isFinite(minY) ? Math.max(16, Math.ceil(maxY - minY + pad * 2)) : 1000;
    const panX = Number.isFinite(minX) ? -minX + pad : 40;
    const panY = Number.isFinite(minY) ? -minY + pad : 40;

    const offscreen = document.createElement('canvas');
    offscreen.width = Math.min(4096, Math.round(width * scaleMult));
    offscreen.height = Math.min(4096, Math.round(height * scaleMult));
    const scale = Math.min(offscreen.width / width, offscreen.height / height);
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;
    renderDesignCanvas(ctx, {
      doc: store.doc,
      pageId: store.doc.activePageId,
      selectedIds: [],
      hoveredId: null,
      pan: { x: panX * scale, y: panY * scale },
      zoom: scale,
      width: offscreen.width,
      height: offscreen.height,
      dpr: 1,
      theme: store.theme,
      showGrid: false,
      showRulers: false,
      mode: 'design',
      snapGuides: [],
      marqueeBox: null,
      draftPathPoints: [],
      peers: [],
    });
    return offscreen;
  };

  const handleExportPng = (scale: 1 | 2 | 3 = 1) => {
    if (!store.doc) return;
    const offscreen = renderNodesToOffscreenCanvas(undefined, scale);
    if (!offscreen) return;
    const link = document.createElement('a');
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    link.download = `${safeName}${scale > 1 ? `@${scale}x` : ''}.png`;
    link.href = offscreen.toDataURL('image/png');
    link.click();
  };

  const handleExportJpg = (scale: 1 | 2 | 3 = 2) => {
    if (!store.doc) return;
    const offscreen = renderNodesToOffscreenCanvas(undefined, scale);
    if (!offscreen) return;
    const link = document.createElement('a');
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    link.download = `${safeName}.jpg`;
    link.href = offscreen.toDataURL('image/jpeg', 0.92);
    link.click();
  };

  const handleExportPdf = () => {
    if (!store.doc) return;
    const offscreen = renderNodesToOffscreenCanvas();
    if (!offscreen) return;
    const pdfBytes = exportCanvasToPdfBytes(offscreen);
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    downloadBytesFile(`${safeName}.pdf`, pdfBytes, 'application/pdf');
  };

  const handleExportTokensJson = () => {
    if (!store.doc) return;
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    downloadTextFile(`${safeName}-tokens.json`, buildTokensJson(store.doc), 'application/json');
  };

  const handleExportBatchFramesZip = () => {
    if (!store.doc) return;
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    downloadBytesFile(`${safeName}-frames-batch.zip`, buildBatchFramesZip(store.doc), 'application/zip');
  };

  const handleExportHandoffPackage = () => {
    if (!store.doc) return;
    const safeName = store.doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    downloadBytesFile(
      `${safeName}-handoff-package.zip`,
      buildDeveloperHandoffZip(store.doc, 'react-ts'),
      'application/zip',
    );
  };

  const handleExportSelectedAsset = (
    nodeId: string,
    format: 'png' | 'png2x' | 'png3x' | 'jpg' | 'svg' | 'pdf',
  ) => {
    const current = store.doc;
    const target = current?.nodes[nodeId];
    if (!current || !target) return;
    const safeName = target.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'asset';
    if (format === 'svg') {
      downloadTextFile(`${safeName}.svg`, exportNodeToSvg(current, nodeId), 'image/svg+xml');
      return;
    }
    const scaleMult = format === 'png3x' ? 3 : format === 'png2x' ? 2 : 1;
    const offscreen = renderNodesToOffscreenCanvas([nodeId], scaleMult);
    if (!offscreen) return;
    if (format === 'pdf') {
      downloadBytesFile(`${safeName}.pdf`, exportCanvasToPdfBytes(offscreen), 'application/pdf');
    } else if (format === 'jpg') {
      const link = document.createElement('a');
      link.download = `${safeName}.jpg`;
      link.href = offscreen.toDataURL('image/jpeg', 0.92);
      link.click();
    } else {
      const link = document.createElement('a');
      const suffix = format === 'png3x' ? '@3x' : format === 'png2x' ? '@2x' : '';
      link.download = `${safeName}${suffix}.png`;
      link.href = offscreen.toDataURL('image/png');
      link.click();
    }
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
    { id: 'fit-sel', label: 'Zoom to Selection', shortcut: 'Shift+2', run: store.zoomToSelection },
    { id: 'present', label: 'Present Prototype', run: () => setPrototypeOpen(true) },
    {
      id: 'dev-mode',
      label: `${store.mode === 'inspect' ? 'Exit' : 'Enter'} Dev Mode`,
      shortcut: 'Shift+D',
      run: () => store.setMode((m) => (m === 'inspect' ? 'design' : 'inspect')),
    },
    { id: 'grid', label: `${store.showGrid ? 'Hide' : 'Show'} Canvas Grid`, run: () => store.setShowGrid((v) => !v) },
    { id: 'rulers', label: `${store.showRulers ? 'Hide' : 'Show'} Rulers`, run: () => store.setShowRulers((v) => !v) },
    { id: 'group', label: 'Group Selected Layers', shortcut: '⌘G', run: store.groupSelected },
    { id: 'ungroup', label: 'Ungroup Layers', shortcut: '⌘⇧G', run: store.ungroupSelected },
    {
      id: 'component',
      label: 'Create Component from Selection',
      run: store.createComponentFromSelection,
    },
    { id: 'checkpoint', label: 'Save Version Checkpoint', run: () => setVersionsOpen(true) },
    { id: 'import-figma', label: 'Import from Figma / SVG / JSON', run: () => setImportOpen(true) },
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
    { id: 'export-png', label: 'Export Canvas as PNG', run: () => handleExportPng(1) },
    { id: 'export-jpg', label: 'Export Canvas as JPG', run: () => handleExportJpg(2) },
    { id: 'export-pdf', label: 'Export Page as PDF', run: handleExportPdf },
    { id: 'export-handoff', label: 'Export Developer Handoff ZIP', run: handleExportHandoffPackage },
    { id: 'shortcuts', label: 'View Keyboard Shortcuts', shortcut: '?', run: () => setShortcutsOpen(true) },
  ];

  const handleUploadImage = (dataUrl: string, width: number, height: number, name: string) => {
    const id = createId('img');
    store.sendOp({
      type: 'add_node',
      pageId: activeDoc.activePageId,
      node: {
        id,
        type: 'image',
        name,
        parentId: null,
        x: Math.round((-store.pan.x + 220) / store.zoom),
        y: Math.round((-store.pan.y + 160) / store.zoom),
        width,
        height,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        imageUrl: dataUrl,
        fills: [],
        strokes: [],
        effects: [],
      },
    });
    store.updateSelection([id]);
  };

  return (
    <div className="studio-shell">
      <TopBar
        doc={activeDoc}
        tool={store.tool}
        setTool={store.setTool}
        mode={store.mode}
        onToggleDevMode={() => store.setMode((m) => (m === 'inspect' ? 'design' : 'inspect'))}
        zoom={store.zoom}
        setZoom={(z) => store.setZoom(z)}
        zoomToFit={store.zoomToFit}
        theme={store.theme}
        toggleTheme={() => store.setTheme(store.theme === 'dark' ? 'light' : 'dark')}
        showGrid={store.showGrid}
        toggleGrid={() => store.setShowGrid((v) => !v)}
        showRulers={store.showRulers}
        toggleRulers={() => store.setShowRulers((v) => !v)}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
        onRenameDocument={(name) => store.sendOp({ type: 'rename_document', name })}
        onBackToHub={backToHub}
        onOpenPrototype={() => setPrototypeOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenCollabModal={() => setCollabOpen(true)}
        onOpenVersionsModal={() => setVersionsOpen(true)}
        onUploadImage={handleUploadImage}
        peers={store.peers}
        wsStatus={store.wsStatus}
        onExportPng={handleExportPng}
        onExportJpg={handleExportJpg}
        onExportPdf={handleExportPdf}
        onExportTokensJson={handleExportTokensJson}
        onExportBatchFramesZip={handleExportBatchFramesZip}
        onExportHandoffPackage={handleExportHandoffPackage}
      />

      <div
        className="workspace-body"
        style={{ gridTemplateColumns: `${leftWidth}px minmax(0, 1fr) ${rightWidth}px` }}
      >
        <div style={{ position: 'relative', display: 'flex', minBlockSize: 0 }}>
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
            onRenamePage={store.renamePage}
            onDeletePage={store.deletePage}
            onUpdateNode={store.updateNode}
            onInstantiateComponent={store.instantiateComponent}
            onCreateComponent={store.createComponentFromSelection}
            onCreateVariant={store.createComponentVariant}
            onUpdateComponentDef={store.updateComponentDef}
            onReorderLayer={store.reorderLayer}
            onReparentLayer={store.reparentLayer}
            onGroup={store.groupSelected}
            onUngroup={store.ungroupSelected}
            onDuplicateSelected={store.duplicateSelected}
            onDeleteSelected={store.deleteSelected}
            onUpsertStyle={store.upsertStyle}
            onDeleteStyle={store.deleteStyle}
            onApplyStyle={store.applyStyleToNode}
            onEnsureThemeCollection={store.ensureDefaultThemeCollection}
            onSetCollectionMode={store.setCollectionMode}
            onUpsertVariable={store.upsertVariable}
            onDeleteVariable={store.deleteVariable}
          />
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Left Sidebar"
            onPointerDown={(e) => {
              const startX = e.clientX;
              const origW = leftWidth;
              const onMove = (ev: PointerEvent) =>
                setLeftWidth(Math.max(210, Math.min(420, origW + (ev.clientX - startX))));
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: -3,
              width: 6,
              cursor: 'col-resize',
              zIndex: 15,
            }}
          />
        </div>

        <DesignCanvas
          doc={activeDoc}
          selectedIds={store.selectedIds}
          onSelect={store.updateSelection}
          tool={store.tool}
          setTool={store.setTool}
          mode={store.mode}
          theme={store.theme}
          showGrid={store.showGrid}
          showRulers={store.showRulers}
          snapToGrid={store.snapToGrid}
          editingPathNodeId={store.editingPathNodeId}
          setEditingPathNodeId={store.setEditingPathNodeId}
          focusNodeId={focusNodeId}
          onExitFocus={() => setFocusNodeId(null)}
          onHoverNodeChange={setHoveredNodeId}
          onAddGuide={store.addPageGuide}
          zoom={store.zoom}
          setZoom={store.setZoom}
          pan={store.pan}
          setPan={store.setPan}
          onSendOp={store.sendOp}
          onUpdateNode={store.updateNode}
          onPushUndoSnapshot={store.pushUndoSnapshot}
          onCopy={store.copySelected}
          onPaste={store.pasteClipboard}
          onDuplicate={store.duplicateSelected}
          onGroup={store.groupSelected}
          onUngroup={store.ungroupSelected}
          onDelete={store.deleteSelected}
          onReorderLayer={store.reorderLayer}
          onViewportResize={store.setViewportSize}
          onSendPresence={store.sendPresence}
          peers={store.peers}
          userProfile={store.userProfile}
        />

        <div style={{ position: 'relative', display: 'flex', minBlockSize: 0 }}>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Inspector Sidebar"
            onPointerDown={(e) => {
              const startX = e.clientX;
              const origW = rightWidth;
              const onMove = (ev: PointerEvent) =>
                setRightWidth(Math.max(260, Math.min(480, origW - (ev.clientX - startX))));
              const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
              };
              window.addEventListener('pointermove', onMove);
              window.addEventListener('pointerup', onUp);
            }}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: -3,
              width: 6,
              cursor: 'col-resize',
              zIndex: 15,
            }}
          />
          <RightInspector
            doc={activeDoc}
            selectedIds={store.selectedIds}
            mode={store.mode}
            setMode={store.setMode}
            editingPathNodeId={store.editingPathNodeId}
            setEditingPathNodeId={store.setEditingPathNodeId}
            onUpdateNode={store.updateNode}
            onDeleteSelected={store.deleteSelected}
            onDuplicateSelected={store.duplicateSelected}
            onCreateComponent={store.createComponentFromSelection}
            onDetachInstance={store.detachSelectedInstance}
            onGroupSelected={store.groupSelected}
            onUngroupSelected={store.ungroupSelected}
            onAlignSelected={store.alignSelected}
            onDistributeSelected={store.distributeSelected}
            onTidyUpSelected={store.tidyUpSelected}
            onBooleanOp={store.applyBooleanOp}
            onAddGuide={store.addPageGuide}
            onRemoveGuide={store.removePageGuide}
            onApplyStyle={store.applyStyleToNode}
            onCreateStyle={store.createStyleFromNode}
            onBindVariable={store.bindNodeVariable}
            onUpdateComponentDef={store.updateComponentDef}
            onUpsertCodeMapping={store.upsertCodeMapping}
            onDeleteCodeMapping={store.deleteCodeMapping}
            onCreateVariant={store.createComponentVariant}
            onSetInstanceProp={store.setInstanceProp}
            onSwapInstance={store.swapInstance}
            onExportSelection={handleExportSelectedAsset}
            onExportHandoffPackage={handleExportHandoffPackage}
            hoveredNodeId={hoveredNodeId}
            focusNodeId={focusNodeId}
            onToggleFocus={(id) => setFocusNodeId(id)}
            versionSnapshots={store.versionSnapshots}
          />
        </div>
      </div>

      <footer
        aria-label="Canvas Status Bar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 12px',
          fontSize: 11,
          color: 'var(--text-muted)',
          background: 'var(--bg-panel)',
          borderBlockStart: '1px solid var(--border-subtle)',
        }}
      >
        <span>
          Zoom: {Math.round(store.zoom * 100)}% · {Object.keys(activeDoc.nodes).length} objects ·{' '}
          {store.selectedIds.length} selected
        </span>
        <span>
          Sync: {store.wsStatus === 'connected' ? 'Live WebSocket' : store.wsStatus === 'connecting' ? 'Reconnecting…' : 'Offline (HTTP fallback)'} · v{activeDoc.version} ·{' '}
          <button
            type="button"
            className="secondary-btn"
            style={{ fontSize: 10, padding: '1px 6px', marginLeft: 4 }}
            onClick={() => setShortcutsOpen(true)}
          >
            Shortcuts (?)
          </button>
        </span>
      </footer>

      <dialog
        ref={versionsDialogRef}
        aria-labelledby="versions-title"
        onClose={() => setVersionsOpen(false)}
        style={{ inlineSize: 440 }}
      >
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h1 id="versions-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Version Checkpoints
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              store.saveVersionSnapshot(versionLabel);
              setVersionLabel('');
            }}
            style={{ display: 'flex', gap: 8 }}
          >
            <input
              aria-label="Checkpoint label"
              className="field-input"
              placeholder="Checkpoint label…"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
            />
            <button type="submit" className="primary-btn">
              Save Checkpoint
            </button>
          </form>
          <div style={{ maxBlockSize: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {store.versionSnapshots.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                No saved checkpoints yet for this project.
              </p>
            ) : (
              store.versionSnapshots.map((v) => (
                <div
                  key={v.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{v.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {new Date(v.savedAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => {
                      store.restoreVersionSnapshot(v.id);
                      setVersionsOpen(false);
                    }}
                  >
                    Restore
                  </button>
                </div>
              ))
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="secondary-btn" onClick={() => setVersionsOpen(false)}>
              Close
            </button>
          </div>
        </div>
      </dialog>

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

      <dialog
        ref={shortcutsDialogRef}
        aria-labelledby="shortcuts-title"
        onClose={() => setShortcutsOpen(false)}
        style={{ inlineSize: 480 }}
      >
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h1 id="shortcuts-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Keyboard Shortcuts
          </h1>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
            <div><strong>V</strong> — Select Tool</div>
            <div><strong>F</strong> — Frame Tool</div>
            <div><strong>R</strong> — Rectangle</div>
            <div><strong>O</strong> — Ellipse</div>
            <div><strong>L</strong> — Line Tool</div>
            <div><strong>P</strong> — Pen Tool</div>
            <div><strong>T</strong> — Text Tool</div>
            <div><strong>H / Space</strong> — Pan Canvas</div>
            <div><strong>⌘/Ctrl+Z</strong> — Undo</div>
            <div><strong>⌘/Ctrl+⇧+Z</strong> — Redo</div>
            <div><strong>⌘/Ctrl+D</strong> — Duplicate</div>
            <div><strong>⌘/Ctrl+G</strong> — Group / Ungroup</div>
            <div><strong>⌘/Ctrl+C / V</strong> — Copy / Paste</div>
            <div><strong>⌘/Ctrl+K</strong> — Command Palette</div>
            <div><strong>Shift+1 / 2</strong> — Fit Canvas / Selection</div>
            <div><strong>Delete / Backspace</strong> — Delete Layer</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="secondary-btn" onClick={() => setShortcutsOpen(false)}>
              Close
            </button>
          </div>
        </div>
      </dialog>
      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingReport={activeDoc.importReport ?? null}
        onImportedProject={(proj) => openProject(proj.id)}
      />
      {pasteNotice && (
        <div
          role="status"
          aria-label="Clipboard Import Notice"
          style={{
            position: 'fixed',
            insetBlockEnd: 46,
            insetInlineStart: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            padding: '8px 14px',
            borderRadius: 10,
            border: `1px solid ${pasteNotice.isWarning ? '#f59e0b' : 'var(--accent)'}`,
            background: 'var(--bg-panel)',
            color: 'var(--text-primary)',
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.4)',
          }}
        >
          <span>{pasteNotice.text}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss clipboard notice"
            onClick={() => setPasteNotice(null)}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
