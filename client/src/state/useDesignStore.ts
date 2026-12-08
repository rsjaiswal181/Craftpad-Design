import { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyOperation,
  createId,
  type CollaboratorPresence,
  type CollabClientMessage,
  type CollabServerMessage,
  type DesignDocument,
  type DesignNode,
  type DesignOperation,
} from '@craftpad/shared';
import { apiFetch } from '../api.js';
import { computeAutoLayoutPatches } from '../engine/geometry.js';

export type ActiveTool =
  | 'select'
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'text'
  | 'path'
  | 'hand'
  | 'comment';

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
  const [peers, setPeers] = useState<CollaboratorPresence[]>([]);
  const [wsStatus, setWsStatus] = useState<'disconnected' | 'connecting' | 'connected'>(
    'disconnected',
  );
  const [userProfile, setUserProfile] = useState(randomUserProfile);

  const undoStackRef = useRef<DesignDocument[]>([]);
  const redoStackRef = useRef<DesignDocument[]>([]);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string | null>(null);
  const docRef = useRef<DesignDocument | null>(null);
  const pendingOpIdsRef = useRef<Set<string>>(new Set());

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
    undoStackRef.current = [];
    redoStackRef.current = [];
    syncHistoryFlags();
    setWsStatus('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.addEventListener('open', () => {
      if (disposed) return;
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
        setDoc(msg.document);
        setPeers(msg.peers.filter((p) => p.clientId !== msg.clientId));
      } else if (msg.type === 'presence_update') {
        setPeers(msg.peers.filter((p) => p.clientId !== clientIdRef.current));
      } else if (msg.type === 'op_applied') {
        if (pendingOpIdsRef.current.has(msg.opId)) {
          pendingOpIdsRef.current.delete(msg.opId);
          return;
        }
        setDoc((prev) => (prev ? applyOperation(prev, msg.op) : prev));
      }
    });

    ws.addEventListener('close', () => {
      if (!disposed) setWsStatus('disconnected');
    });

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
      ws.close();
      wsRef.current = null;
    };
  }, [projectId, authenticated, userProfile.color, userProfile.name, syncHistoryFlags]);

  const sendOp = useCallback(
    (op: DesignOperation, recordHistory = true) => {
      const current = docRef.current;
      if (!current) return;

      if (recordHistory) {
        undoStackRef.current.push(structuredClone(current));
        if (undoStackRef.current.length > 80) undoStackRef.current.shift();
        redoStackRef.current = [];
        syncHistoryFlags();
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

  const undo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    const current = docRef.current;
    if (!prev || !current) return;
    redoStackRef.current.push(structuredClone(current));
    setDoc(prev);
    syncHistoryFlags();
    apiFetch(`/api/projects/${current.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prev),
    }).catch(() => undefined);
  }, [syncHistoryFlags]);

  const redo = useCallback(() => {
    const next = redoStackRef.current.pop();
    const current = docRef.current;
    if (!next || !current) return;
    undoStackRef.current.push(structuredClone(current));
    setDoc(next);
    syncHistoryFlags();
    apiFetch(`/api/projects/${current.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    }).catch(() => undefined);
  }, [syncHistoryFlags]);

  const updateNode = useCallback(
    (nodeId: string, patch: Partial<DesignNode>, recordHistory = true) => {
      const current = docRef.current;
      if (!current) return;
      sendOp({ type: 'update_node', nodeId, patch }, recordHistory);
      const target = current.nodes[nodeId];
      const layoutParentId = target?.parentId ?? (target?.layoutMode ? target.id : null);
      if (layoutParentId && current.nodes[layoutParentId]?.layoutMode && current.nodes[layoutParentId].layoutMode !== 'none') {
        const tempDoc = applyOperation(current, { type: 'update_node', nodeId, patch });
        const patches = computeAutoLayoutPatches(tempDoc.nodes, layoutParentId);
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

      const instId = createId('inst');
      const instanceNode: DesignNode = {
        ...structuredClone(master),
        id: instId,
        type: 'instance',
        name: comp.name,
        parentId: null,
        componentId: comp.id,
        x: Math.round((-pan.x + 280) / zoom),
        y: Math.round((-pan.y + 180) / zoom),
        children: undefined,
        characters:
          master.children
            ?.map((cid) => current.nodes[cid]?.characters)
            .find((txt) => Boolean(txt)) ?? master.characters,
      };
      sendOp({ type: 'add_node', pageId: current.activePageId, node: instanceNode });
      updateSelection([instId]);
      setTool('select');
    },
    [pan.x, pan.y, sendOp, updateSelection, zoom],
  );

  const zoomToFit = useCallback(() => {
    setZoom(0.65);
    setPan({ x: 80, y: 60 });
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
    peers,
    wsStatus,
    userProfile,
    updateUserName,
    updateUserProfile,
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    sendOp,
    sendPresence,
    undo,
    redo,
    updateNode,
    deleteSelected,
    duplicateSelected,
    createComponentFromSelection,
    instantiateComponent,
    zoomToFit,
  };
}
