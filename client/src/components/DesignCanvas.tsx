import { useEffect, useRef, useState } from 'react';
import {
  createId,
  type CollaboratorPresence,
  type DesignComment,
  type DesignDocument,
  type DesignNode,
  type DesignOperation,
} from '@craftpad/shared';
import {
  computeSnapGuides,
  getAbsoluteBounds,
  hitTestPage,
  hitTestResizeHandle,
  screenToWorld,
  type HandleName,
  type SnapGuide,
  type WorldBox,
} from '../engine/geometry.js';
import { renderDesignCanvas } from '../engine/renderer.js';
import type { ActiveTool, InspectorMode } from '../state/useDesignStore.js';

interface DesignCanvasProps {
  doc: DesignDocument;
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  tool: ActiveTool;
  setTool: (t: ActiveTool) => void;
  mode: InspectorMode;
  theme?: 'dark' | 'light';
  zoom: number;
  setZoom: (z: number | ((prev: number) => number)) => void;
  pan: { x: number; y: number };
  setPan: (p: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => void;
  onSendOp: (op: DesignOperation, recordHistory?: boolean) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>, recordHistory?: boolean) => void;
  onSendPresence: (cursor: { x: number; y: number } | null, selection: string[]) => void;
  peers: CollaboratorPresence[];
  userProfile: { name: string; color: string };
}

type InteractionState =
  | { kind: 'idle' }
  | { kind: 'panning'; startX: number; startY: number; origPanX: number; origPanY: number }
  | {
      kind: 'moving';
      startWx: number;
      startWy: number;
      origins: Record<string, { x: number; y: number; abs: WorldBox }>;
    }
  | {
      kind: 'resizing';
      nodeId: string;
      handle: HandleName;
      startWx: number;
      startWy: number;
      origLocal: { x: number; y: number; width: number; height: number };
    }
  | { kind: 'marquee'; startWx: number; startWy: number; currentWx: number; currentWy: number }
  | { kind: 'creating'; nodeId: string; startWx: number; startWy: number }
  | { kind: 'placing_text'; nodeId: string };

