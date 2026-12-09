import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyOperation,
  createId,
  type CodeConnectMapping,
  type CollaboratorPresence,
  type CollabClientMessage,
  type CollabServerMessage,
  type ComponentDef,
  type DesignDocument,
  type DesignNode,
  type DesignOperation,
  type DesignStyle,
  type DesignVariable,
  type StyleKind,
  type VariableBindings,
} from '@craftpad/shared';
import { apiFetch } from '../api.js';
import { booleanCombineNodes, type BooleanOpKind } from '../engine/boolean.js';
import {
  computeConstraintPatches,
  computeRecursiveAutoLayoutPatches,
  getAbsoluteBounds,
} from '../engine/geometry.js';

export type ActiveTool =
  | 'select'
  | 'frame'
  | 'section'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'polygon'
  | 'star'
  | 'pencil'
  | 'text'
  | 'path'
  | 'hand'
  | 'comment';

export interface VersionSnapshot {
  id: string;
  label: string;
  savedAt: string;
  document: DesignDocument;
}

export type InspectorMode = 'design' | 'prototype' | 'inspect';

const COLLAB_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6'];

function randomUserProfile(): { name: string; color: string } {
  const storedName = localStorage.getItem('craftpad_user_name');
  const storedColor = localStorage.getItem('craftpad_user_color');
  const name = storedName || `Designer ${Math.floor(10 + Math.random() * 89)}`;
  const color = storedColor || COLLAB_COLORS[Math.floor(Math.random() * COLLAB_COLORS.length)];
  localStorage.setItem('craftpad_user_name', name);
  localStorage.setItem('craftpad_user_color', color);
  return { name, color };
}

export function useDesignStore(projectId: string | null, authenticated = true) {
  const [doc, setDoc] = useState<DesignDocument | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tool, setTool] = useState<ActiveTool>('select');
  const [mode, setMode] = useState<InspectorMode>('design');
  const [zoom, setZoom] = useState<number>(0.75);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 60, y: 40 });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('craftpad_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [showGrid, setShowGrid] = useState(true);
  const [showRulers, setShowRulers] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [editingPathNodeId, setEditingPathNodeId] = useState<string | null>(null);
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected',
  );
  const [userProfile, setUserProfile] = useState(randomUserProfile);
  const [versionSnapshots, setVersionSnapshots] = useState<VersionSnapshot[]>(() => {
    if (!projectId) return [];
    try {
      const raw = localStorage.getItem(`craftpad_versions_${projectId}`);
      return raw ? (JSON.parse(raw) as VersionSnapshot[]) : [];
    } catch {
      return [];
    }
  });
  const clipboardRef = useRef<DesignNode[][]>([]);

  const undoStackRef = useRef<DesignDocument[]>([]);
  const redoStackRef = useRef<DesignDocument[]>([]);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string | null>(null);
  const docRef = useRef<DesignDocument | null>(null);
  const pendingOpIdsRef = useRef<Set<string>>(new Set());
  const offlineQueueRef = useRef<Array<{ opId: string; baseVersion: number; op: DesignOperation }>>([]);
  const lastUndoMetaRef = useRef<{ nodeId: string; key: string; ts: number } | null>(null);
  const viewportSizeRef = useRef<{ width: number; height: number }>({ width: 960, height: 720 });
  const reconnectAttemptRef = useRef(0);

  docRef.current = doc;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('craftpad_theme', theme);
  }, [theme]);

  const syncHistoryFlags = useCallback(() => {
    setHistoryMeta({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
    });
  }, []);

  // Connect WebSocket when projectId is set and session is authenticated
  useEffect(() => {
    if (!projectId || !authenticated) {
      setDoc(null);
      setPeers([]);
      setSelectedIds([]);
      setWsStatus('disconnected');
      return;
    }

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncHistoryFlags();

    const connectWs = () => {
      if (disposed) return;
      setWsStatus('connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (disposed) return;
        reconnectAttemptRef.current = 0;
        setWsStatus('connected');
        const joinMsg: CollabClientMessage = {
          type: 'join',
          projectId,
          name: userProfile.name,
          color: userProfile.color,
        };
        ws.send(JSON.stringify(joinMsg));
      });

      ws.addEventListener('message', (event) => {
        if (disposed) return;
        const msg = JSON.parse(event.data as string) as CollabServerMessage;
        if (msg.type === 'init') {
          clientIdRef.current = msg.clientId;
          const queued = offlineQueueRef.current.splice(0, offlineQueueRef.current.length);
          let mergedDoc = msg.document;
          for (const item of queued) {
            mergedDoc = applyOperation(mergedDoc, item.op);
            pendingOpIdsRef.current.add(item.opId);
            const payload: CollabClientMessage = {
              type: 'op',
              opId: item.opId,
              baseVersion: item.baseVersion,
              op: item.op,
            };
            ws.send(JSON.stringify(payload));
          }
          docRef.current = mergedDoc;
          setDoc(mergedDoc);
          setPeers(msg.peers.filter((p) => p.clientId !== msg.clientId));
        } else if (msg.type === 'presence_update') {
          setPeers(msg.peers.filter((p) => p.clientId !== clientIdRef.current));
        } else if (msg.type === 'op_applied') {
          if (pendingOpIdsRef.current.has(msg.opId)) {
            pendingOpIdsRef.current.delete(msg.opId);
            return;
          }
          setDoc((prev) => (prev ? applyOperation(prev, msg.op) : prev));
        } else if (msg.type === 'document_replaced') {
          if (pendingOpIdsRef.current.has(msg.opId)) {
            pendingOpIdsRef.current.delete(msg.opId);
            return;
          }
          setDoc(msg.document);
        }
      });

      ws.addEventListener('close', () => {
        if (disposed) return;
        setWsStatus('disconnected');
        wsRef.current = null;
        const delay = Math.min(5000, 500 * Math.pow(2, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimer = setTimeout(connectWs, delay);
      });
    };

    connectWs();

    const handleOffline = () => {
      if (disposed) return;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
      setWsStatus('disconnected');
    };
    const handleOnline = () => {
      if (disposed) return;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectAttemptRef.current = 0;
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connectWs();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    // Fallback HTTP fetch in case WS takes a moment
    apiFetch(`/api/projects/${projectId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { project?: DesignDocument } | null) => {
        if (!disposed && data?.project && !docRef.current) {
          setDoc(data.project);
        }
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [projectId, authenticated, userProfile.color, userProfile.name, syncHistoryFlags]);

  const sendOp = useCallback(
    (op: DesignOperation, recordHistory = true, coalesceMeta?: { nodeId: string; key: string }) => {
      const current = docRef.current;
      if (!current) return;

      if (recordHistory) {
        const now = Date.now();
        const prevMeta = lastUndoMetaRef.current;
        const canCoalesce =
          Boolean(coalesceMeta && prevMeta) &&
          coalesceMeta!.nodeId === prevMeta!.nodeId &&
          coalesceMeta!.key === prevMeta!.key &&
          now - prevMeta!.ts < 450 &&
          undoStackRef.current.length > 0;
        if (!canCoalesce) {
          undoStackRef.current.push(current);
          if (undoStackRef.current.length > 80) undoStackRef.current.shift();
        }
        lastUndoMetaRef.current = coalesceMeta ? { ...coalesceMeta, ts: now } : null;
        redoStackRef.current = [];
        syncHistoryFlags();
      } else if (!coalesceMeta) {
        lastUndoMetaRef.current = null;
      }

      const next = applyOperation(current, op);
      docRef.current = next;
      setDoc(next);

      const ws = wsRef.current;
      const opId = createId('op');
      if (ws && ws.readyState === WebSocket.OPEN) {
        pendingOpIdsRef.current.add(opId);
        const payload: CollabClientMessage = {
          type: 'op',
          opId,
          baseVersion: current.version,
          op,
        };
        ws.send(JSON.stringify(payload));
      } else {
        offlineQueueRef.current.push({ opId, baseVersion: current.version, op });
        if (offlineQueueRef.current.length > 200) offlineQueueRef.current.shift();
        apiFetch(`/api/projects/${current.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        }).catch(() => undefined);
      }
    },
    [syncHistoryFlags],
  );

  const sendPresence = useCallback(
    (cursor: { x: number; y: number } | null, selection: string[]) => {
      const current = docRef.current;
      const ws = wsRef.current;
      if (!current || !ws || ws.readyState !== WebSocket.OPEN) return;
      const msg: CollabClientMessage = {
        type: 'presence',
        pageId: current.activePageId,
        cursor,
        selection,
      };
      ws.send(JSON.stringify(msg));
    },
    [],
  );

  const updateSelection = useCallback(
    (ids: string[]) => {
      setSelectedIds(ids);
      sendPresence(null, ids);
    },
    [sendPresence],
  );

  const syncReplacedDocument = useCallback((nextDoc: DesignDocument) => {
    const ws = wsRef.current;
    const opId = createId('sync');
    if (ws && ws.readyState === WebSocket.OPEN) {
      pendingOpIdsRef.current.add(opId);
      const msg: CollabClientMessage = {
        type: 'replace_document',
        opId,
        document: nextDoc,
      };
      ws.send(JSON.stringify(msg));
    } else {
      apiFetch(`/api/projects/${nextDoc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextDoc),
      }).catch(() => undefined);
    }
  }, []);

  const pushUndoSnapshot = useCallback(
    (snapshot: DesignDocument) => {
      undoStackRef.current.push(snapshot);
      if (undoStackRef.current.length > 80) undoStackRef.current.shift();
      redoStackRef.current = [];
      syncHistoryFlags();
    },
    [syncHistoryFlags],
  );

  const undo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    const current = docRef.current;
    if (!prev || !current) return;
    redoStackRef.current.push(current);
    const synced = { ...prev, version: current.version + 1, updatedAt: new Date().toISOString() };
    docRef.current = synced;
    setDoc(synced);
    syncHistoryFlags();
    syncReplacedDocument(synced);
  }, [syncHistoryFlags, syncReplacedDocument]);

  const redo = useCallback(() => {
    const next = redoStackRef.current.pop();
    const current = docRef.current;
    if (!next || !current) return;
    undoStackRef.current.push(current);
    const synced = { ...next, version: current.version + 1, updatedAt: new Date().toISOString() };
    docRef.current = synced;
    setDoc(synced);
    syncHistoryFlags();
    syncReplacedDocument(synced);
  }, [syncHistoryFlags, syncReplacedDocument]);

  const updateNode = useCallback(
    (nodeId: string, patch: Partial<DesignNode>, recordHistory = true, coalesceKey?: string) => {
      const current = docRef.current;
      if (!current) return;
      const existing = current.nodes[nodeId];
      if (!existing) return;

      // Track field-level overrides on component instances and their descendants cleanly
      let effectivePatch: Partial<DesignNode> = patch;
      let isInsideInstance = existing.type === 'instance';
      if (!isInsideInstance) {
        let pId = existing.parentId;
        while (pId && current.nodes[pId]) {
          if (current.nodes[pId].type === 'instance') {
            isInsideInstance = true;
            break;
          }
          pId = current.nodes[pId].parentId;
        }
      }
      if (isInsideInstance) {
        const overridden = new Set(existing.overriddenFields ?? []);
        for (const key of Object.keys(patch)) {
          if (key !== 'x' && key !== 'y' && key !== 'overriddenFields') {
            overridden.add(key);
          }
        }
        effectivePatch = { ...patch, overriddenFields: [...overridden] };
      }

      sendOp(
        { type: 'update_node', nodeId, patch: effectivePatch },
        recordHistory,
        coalesceKey ? { nodeId, key: coalesceKey } : undefined,
      );

      // Find owning master component (either root component node or any descendant inside a master)
      let masterComponentId: string | undefined =
        existing.type === 'component' ? existing.componentId : undefined;
      let isMasterRoot = existing.type === 'component';
      if (!masterComponentId) {
        let ancId = existing.parentId;
        while (ancId && current.nodes[ancId]) {
          const anc = current.nodes[ancId];
          if (anc.type === 'component' && anc.componentId) {
            masterComponentId = anc.componentId;
            break;
          }
          ancId = anc.parentId;
        }
      }

      // Propagate non-position changes from component master (and its child layers) to linked instances unless overridden
      if (masterComponentId) {
        const propagatableKeys: Array<keyof DesignNode> = [
          'fills',
          'strokes',
          'effects',
          'cornerRadius',
          'fontSize',
          'fontWeight',
          'fontFamily',
          'characters',
          'textAlign',
          'letterSpacing',
          'textDecoration',
          'sides',
          'innerRadiusRatio',
          'opacity',
          'visible',
          'width',
          'height',
        ];
        const latestNodes = docRef.current?.nodes ?? {};
        const instanceUpdates: Array<{ nodeId: string; patch: Partial<DesignNode> }> = [];
        for (const candidate of Object.values(latestNodes)) {
          const matchesTarget = isMasterRoot
            ? candidate.type === 'instance' && candidate.componentId === masterComponentId
            : candidate.sourceNodeId === existing.id;
          if (!matchesTarget) continue;

          const instPatch: Partial<DesignNode> = {};
          const overrides = new Set(candidate.overriddenFields ?? []);
          for (const k of propagatableKeys) {
            if (k in patch && !overrides.has(String(k))) {
              (instPatch as Record<string, unknown>)[k] = (patch as Record<string, unknown>)[k];
            }
          }
          if (Object.keys(instPatch).length > 0) {
            instanceUpdates.push({ nodeId: candidate.id, patch: instPatch });
          }
        }
        if (instanceUpdates.length > 0) {
          sendOp({ type: 'batch_update_nodes', updates: instanceUpdates }, false);
        }
      }

      const target = docRef.current?.nodes[nodeId];
      if (
        target &&
        docRef.current &&
        (patch.width !== undefined || patch.height !== undefined) &&
        (!existing.layoutMode || existing.layoutMode === 'none') &&
        (existing.children?.length ?? 0) > 0
      ) {
        const cPatches = computeConstraintPatches(
          docRef.current.nodes,
          nodeId,
          existing.width,
          existing.height,
          target.width,
          target.height,
        );
        if (cPatches.length > 0) {
          sendOp({ type: 'batch_update_nodes', updates: cPatches }, false);
        }
      }

      const refreshed = docRef.current?.nodes[nodeId];
      const layoutParentId =
        refreshed?.parentId &&
        docRef.current?.nodes[refreshed.parentId]?.layoutMode &&
        docRef.current?.nodes[refreshed.parentId]?.layoutMode !== 'none'
          ? refreshed.parentId
          : refreshed?.layoutMode && refreshed.layoutMode !== 'none'
            ? refreshed.id
            : null;
      if (layoutParentId && docRef.current) {
        const patches = computeRecursiveAutoLayoutPatches(docRef.current.nodes, layoutParentId);
        if (patches.length > 0) {
          sendOp({ type: 'batch_update_nodes', updates: patches }, false);
        }
      }
    },
    [sendOp],
  );

  const deleteSelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length === 0) return;
    sendOp({ type: 'delete_nodes', pageId: current.activePageId, nodeIds: selectedIds });
    updateSelection([]);
  }, [selectedIds, sendOp, updateSelection]);

  const duplicateSelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length === 0) return;
    const newIds: string[] = [];

    for (const srcId of selectedIds) {
      const src = current.nodes[srcId];
      if (!src) continue;
      const clonedNodes: DesignNode[] = [];
      const cloneSubtree = (id: string, parentId: string | null, offset: number): string => {
        const orig = current.nodes[id];
        const nextId = createId(orig.type);
        const childIds = orig.children
          ? orig.children.map((cid) => cloneSubtree(cid, nextId, 0))
          : undefined;
        clonedNodes.push({
          ...structuredClone(orig),
          id: nextId,
          parentId,
          x: orig.x + offset,
          y: orig.y + offset,
          name: offset > 0 ? `${orig.name} Copy` : orig.name,
          children: childIds,
        });
        return nextId;
      };
      const rootId = cloneSubtree(srcId, src.parentId, 24);
      newIds.push(rootId);
      sendOp({
        type: 'add_subtree',
        pageId: current.activePageId,
        rootId,
        parentId: src.parentId,
        nodes: clonedNodes,
      });
    }
    updateSelection(newIds);
  }, [selectedIds, sendOp, updateSelection]);

  const createComponentFromSelection = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length !== 1) return;
    const node = current.nodes[selectedIds[0]];
    if (!node || node.type === 'component') return;
    const compId = createId('cmp');
    sendOp({
      type: 'create_component',
      pageId: current.activePageId,
      nodeId: node.id,
      component: {
        id: compId,
        name: node.name,
        masterNodeId: node.id,
        pageId: current.activePageId,
      },
    });
  }, [selectedIds, sendOp]);

  const instantiateComponent = useCallback(
    (componentId: string) => {
      const current = docRef.current;
      if (!current) return;
      const comp = current.components[componentId];
      if (!comp) return;
      const master = current.nodes[comp.masterNodeId];
      if (!master) return;

      const clonedNodes: DesignNode[] = [];
      const cloneInstanceTree = (
        srcId: string,
        parentId: string | null,
        isRootInstance: boolean,
      ): string => {
        const orig = current.nodes[srcId];
        const nextId = createId(isRootInstance ? 'inst' : orig.type);
        const childIds = orig.children
          ? orig.children.map((cid) => cloneInstanceTree(cid, nextId, false))
          : undefined;
        clonedNodes.push({
          ...structuredClone(orig),
          id: nextId,
          type: isRootInstance ? 'instance' : orig.type,
          name: isRootInstance ? comp.name : orig.name,
          parentId,
          sourceNodeId: orig.id,
          ...(isRootInstance
            ? {
                componentId: comp.id,
                x: Math.round((-pan.x + 280) / zoom),
                y: Math.round((-pan.y + 180) / zoom),
                ...(comp.props && comp.props.length > 0
                  ? {
                      componentPropValues: Object.fromEntries(
                        comp.props.map((p) => [p.id, p.defaultValue]),
                      ),
                    }
                  : {}),
              }
            : {}),
          ...(childIds ? { children: childIds } : {}),
        });
        return nextId;
      };

      const instId = cloneInstanceTree(master.id, null, true);
      sendOp({
        type: 'add_subtree',
        pageId: current.activePageId,
        rootId: instId,
        parentId: null,
        nodes: clonedNodes,
      });
      updateSelection([instId]);
      setTool('select');
    },
    [pan.x, pan.y, sendOp, updateSelection, zoom],
  );

  const detachSelectedInstance = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length !== 1) return;
    const node = current.nodes[selectedIds[0]];
    if (node?.type === 'instance') {
      sendOp({ type: 'detach_instance', nodeId: node.id });
    }
  }, [selectedIds, sendOp]);

  const upsertStyle = useCallback(
    (style: DesignStyle) => {
      sendOp({ type: 'upsert_style', style });
    },
    [sendOp],
  );

  const deleteStyle = useCallback(
    (styleId: string) => {
      sendOp({ type: 'delete_style', styleId });
    },
    [sendOp],
  );

  const applyStyleToNode = useCallback(
    (nodeId: string, kind: StyleKind, styleId: string | null) => {
      sendOp({ type: 'apply_style', nodeId, kind, styleId });
    },
    [sendOp],
  );

  const createStyleFromNode = useCallback(
    (nodeId: string, kind: StyleKind, name: string) => {
      const current = docRef.current;
      const node = current?.nodes[nodeId];
      if (!current || !node) return;
      const styleId = createId('sty');
      const trimmedName = name.trim() || `${node.name} ${kind}`;
      let style: DesignStyle | null = null;
      if (kind === 'color') {
        const paint = node.fills[0] ?? { type: 'solid', color: '#6366f1', opacity: 1, visible: true };
        style = { id: styleId, name: trimmedName, kind: 'color', paint: structuredClone(paint) };
      } else if (kind === 'text') {
        style = {
          id: styleId,
          name: trimmedName,
          kind: 'text',
          text: {
            fontFamily: node.fontFamily ?? 'Inter, system-ui, sans-serif',
            fontSize: node.fontSize ?? 16,
            fontWeight: node.fontWeight ?? 500,
            lineHeight: node.lineHeight ?? 1.4,
            letterSpacing: node.letterSpacing ?? 0,
          },
        };
      } else if (kind === 'effect') {
        const effects =
          node.effects.length > 0
            ? structuredClone(node.effects)
            : [{ type: 'drop-shadow' as const, color: 'rgba(15, 23, 42, 0.25)', offsetX: 0, offsetY: 8, blur: 24, visible: true }];
        style = { id: styleId, name: trimmedName, kind: 'effect', effects };
      } else if (kind === 'grid') {
        const grids =
          node.layoutGrids && node.layoutGrids.length > 0
            ? structuredClone(node.layoutGrids)
            : [{ pattern: 'columns' as const, count: 12, gutter: 16, margin: 24, color: 'rgba(99, 102, 241, 0.16)', visible: true }];
        style = { id: styleId, name: trimmedName, kind: 'grid', grids };
      }
      if (!style) return;
      sendOp({ type: 'upsert_style', style });
      sendOp({ type: 'apply_style', nodeId, kind, styleId }, false);
    },
    [sendOp],
  );

  const ensureDefaultThemeCollection = useCallback((): string => {
    const current = docRef.current;
    const existing = current?.variableCollections ? Object.values(current.variableCollections)[0] : undefined;
    if (existing) return existing.id;
    const collectionId = 'col_theme';
    sendOp({
      type: 'upsert_variable_collection',
      collection: {
        id: collectionId,
        name: 'Theme',
        modes: [
          { id: 'mode_light', name: 'Light' },
          { id: 'mode_dark', name: 'Dark' },
        ],
        activeModeId: 'mode_light',
      },
    });
    return collectionId;
  }, [sendOp]);

  const setCollectionMode = useCallback(
    (collectionId: string, modeId: string) => {
      sendOp({ type: 'set_collection_mode', collectionId, modeId });
    },
    [sendOp],
  );

  const upsertVariable = useCallback(
    (variable: DesignVariable) => {
      sendOp({ type: 'upsert_variable', variable });
    },
    [sendOp],
  );

  const deleteVariable = useCallback(
    (variableId: string) => {
      sendOp({ type: 'delete_variable', variableId });
    },
    [sendOp],
  );

  const bindNodeVariable = useCallback(
    (nodeId: string, field: keyof VariableBindings, variableId: string | null) => {
      sendOp({ type: 'bind_variable', nodeId, field, variableId });
    },
    [sendOp],
  );

  const updateComponentDef = useCallback(
    (
      componentId: string,
      patch: Partial<
        Pick<
          ComponentDef,
          'name' | 'description' | 'variantGroup' | 'variantProperties' | 'props' | 'publishedToLibrary'
        >
      >,
    ) => {
      sendOp({ type: 'update_component_def', componentId, patch });
    },
    [sendOp],
  );

  const upsertCodeMapping = useCallback(
    (mapping: CodeConnectMapping) => {
      sendOp({ type: 'upsert_code_mapping', mapping });
    },
    [sendOp],
  );

  const deleteCodeMapping = useCallback(
    (mappingId: string) => {
      sendOp({ type: 'delete_code_mapping', mappingId });
    },
    [sendOp],
  );

  const createComponentVariant = useCallback(
    (componentId: string, variantName: string) => {
      const current = docRef.current;
      const baseComp = current?.components[componentId];
      const baseMaster = baseComp ? current?.nodes[baseComp.masterNodeId] : undefined;
      if (!current || !baseComp || !baseMaster) return;

      const groupName = baseComp.variantGroup || baseComp.name;
      if (!baseComp.variantGroup) {
        sendOp({
          type: 'update_component_def',
          componentId: baseComp.id,
          patch: {
            variantGroup: groupName,
            variantProperties: baseComp.variantProperties ?? { Variant: 'Default' },
          },
        });
      }

      const clonedNodes: DesignNode[] = [];
      const cloneTree = (srcId: string, parentId: string | null, isRoot: boolean): string => {
        const orig = current.nodes[srcId];
        const nextId = createId(orig.type);
        const childIds = orig.children
          ? orig.children.map((cid) => cloneTree(cid, nextId, false))
          : undefined;
        clonedNodes.push({
          ...structuredClone(orig),
          id: nextId,
          parentId,
          ...(isRoot
            ? {
                name: `${groupName} / ${variantName}`,
                x: orig.x + orig.width + 32,
                y: orig.y,
                fills: orig.fills.map((f, idx) =>
                  idx === 0 && f.type === 'solid'
                    ? { ...f, color: f.color === '#6366f1' ? '#0f172a' : '#6366f1' }
                    : f,
                ),
              }
            : {}),
          ...(childIds ? { children: childIds } : {}),
        });
        return nextId;
      };

      const newMasterId = cloneTree(baseMaster.id, baseMaster.parentId, true);
      const newCompId = createId('cmp');
      sendOp({
        type: 'add_subtree',
        pageId: baseComp.pageId,
        rootId: newMasterId,
        parentId: baseMaster.parentId,
        nodes: clonedNodes,
      });
      sendOp({
        type: 'create_component',
        pageId: baseComp.pageId,
        nodeId: newMasterId,
        component: {
          id: newCompId,
          name: `${groupName} / ${variantName}`,
          masterNodeId: newMasterId,
          pageId: baseComp.pageId,
          variantGroup: groupName,
          variantProperties: { Variant: variantName },
          ...(baseComp.props ? { props: structuredClone(baseComp.props) } : {}),
        },
      }, false);
      updateSelection([newMasterId]);
    },
    [sendOp, updateSelection],
  );

  const setInstanceProp = useCallback(
    (nodeId: string, propId: string, value: boolean | string) => {
      sendOp({ type: 'set_instance_prop', nodeId, propId, value });
    },
    [sendOp],
  );

  const swapInstance = useCallback(
    (nodeId: string, targetComponentId: string) => {
      sendOp({ type: 'swap_instance', nodeId, targetComponentId, childSeed: createId('s') });
    },
    [sendOp],
  );

  const groupSelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length < 2) return;
    const groupId = createId('grp');
    sendOp({
      type: 'group_nodes',
      pageId: current.activePageId,
      groupId,
      name: 'Group',
      nodeIds: selectedIds,
    });
    updateSelection([groupId]);
  }, [selectedIds, sendOp, updateSelection]);

  const ungroupSelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length !== 1) return;
    const grp = current.nodes[selectedIds[0]];
    if (!grp || grp.type !== 'group') return;
    const childIds = [...(grp.children ?? [])];
    sendOp({ type: 'ungroup_node', pageId: current.activePageId, groupId: grp.id });
    updateSelection(childIds);
  }, [selectedIds, sendOp, updateSelection]);

  const reorderLayer = useCallback(
    (nodeId: string, direction: 'up' | 'down') => {
      const current = docRef.current;
      if (!current) return;
      sendOp({ type: 'reorder_layer', pageId: current.activePageId, nodeId, direction });
    },
    [sendOp],
  );

  const applyBooleanOp = useCallback(
    (op: BooleanOpKind) => {
      const current = docRef.current;
      if (!current || selectedIds.length < 2) return;
      const result = booleanCombineNodes(current.nodes, selectedIds, op);
      if (!result) return;
      const first = current.nodes[selectedIds[0]];
      const labelMap: Record<BooleanOpKind, string> = {
        union: 'Union',
        subtract: 'Subtract',
        intersect: 'Intersect',
        exclude: 'Exclude',
      };
      const parentAbs = first?.parentId ? getAbsoluteBounds(current.nodes, first.parentId) : null;
      const localX = parentAbs ? result.x - parentAbs.x : result.x;
      const localY = parentAbs ? result.y - parentAbs.y : result.y;
      const newId = createId('bool');
      const node: DesignNode = {
        id: newId,
        type: 'path',
        name: labelMap[op],
        parentId: first?.parentId ?? null,
        x: Math.round(localX),
        y: Math.round(localY),
        width: result.width,
        height: result.height,
        rotation: 0,
        opacity: first?.opacity ?? 1,
        visible: true,
        locked: false,
        fills:
          first && first.fills.length > 0
            ? structuredClone(first.fills)
            : [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
        strokes: first ? structuredClone(first.strokes) : [],
        effects: first ? structuredClone(first.effects) : [],
        points: result.points,
        contours: result.contours,
        fillRule: result.fillRule,
        closed: true,
      };
      sendOp({
        type: 'replace_nodes_with',
        pageId: current.activePageId,
        removeIds: selectedIds,
        node,
      });
      updateSelection([newId]);
    },
    [selectedIds, sendOp, updateSelection],
  );

  const addPageGuide = useCallback(
    (orientation: 'horizontal' | 'vertical', position: number) => {
      const current = docRef.current;
      if (!current) return;
      const page = current.pages.find((p) => p.id === current.activePageId);
      if (!page) return;
      const nextGuides = [
        ...(page.guides ?? []),
        { id: createId('guide'), orientation, position: Math.round(position) },
      ];
      sendOp({ type: 'set_page_guides', pageId: page.id, guides: nextGuides });
    },
    [sendOp],
  );

  const removePageGuide = useCallback(
    (guideId: string) => {
      const current = docRef.current;
      if (!current) return;
      const page = current.pages.find((p) => p.id === current.activePageId);
      if (!page) return;
      const nextGuides = (page.guides ?? []).filter((g) => g.id !== guideId);
      sendOp({ type: 'set_page_guides', pageId: page.id, guides: nextGuides });
    },
    [sendOp],
  );

  const renamePage = useCallback(
    (pageId: string, name: string) => {
      sendOp({ type: 'rename_page', pageId, name });
    },
    [sendOp],
  );

  const deletePage = useCallback(
    (pageId: string) => {
      const current = docRef.current;
      if (!current || current.pages.length <= 1) return;
      sendOp({ type: 'delete_page', pageId });
      updateSelection([]);
    },
    [sendOp, updateSelection],
  );

  const alignSelected = useCallback(
    (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
      const current = docRef.current;
      if (!current || selectedIds.length < 2) return;
      const items = selectedIds
        .map((id) => ({ id, node: current.nodes[id], abs: getAbsoluteBounds(current.nodes, id) }))
        .filter(
          (item): item is { id: string; node: DesignNode; abs: NonNullable<ReturnType<typeof getAbsoluteBounds>> } =>
            Boolean(item.node && item.abs && !item.node.locked),
        );
      if (items.length < 2) return;
      const minX = Math.min(...items.map((i) => i.abs.x));
      const maxX = Math.max(...items.map((i) => i.abs.x + i.abs.width));
      const minY = Math.min(...items.map((i) => i.abs.y));
      const maxY = Math.max(...items.map((i) => i.abs.y + i.abs.height));
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;

      const updates = items.map(({ id, node, abs }) => {
        let dx = 0;
        let dy = 0;
        if (mode === 'left') dx = minX - abs.x;
        else if (mode === 'center') dx = midX - (abs.x + abs.width / 2);
        else if (mode === 'right') dx = maxX - (abs.x + abs.width);
        else if (mode === 'top') dy = minY - abs.y;
        else if (mode === 'middle') dy = midY - (abs.y + abs.height / 2);
        else if (mode === 'bottom') dy = maxY - (abs.y + abs.height);
        return {
          nodeId: id,
          patch: { x: Math.round(node.x + dx), y: Math.round(node.y + dy) },
        };
      });
      sendOp({ type: 'batch_update_nodes', updates });
    },
    [selectedIds, sendOp],
  );

  const distributeSelected = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      const current = docRef.current;
      if (!current || selectedIds.length < 3) return;
      const items = selectedIds
        .map((id) => ({ id, node: current.nodes[id], abs: getAbsoluteBounds(current.nodes, id) }))
        .filter(
          (item): item is { id: string; node: DesignNode; abs: NonNullable<ReturnType<typeof getAbsoluteBounds>> } =>
            Boolean(item.node && item.abs && !item.node.locked),
        );
      if (items.length < 3) return;
      items.sort((a, b) => (axis === 'horizontal' ? a.abs.x - b.abs.x : a.abs.y - b.abs.y));
      const first = items[0].abs;
      const last = items[items.length - 1].abs;
      const totalSpan =
        axis === 'horizontal' ? last.x + last.width - first.x : last.y + last.height - first.y;
      const totalSizes = items.reduce(
        (acc, it) => acc + (axis === 'horizontal' ? it.abs.width : it.abs.height),
        0,
      );
      const gap = (totalSpan - totalSizes) / (items.length - 1);

      let cursor = axis === 'horizontal' ? first.x : first.y;
      const updates = items.map(({ id, node, abs }) => {
        const delta = cursor - (axis === 'horizontal' ? abs.x : abs.y);
        cursor += (axis === 'horizontal' ? abs.width : abs.height) + gap;
        return {
          nodeId: id,
          patch:
            axis === 'horizontal'
              ? { x: Math.round(node.x + delta) }
              : { y: Math.round(node.y + delta) },
        };
      });
      sendOp({ type: 'batch_update_nodes', updates });
    },
    [selectedIds, sendOp],
  );

  const tidyUpSelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length < 2) return;
    const items = selectedIds
      .map((id) => ({ id, node: current.nodes[id], abs: getAbsoluteBounds(current.nodes, id) }))
      .filter(
        (item): item is { id: string; node: DesignNode; abs: NonNullable<ReturnType<typeof getAbsoluteBounds>> } =>
          Boolean(item.node && item.abs && !item.node.locked),
      );
    if (items.length < 2) return;
    items.sort((a, b) =>
      Math.abs(a.abs.y - b.abs.y) < 36 ? a.abs.x - b.abs.x : a.abs.y - b.abs.y,
    );
    const cols = items.length >= 4 ? Math.ceil(Math.sqrt(items.length)) : items.length;
    const gap = 24;
    const startX = Math.min(...items.map((i) => i.abs.x));
    const startY = Math.min(...items.map((i) => i.abs.y));
    const updates: Array<{ nodeId: string; patch: Partial<DesignNode> }> = [];
    let rowY = startY;
    for (let rStart = 0; rStart < items.length; rStart += cols) {
      const row = items.slice(rStart, rStart + cols);
      let curX = startX;
      let rowMaxH = 0;
      for (const item of row) {
        const dx = curX - item.abs.x;
        const dy = rowY - item.abs.y;
        updates.push({
          nodeId: item.id,
          patch: { x: Math.round(item.node.x + dx), y: Math.round(item.node.y + dy) },
        });
        curX += item.abs.width + gap;
        rowMaxH = Math.max(rowMaxH, item.abs.height);
      }
      rowY += rowMaxH + gap;
    }
    sendOp({ type: 'batch_update_nodes', updates });
  }, [selectedIds, sendOp]);

  const reparentLayer = useCallback(
    (nodeId: string, newParentId: string | null, index?: number) => {
      const current = docRef.current;
      if (!current || !current.nodes[nodeId]) return;
      if (newParentId === nodeId) return;
      // Guard against cyclic ancestry
      let walker = newParentId;
      while (walker && current.nodes[walker]) {
        if (walker === nodeId) return;
        walker = current.nodes[walker].parentId;
      }
      sendOp({
        type: 'reparent_node',
        pageId: current.activePageId,
        nodeId,
        newParentId,
        index,
      });
    },
    [sendOp],
  );

  const copySelected = useCallback(() => {
    const current = docRef.current;
    if (!current || selectedIds.length === 0) return;
    const groups: DesignNode[][] = [];
    for (const id of selectedIds) {
      const collect = (nid: string, out: DesignNode[]) => {
        const n = current.nodes[nid];
        if (!n) return;
        out.push(structuredClone(n));
        n.children?.forEach((cid) => collect(cid, out));
      };
      const subtree: DesignNode[] = [];
      collect(id, subtree);
      if (subtree.length > 0) groups.push(subtree);
    }
    clipboardRef.current = groups;
  }, [selectedIds]);

  const pasteClipboard = useCallback(() => {
    const current = docRef.current;
    if (!current || clipboardRef.current.length === 0) return;
    const newIds: string[] = [];
    for (const subtree of clipboardRef.current) {
      const idMap = new Map<string, string>();
      for (const n of subtree) {
        idMap.set(n.id, createId(n.type));
      }
      const rootOrig = subtree[0];
      const rootId = idMap.get(rootOrig.id)!;
      const cloned: DesignNode[] = subtree.map((n, idx) => ({
        ...structuredClone(n),
        id: idMap.get(n.id)!,
        parentId: idx === 0 ? n.parentId : (n.parentId ? (idMap.get(n.parentId) ?? rootId) : rootId),
        ...(idx === 0 ? { x: n.x + 24, y: n.y + 24, name: `${n.name} Copy` } : {}),
        ...(n.children ? { children: n.children.map((cid) => idMap.get(cid) ?? cid) } : {}),
      }));
      newIds.push(rootId);
      sendOp({
        type: 'add_subtree',
        pageId: current.activePageId,
        rootId,
        parentId: rootOrig.parentId && current.nodes[rootOrig.parentId] ? rootOrig.parentId : null,
        nodes: cloned,
      });
    }
    updateSelection(newIds);
  }, [sendOp, updateSelection]);

  const saveVersionSnapshot = useCallback(
    (label?: string) => {
      const current = docRef.current;
      if (!current || !projectId) return;
      const snap: VersionSnapshot = {
        id: createId('ver'),
        label: label?.trim() || `Checkpoint v${current.version}`,
        savedAt: new Date().toISOString(),
        document: structuredClone(current),
      };
      setVersionSnapshots((prev) => {
        const next = [snap, ...prev].slice(0, 20);
        try {
          localStorage.setItem(`craftpad_versions_${projectId}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
        return next;
      });
    },
    [projectId],
  );

  const restoreVersionSnapshot = useCallback(
    (snapshotId: string) => {
      const snap = versionSnapshots.find((s) => s.id === snapshotId);
      const current = docRef.current;
      if (!snap || !current) return;
      pushUndoSnapshot(current);
      const restored: DesignDocument = {
        ...structuredClone(snap.document),
        id: current.id,
        version: current.version + 1,
        updatedAt: new Date().toISOString(),
      };
      docRef.current = restored;
      setDoc(restored);
      syncReplacedDocument(restored);
    },
    [pushUndoSnapshot, syncReplacedDocument, versionSnapshots],
  );

  const fitBoundsToViewport = useCallback((nodeIds: string[]) => {
    const current = docRef.current;
    if (!current || nodeIds.length === 0) {
      setZoom(0.65);
      setPan({ x: 80, y: 60 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const id of nodeIds) {
      const box = getAbsoluteBounds(current.nodes, id, true);
      if (!box) continue;
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.width);
      maxY = Math.max(maxY, box.y + box.height);
    }
    if (!Number.isFinite(minX)) {
      setZoom(0.65);
      setPan({ x: 80, y: 60 });
      return;
    }
    const { width, height } = viewportSizeRef.current;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const pad = 72;
    const nextZoom = Math.max(
      0.1,
      Math.min(2, Math.min((width - pad * 2) / bw, (height - pad * 2) / bh)),
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.round(width / 2 - cx * nextZoom),
      y: Math.round(height / 2 - cy * nextZoom),
    });
  }, []);

  const zoomToFit = useCallback(() => {
    const current = docRef.current;
    const page = current?.pages.find((p) => p.id === current.activePageId);
    fitBoundsToViewport(page?.rootIds ?? []);
  }, [fitBoundsToViewport]);

  const zoomToSelection = useCallback(() => {
    if (selectedIds.length > 0) {
      fitBoundsToViewport(selectedIds);
    } else {
      zoomToFit();
    }
  }, [fitBoundsToViewport, selectedIds, zoomToFit]);

  const setViewportSize = useCallback((width: number, height: number) => {
    viewportSizeRef.current = { width, height };
  }, []);

  const updateUserProfile = useCallback(
    (profile: { name: string; color?: string }) => {
      const trimmed = profile.name.trim() || 'Designer';
      localStorage.setItem('craftpad_user_name', trimmed);
      if (profile.color) localStorage.setItem('craftpad_user_color', profile.color);
      setUserProfile((p) => ({
        name: trimmed,
        color: profile.color ?? p.color,
      }));
    },
    [],
  );

  const updateUserName = useCallback(
    (name: string) => updateUserProfile({ name }),
    [updateUserProfile],
  );

  return {
    doc,
    setDoc,
    selectedIds,
    updateSelection,
    tool,
    setTool,
    mode,
    setMode,
    zoom,
    setZoom,
    pan,
    setPan,
    theme,
    setTheme,
    showGrid,
    setShowGrid,
    showRulers,
    setShowRulers,
    snapToGrid,
    setSnapToGrid,
    editingPathNodeId,
    setEditingPathNodeId,
    peers,
    wsStatus,
    userProfile,
    updateUserName,
    updateUserProfile,
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    sendOp,
    sendPresence,
    pushUndoSnapshot,
    syncReplacedDocument,
    undo,
    redo,
    updateNode,
    deleteSelected,
    duplicateSelected,
    createComponentFromSelection,
    instantiateComponent,
    detachSelectedInstance,
    upsertStyle,
    deleteStyle,
    applyStyleToNode,
    createStyleFromNode,
    ensureDefaultThemeCollection,
    setCollectionMode,
    upsertVariable,
    deleteVariable,
    bindNodeVariable,
    updateComponentDef,
    upsertCodeMapping,
    deleteCodeMapping,
    createComponentVariant,
    setInstanceProp,
    swapInstance,
    groupSelected,
    ungroupSelected,
    reorderLayer,
    applyBooleanOp,
    addPageGuide,
    removePageGuide,
    renamePage,
    deletePage,
    alignSelected,
    distributeSelected,
    tidyUpSelected,
    reparentLayer,
    copySelected,
    pasteClipboard,
    versionSnapshots,
    saveVersionSnapshot,
    restoreVersionSnapshot,
    zoomToFit,
    zoomToSelection,
    setViewportSize,
  };
}