export function DesignCanvas(props: DesignCanvasProps) {
  const {
    doc,
    selectedIds,
    onSelect,
    tool,
    setTool,
    mode,
    theme,
    zoom,
    setZoom,
    pan,
    setPan,
    onSendOp,
    onUpdateNode,
    onSendPresence,
    peers,
    userProfile,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interactionRef = useRef<InteractionState>({ kind: 'idle' });
  const spaceDownRef = useRef(false);
  const lastPresenceRef = useRef(0);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<WorldBox | null>(null);
  const [draftPathPoints, setDraftPathPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [draftCommentPos, setDraftCommentPos] = useState<{ x: number; y: number } | null>(null);
  const [draftCommentText, setDraftCommentText] = useState('');
  const [activeComment, setActiveComment] = useState<DesignComment | null>(null);
  const inlineTextRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingTextId) {
      requestAnimationFrame(() => inlineTextRef.current?.focus());
    }
  }, [editingTextId]);

  // Keyboard shortcuts for Space panning and finishing pen paths
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spaceDownRef.current = true;
      }
      if (e.key === 'Enter' && draftPathPoints.length >= 2) {
        finishDraftPath();
      }
      if (e.key === 'Escape') {
        setDraftPathPoints([]);
        setDraftCommentPos(null);
        setActiveComment(null);
        setEditingTextId(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDownRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const finishDraftPath = () => {
    if (draftPathPoints.length < 2) {
      setDraftPathPoints([]);
      return;
    }
    const minX = Math.min(...draftPathPoints.map((p) => p.x));
    const minY = Math.min(...draftPathPoints.map((p) => p.y));
    const maxX = Math.max(...draftPathPoints.map((p) => p.x));
    const maxY = Math.max(...draftPathPoints.map((p) => p.y));
    const id = createId('path');
    onSendOp({
      type: 'add_node',
      pageId: doc.activePageId,
      node: {
        id,
        type: 'path',
        name: 'Vector Path',
        parentId: null,
        x: minX,
        y: minY,
        width: Math.max(10, maxX - minX),
        height: Math.max(10, maxY - minY),
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [],
        strokes: [{ color: '#38bdf8', width: 3, opacity: 1, visible: true }],
        effects: [],
        points: draftPathPoints.map((p) => ({ x: p.x - minX, y: p.y - minY })),
        closed: false,
      },
    });
    setDraftPathPoints([]);
    onSelect([id]);
    setTool('select');
  };

  // Resize & render loop
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      renderDesignCanvas(ctx, {
        doc,
        pageId: doc.activePageId,
        selectedIds,
        hoveredId,
        pan,
        zoom,
        width: w,
        height: h,
        dpr,
        theme,
        mode,
        snapGuides,
        marqueeBox,
        draftPathPoints,
        peers,
      });
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [
    doc,
    selectedIds,
    hoveredId,
    pan,
    zoom,
    mode,
    theme,
    snapGuides,
    marqueeBox,
    draftPathPoints,
    peers,
  ]);

  const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const world = screenToWorld(sx, sy, pan, zoom);
    return { sx, sy, wx: world.x, wy: world.y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sx, sy, wx, wy } = getPointerCoords(e);
    setActiveComment(null);

    if (tool === 'hand' || spaceDownRef.current || e.button === 1) {
      interactionRef.current = {
        kind: 'panning',
        startX: sx,
        startY: sy,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      return;
    }

    if (tool === 'comment') {
      setDraftCommentPos({ x: Math.round(wx), y: Math.round(wy) });
      setDraftCommentText('');
      return;
    }

    // Check existing comment pins
    const hitPin = doc.comments.find(
      (c) => c.pageId === doc.activePageId && !c.resolved && Math.hypot(wx - c.x, wy - c.y) <= 14 / zoom,
    );
    if (hitPin) {
      setActiveComment(hitPin);
      return;
    }

    if (tool === 'path') {
      setDraftPathPoints((prev) => [...prev, { x: Math.round(wx), y: Math.round(wy) }]);
      return;
    }

    if (tool === 'text') {
      const parentId = hitTestFrameContainer(doc, wx, wy);
      const parentAbs = parentId ? getAbsoluteBounds(doc.nodes, parentId) : null;
      const id = createId('text');
      onSendOp({
        type: 'add_node',
        pageId: doc.activePageId,
        node: {
          id,
          type: 'text',
          name: 'Text',
          parentId,
          x: Math.round(parentAbs ? wx - parentAbs.x : wx),
          y: Math.round(parentAbs ? wy - parentAbs.y : wy),
          width: 240,
          height: 44,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          fills: [{ type: 'solid', color: parentId ? '#0f172a' : '#f8fafc', opacity: 1, visible: true }],
          strokes: [],
          effects: [],
          characters: 'Type something',
          fontSize: 22,
          fontWeight: 600,
        },
      });
      onSelect([id]);
      interactionRef.current = { kind: 'placing_text', nodeId: id };
      setTool('select');
      return;
    }

    if (tool === 'frame' || tool === 'rect' || tool === 'ellipse' || tool === 'line') {
      const parentId = tool === 'frame' ? null : hitTestFrameContainer(doc, wx, wy);
      const parentAbs = parentId ? getAbsoluteBounds(doc.nodes, parentId) : null;
      const id = createId(tool);
      const localX = Math.round(parentAbs ? wx - parentAbs.x : wx);
      const localY = Math.round(parentAbs ? wy - parentAbs.y : wy);

      onSendOp({
        type: 'add_node',
        pageId: doc.activePageId,
        node: {
          id,
          type: tool,
          name:
            tool === 'frame'
              ? 'Frame'
              : tool === 'rect'
                ? 'Rectangle'
                : tool === 'ellipse'
                  ? 'Ellipse'
                  : 'Line',
          parentId,
          x: localX,
          y: localY,
          width: 4,
          height: 4,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          clipsContent: tool === 'frame',
          cornerRadius: tool === 'rect' ? 8 : tool === 'frame' ? 12 : 0,
          fills:
            tool === 'line'
              ? []
              : [
                  {
                    type: 'solid',
                    color: tool === 'frame' ? '#ffffff' : '#6366f1',
                    opacity: 1,
                    visible: true,
                  },
                ],
          strokes: tool === 'line' ? [{ color: '#94a3b8', width: 2, opacity: 1, visible: true }] : [],
          effects: [],
          children: tool === 'frame' ? [] : undefined,
        },
      });

      interactionRef.current = {
        kind: 'creating',
        nodeId: id,
        startWx: wx,
        startWy: wy,
      };
      onSelect([id]);
      return;
    }

    // Select tool: check resize handles on single selected node
    if (selectedIds.length === 1) {
      const target = doc.nodes[selectedIds[0]];
      const abs = getAbsoluteBounds(doc.nodes, selectedIds[0]);
      if (target && abs && !target.locked) {
        const handle = hitTestResizeHandle(abs, wx, wy, zoom);
        if (handle) {
          interactionRef.current = {
            kind: 'resizing',
            nodeId: target.id,
            handle,
            startWx: wx,
            startWy: wy,
            origLocal: {
              x: target.x,
              y: target.y,
              width: target.width,
              height: target.height,
            },
          };
          return;
        }
      }
    }

    const hitId = hitTestPage(doc, doc.activePageId, wx, wy);
    if (hitId) {
      const nextSelected = e.shiftKey
        ? selectedIds.includes(hitId)
          ? selectedIds
          : [...selectedIds, hitId]
        : selectedIds.includes(hitId)
          ? selectedIds
          : [hitId];
      onSelect(nextSelected);

      const origins: Record<string, { x: number; y: number; abs: WorldBox }> = {};
      for (const sid of nextSelected) {
        const n = doc.nodes[sid];
        const abs = getAbsoluteBounds(doc.nodes, sid);
        if (n && abs && !n.locked) {
          origins[sid] = { x: n.x, y: n.y, abs };
        }
      }
      if (Object.keys(origins).length > 0) {
        interactionRef.current = {
          kind: 'moving',
          startWx: wx,
          startWy: wy,
          origins,
        };
      }
    } else {
      onSelect([]);
      interactionRef.current = {
        kind: 'marquee',
        startWx: wx,
        startWy: wy,
        currentWx: wx,
        currentWy: wy,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy, wx, wy } = getPointerCoords(e);

    const now = Date.now();
    if (now - lastPresenceRef.current > 45) {
      lastPresenceRef.current = now;
      onSendPresence({ x: Math.round(wx), y: Math.round(wy) }, selectedIds);
    }

    const state = interactionRef.current;
    if (state.kind === 'idle') {
      const hitId = hitTestPage(doc, doc.activePageId, wx, wy);
      if (hitId !== hoveredId) setHoveredId(hitId);
      return;
    }

    if (state.kind === 'panning') {
      setPan({
        x: state.origPanX + (sx - state.startX),
        y: state.origPanY + (sy - state.startY),
      });
      return;
    }

    if (state.kind === 'placing_text') {
      setEditingTextId(state.nodeId);
      return;
    }

    if (state.kind === 'creating') {
      const node = doc.nodes[state.nodeId];
      if (!node) return;
      const parentAbs = node.parentId ? getAbsoluteBounds(doc.nodes, node.parentId) : null;
      const ox = parentAbs ? parentAbs.x : 0;
      const oy = parentAbs ? parentAbs.y : 0;
      if (node.type === 'line') {
        onUpdateNode(
          node.id,
          {
            width: Math.round(wx - state.startWx),
            height: Math.round(wy - state.startWy),
          },
          false,
        );
      } else {
        const minX = Math.min(state.startWx, wx);
        const minY = Math.min(state.startWy, wy);
        onUpdateNode(
          node.id,
          {
            x: Math.round(minX - ox),
            y: Math.round(minY - oy),
            width: Math.max(8, Math.round(Math.abs(wx - state.startWx))),
            height: Math.max(8, Math.round(Math.abs(wy - state.startWy))),
          },
          false,
        );
      }
      return;
    }

    if (state.kind === 'moving') {
      let dx = wx - state.startWx;
      let dy = wy - state.startWy;

      const entries = Object.entries(state.origins);
      if (entries.length === 1) {
        const [movingId, origin] = entries[0];
        const movingBox: WorldBox = {
          x: origin.abs.x + dx,
          y: origin.abs.y + dy,
          width: origin.abs.width,
          height: origin.abs.height,
        };
        const page = doc.pages.find((p) => p.id === doc.activePageId);
        const siblingIds =
          doc.nodes[movingId]?.parentId && doc.nodes[doc.nodes[movingId].parentId!]?.children
            ? doc.nodes[doc.nodes[movingId].parentId!].children!
            : page?.rootIds ?? [];
        const siblings = siblingIds
          .filter((id) => id !== movingId)
          .map((id) => getAbsoluteBounds(doc.nodes, id))
          .filter((b): b is WorldBox => Boolean(b));

        const snapped = computeSnapGuides(movingBox, siblings, 6 / zoom);
        dx += snapped.dx;
        dy += snapped.dy;
        setSnapGuides(snapped.guides);
      }

      onSendOp(
        {
          type: 'batch_update_nodes',
          updates: entries.map(([nodeId, origin]) => ({
            nodeId,
            patch: {
              x: Math.round(origin.x + dx),
              y: Math.round(origin.y + dy),
            },
          })),
        },
        false,
      );
      return;
    }

    if (state.kind === 'resizing') {
      const dx = wx - state.startWx;
      const dy = wy - state.startWy;
      const o = state.origLocal;
      let { x, y, width, height } = o;

      if (state.handle.includes('e')) width = Math.max(8, o.width + dx);
      if (state.handle.includes('s')) height = Math.max(8, o.height + dy);
      if (state.handle.includes('w')) {
        const nextW = Math.max(8, o.width - dx);
        x = o.x + (o.width - nextW);
        width = nextW;
      }
      if (state.handle.includes('n')) {
        const nextH = Math.max(8, o.height - dy);
        y = o.y + (o.height - nextH);
        height = nextH;
      }

      onUpdateNode(
        state.nodeId,
        {
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(width),
          height: Math.round(height),
        },
        false,
      );
      return;
    }

    if (state.kind === 'marquee') {
      const box: WorldBox = {
        x: Math.min(state.startWx, wx),
        y: Math.min(state.startWy, wy),
        width: Math.abs(wx - state.startWx),
        height: Math.abs(wy - state.startWy),
      };
      setMarqueeBox(box);
    }
  };

  const handlePointerUp = () => {
    const state = interactionRef.current;
    interactionRef.current = { kind: 'idle' };
    setSnapGuides([]);

    if (state.kind === 'placing_text') {
      setEditingTextId(state.nodeId);
      return;
    }

    if (state.kind === 'creating') {
      const node = doc.nodes[state.nodeId];
      if (node && node.width <= 8 && node.height <= 8 && node.type !== 'line') {
        onUpdateNode(node.id, {
          width: node.type === 'frame' ? 393 : 160,
          height: node.type === 'frame' ? 852 : 120,
        });
      }
      setTool('select');
    }

    if (state.kind === 'marquee' && marqueeBox) {
      const page = doc.pages.find((p) => p.id === doc.activePageId);
      const matched: string[] = [];
      for (const rid of page?.rootIds ?? []) {
        const abs = getAbsoluteBounds(doc.nodes, rid);
        if (
          abs &&
          abs.x < marqueeBox.x + marqueeBox.width &&
          abs.x + abs.width > marqueeBox.x &&
          abs.y < marqueeBox.y + marqueeBox.height &&
          abs.y + abs.height > marqueeBox.y
        ) {
          matched.push(rid);
        }
      }
      onSelect(matched);
      setMarqueeBox(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === 'path') {
      finishDraftPath();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, pan, zoom);
    const hitId = hitTestPage(doc, doc.activePageId, world.x, world.y);
    if (hitId && doc.nodes[hitId]?.type === 'text') {
      setEditingTextId(hitId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZoom = Math.max(0.1, Math.min(8, zoom * factor));
      const scaleChange = nextZoom / zoom;
      setPan((p) => ({
        x: sx - (sx - p.x) * scaleChange,
        y: sy - (sy - p.y) * scaleChange,
      }));
      setZoom(nextZoom);
    } else {
      setPan((p) => ({
        x: p.x - e.deltaX,
        y: p.y - e.deltaY,
      }));
    }
  };

  const editingNode = editingTextId ? doc.nodes[editingTextId] : null;
  const editingBounds = editingTextId ? getAbsoluteBounds(doc.nodes, editingTextId) : null;
  const activePage = doc.pages.find((p) => p.id === doc.activePageId);
  const isPageEmpty = Boolean(activePage && activePage.rootIds.length === 0);

  const createQuickFrame = (name: string, width: number, height: number) => {
    const id = createId('frame');
    onSendOp({
      type: 'add_node',
      pageId: doc.activePageId,
      node: {
        id,
        type: 'frame',
        name,
        parentId: null,
        x: 120,
        y: 80,
        width,
        height,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipsContent: true,
        cornerRadius: 10,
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
    });
    onSelect([id]);
    setTool('select');
  };

  return (
    <main ref={containerRef} className="canvas-stage" aria-label="Design Canvas">
      <canvas
        ref={canvasRef}
        className="design-canvas"
        style={{
          cursor:
            tool === 'hand' || spaceDownRef.current
              ? 'grab'
              : tool === 'select'
                ? 'default'
                : 'crosshair',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
      />

      {editingNode && editingBounds && (
        <textarea
          ref={inlineTextRef}
          autoFocus
          aria-label="Edit text node"
          value={editingNode.characters ?? ''}
          onChange={(e) => onUpdateNode(editingNode.id, { characters: e.target.value })}
          onBlur={() => setEditingTextId(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
              setEditingTextId(null);
            }
          }}
          style={{
            position: 'absolute',
            left: editingBounds.x * zoom + pan.x,
            top: editingBounds.y * zoom + pan.y,
            width: Math.max(120, editingBounds.width * zoom),
            height: Math.max(44, editingBounds.height * zoom),
            fontSize: (editingNode.fontSize ?? 16) * zoom,
            fontWeight: editingNode.fontWeight ?? 400,
            background: 'var(--bg-panel)',
            color: 'var(--text-primary)',
            border: '2px solid var(--accent)',
            borderRadius: 6,
            padding: 4,
            resize: 'both',
          }}
        />
      )}

      {draftCommentPos && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draftCommentText.trim()) return;
            onSendOp({
              type: 'add_comment',
              comment: {
                id: createId('cmt'),
                pageId: doc.activePageId,
                x: draftCommentPos.x,
                y: draftCommentPos.y,
                author: userProfile.name,
                color: userProfile.color,
                text: draftCommentText.trim(),
                createdAt: new Date().toISOString(),
                resolved: false,
              },
            });
            setDraftCommentPos(null);
            setDraftCommentText('');
            setTool('select');
          }}
          style={{
            position: 'absolute',
            left: draftCommentPos.x * zoom + pan.x,
            top: draftCommentPos.y * zoom + pan.y,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            width: 240,
            boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
          }}
        >
          <label className="field-label">
            Add Comment
            <input
              autoFocus
              className="field-input"
              value={draftCommentText}
              onChange={(e) => setDraftCommentText(e.target.value)}
              placeholder="Leave feedback on canvas…"
            />
          </label>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button type="button" className="secondary-btn" onClick={() => setDraftCommentPos(null)}>
              Cancel
            </button>
            <button type="submit" className="primary-btn">
              Post
            </button>
          </div>
        </form>
      )}

      {activeComment && (
        <div
          style={{
            position: 'absolute',
            left: activeComment.x * zoom + pan.x + 18,
            top: activeComment.y * zoom + pan.y - 12,
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 12,
            width: 240,
            boxShadow: '0 12px 32px rgba(0,0,0,0.4)',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{activeComment.author}</div>
          <p style={{ fontSize: 12, margin: '0 0 10px', color: 'var(--text-secondary)' }}>
            {activeComment.text}
          </p>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                onSendOp({ type: 'toggle_comment_resolved', commentId: activeComment.id });
                setActiveComment(null);
              }}
            >
              Resolve
            </button>
            <button type="button" className="icon-btn" onClick={() => setActiveComment(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {isPageEmpty && tool === 'select' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              pointerEvents: 'auto',
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-strong)',
              borderRadius: 12,
              padding: '18px 22px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
              boxShadow: '0 16px 40px rgba(0,0,0,0.35)',
              maxInlineSize: 420,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
              {activePage?.name ?? 'Page'} is ready for your design
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Add a starter artboard or select Frame (`F`), Rectangle (`R`), Ellipse (`O`), Pen (`P`), or Text (`T`) from the top toolbar.
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="primary-btn"
                onClick={() => createQuickFrame('Desktop 1440', 1440, 900)}
              >
                + Desktop 1440 Frame
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => createQuickFrame('iPhone 16', 393, 852)}
              >
                + Mobile Frame
              </button>
              <button type="button" className="secondary-btn" onClick={() => setTool('rect')}>
                Draw Shape (R)
              </button>
            </div>
          </div>
        </div>
      )}

      {tool === 'path' && (
        <div
          style={{
            position: 'absolute',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 999,
            padding: '6px 14px',
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span>Click points to draw path · Double-click or press Enter to finish</span>
          {draftPathPoints.length >= 2 && (
            <button type="button" className="primary-btn" onClick={finishDraftPath}>
              Finish Path
            </button>
          )}
        </div>
      )}
    </main>
  );
}

function hitTestFrameContainer(doc: DesignDocument, wx: number, wy: number): string | null {
  const page = doc.pages.find((p) => p.id === doc.activePageId);
  if (!page) return null;
  for (let i = page.rootIds.length - 1; i >= 0; i--) {
    const id = page.rootIds[i];
    const node = doc.nodes[id];
    if (
      node &&
      (node.type === 'frame' || node.type === 'component') &&
      node.visible &&
      wx >= node.x &&
      wx <= node.x + node.width &&
      wy >= node.y &&
      wy <= node.y + node.height
    ) {
      return id;
    }
  }
  return null;
}
