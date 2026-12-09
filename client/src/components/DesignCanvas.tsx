import { useEffect, useRef, useState } from 'react';
import {
  createId,
  type CollaboratorPresence,
  type DesignComment,
  type DesignDocument,
  type DesignNode,
  type DesignOperation,
  type PathPoint,
} from '@craftpad/shared';
import {
  computeResizeSnap,
  computeSnapGuides,
  getAbsoluteBounds,
  hitTestPage,
  hitTestResizeHandle,
  hitTestRotationHandle,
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
  showGrid?: boolean;
  showRulers?: boolean;
  snapToGrid?: boolean;
  editingPathNodeId?: string | null;
  setEditingPathNodeId?: (id: string | null) => void;
  focusNodeId?: string | null;
  onExitFocus?: () => void;
  onHoverNodeChange?: (nodeId: string | null) => void;
  onAddGuide?: (orientation: 'horizontal' | 'vertical', position: number) => void;
  zoom: number;
  setZoom: (z: number | ((prev: number) => number)) => void;
  pan: { x: number; y: number };
  setPan: (p: { x: number; y: number } | ((prev: { x: number; y: number }) => { x: number; y: number })) => void;
  onSendOp: (op: DesignOperation, recordHistory?: boolean) => void;
  onUpdateNode: (nodeId: string, patch: Partial<DesignNode>, recordHistory?: boolean) => void;
  onPushUndoSnapshot: (doc: DesignDocument) => void;
  onCopy?: () => void;
  onPaste?: () => void;
  onDuplicate?: () => void;
  onGroup?: () => void;
  onUngroup?: () => void;
  onDelete?: () => void;
  onReorderLayer?: (nodeId: string, dir: 'up' | 'down') => void;
  onViewportResize?: (width: number, height: number) => void;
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
      kind: 'rotating';
      nodeId: string;
      cx: number;
      cy: number;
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
  | { kind: 'pen_handle'; pointIndex: number }
  | {
      kind: 'edit_vertex';
      nodeId: string;
      pointIndex: number;
      target: 'anchor' | 'cp1' | 'cp2';
      startWx: number;
      startWy: number;
      origPoint: PathPoint;
    }
  | { kind: 'drawing_pencil'; points: PathPoint[] }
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
    showGrid,
    showRulers,
    snapToGrid,
    editingPathNodeId,
    setEditingPathNodeId,
    onAddGuide,
    zoom,
    setZoom,
    pan,
    setPan,
    onSendOp,
    onUpdateNode,
    onPushUndoSnapshot,
    onViewportResize,
    onSendPresence,
    peers,
    userProfile,
  } = props;

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interactionRef = useRef<InteractionState>({ kind: 'idle' });
  const dragStartDocRef = useRef<DesignDocument | null>(null);
  const didTransformRef = useRef(false);
  const spaceDownRef = useRef(false);
  const lastPresenceRef = useRef(0);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [marqueeBox, setMarqueeBox] = useState<WorldBox | null>(null);
  const [draftPathPoints, setDraftPathPoints] = useState<PathPoint[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [draftCommentPos, setDraftCommentPos] = useState<{ x: number; y: number } | null>(null);
  const [draftCommentText, setDraftCommentText] = useState('');
  const [activeComment, setActiveComment] = useState<DesignComment | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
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
        setEditingPathNodeId?.(null);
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

  const finishDraftPath = (closePath = false) => {
    if (draftPathPoints.length < 2) {
      setDraftPathPoints([]);
      return;
    }
    const allX = draftPathPoints.flatMap((p) =>
      [p.x, p.cp1x, p.cp2x].filter((v): v is number => typeof v === 'number'),
    );
    const allY = draftPathPoints.flatMap((p) =>
      [p.y, p.cp1y, p.cp2y].filter((v): v is number => typeof v === 'number'),
    );
    const minX = Math.min(...allX);
    const minY = Math.min(...allY);
    const maxX = Math.max(...allX);
    const maxY = Math.max(...allY);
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
        fills: closePath ? [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }] : [],
        strokes: [{ color: '#38bdf8', width: 3, opacity: 1, visible: true }],
        effects: [],
        points: draftPathPoints.map((p) => ({
          x: p.x - minX,
          y: p.y - minY,
          ...(p.cp1x !== undefined && p.cp1y !== undefined
            ? { cp1x: p.cp1x - minX, cp1y: p.cp1y - minY }
            : {}),
          ...(p.cp2x !== undefined && p.cp2y !== undefined
            ? { cp2x: p.cp2x - minX, cp2y: p.cp2y - minY }
            : {}),
        })),
        closed: closePath,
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
      onViewportResize?.(w, h);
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
        showGrid,
        showRulers,
        onImageLoad: draw,
        mode,
        snapGuides,
        marqueeBox,
        draftPathPoints,
        editingPathNodeId,
        focusNodeId: props.focusNodeId,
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
    showGrid,
    showRulers,
    snapToGrid,
    editingPathNodeId,
    props.focusNodeId,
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
    setContextMenu(null);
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

    // Read-only selection lock in Dev Mode (prevents accidental design mutation)
    if (mode === 'inspect') {
      const hitId = hitTestPage(doc, doc.activePageId, wx, wy);
      if (hitId) {
        onSelect(
          e.shiftKey
            ? selectedIds.includes(hitId)
              ? selectedIds
              : [...selectedIds, hitId]
            : [hitId],
        );
      } else {
        onSelect([]);
      }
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

    if (showRulers && onAddGuide) {
      if (sy <= 20 && sx > 20) {
        onAddGuide('horizontal', wy);
        return;
      }
      if (sx <= 20 && sy > 20) {
        onAddGuide('vertical', wx);
        return;
      }
    }

    if (tool === 'path') {
      if (
        draftPathPoints.length >= 3 &&
        Math.hypot(wx - draftPathPoints[0].x, wy - draftPathPoints[0].y) <= 10 / zoom
      ) {
        finishDraftPath(true);
        return;
      }
      const nextIndex = draftPathPoints.length;
      setDraftPathPoints((prev) => [...prev, { x: Math.round(wx), y: Math.round(wy) }]);
      interactionRef.current = { kind: 'pen_handle', pointIndex: nextIndex };
      return;
    }

    if (tool === 'pencil') {
      const pts = [{ x: Math.round(wx), y: Math.round(wy) }];
      setDraftPathPoints(pts);
      interactionRef.current = { kind: 'drawing_pencil', points: pts };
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

    if (
      tool === 'frame' ||
      tool === 'section' ||
      tool === 'rect' ||
      tool === 'ellipse' ||
      tool === 'line' ||
      tool === 'arrow' ||
      tool === 'polygon' ||
      tool === 'star'
    ) {
      const parentId =
        tool === 'frame' || tool === 'section' ? null : hitTestFrameContainer(doc, wx, wy);
      const parentAbs = parentId ? getAbsoluteBounds(doc.nodes, parentId) : null;
      const id = createId(tool);
      const localX = Math.round(parentAbs ? wx - parentAbs.x : wx);
      const localY = Math.round(parentAbs ? wy - parentAbs.y : wy);
      const labelMap: Record<string, string> = {
        frame: 'Frame',
        section: 'Section',
        rect: 'Rectangle',
        ellipse: 'Ellipse',
        line: 'Line',
        arrow: 'Arrow',
        polygon: 'Polygon',
        star: 'Star',
      };

      onSendOp({
        type: 'add_node',
        pageId: doc.activePageId,
        node: {
          id,
          type: tool,
          name: labelMap[tool] ?? 'Shape',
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
          cornerRadius: tool === 'rect' ? 8 : tool === 'frame' ? 12 : tool === 'section' ? 10 : 0,
          ...(tool === 'polygon' ? { sides: 3 } : {}),
          ...(tool === 'star' ? { sides: 5, innerRadiusRatio: 0.45 } : {}),
          fills:
            tool === 'line' || tool === 'arrow'
              ? []
              : [
                  {
                    type: 'solid',
                    color:
                      tool === 'frame'
                        ? '#ffffff'
                        : tool === 'section'
                          ? 'rgba(100, 116, 139, 0.14)'
                          : tool === 'star'
                            ? '#f59e0b'
                            : '#6366f1',
                    opacity: 1,
                    visible: true,
                  },
                ],
          strokes:
            tool === 'line' || tool === 'arrow'
              ? [{ color: '#94a3b8', width: 2, opacity: 1, visible: true }]
              : tool === 'section'
                ? [{ color: '#64748b', width: 1.5, opacity: 1, visible: true }]
                : [],
          effects: [],
          children: tool === 'frame' || tool === 'section' ? [] : undefined,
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

    // Vector vertex / Bézier handle editing mode
    if (editingPathNodeId && doc.nodes[editingPathNodeId]?.points) {
      const pNode = doc.nodes[editingPathNodeId];
      const pb = getAbsoluteBounds(doc.nodes, editingPathNodeId);
      if (pNode && pb && pNode.points) {
        const threshold = 9 / zoom;
        for (let i = 0; i < pNode.points.length; i++) {
          const pt = pNode.points[i];
          if (
            pt.cp1x !== undefined &&
            pt.cp1y !== undefined &&
            Math.hypot(wx - (pb.x + pt.cp1x), wy - (pb.y + pt.cp1y)) <= threshold
          ) {
            dragStartDocRef.current = doc;
            didTransformRef.current = false;
            interactionRef.current = {
              kind: 'edit_vertex',
              nodeId: pNode.id,
              pointIndex: i,
              target: 'cp1',
              startWx: wx,
              startWy: wy,
              origPoint: { ...pt },
            };
            return;
          }
          if (
            pt.cp2x !== undefined &&
            pt.cp2y !== undefined &&
            Math.hypot(wx - (pb.x + pt.cp2x), wy - (pb.y + pt.cp2y)) <= threshold
          ) {
            dragStartDocRef.current = doc;
            didTransformRef.current = false;
            interactionRef.current = {
              kind: 'edit_vertex',
              nodeId: pNode.id,
              pointIndex: i,
              target: 'cp2',
              startWx: wx,
              startWy: wy,
              origPoint: { ...pt },
            };
            return;
          }
          if (Math.hypot(wx - (pb.x + pt.x), wy - (pb.y + pt.y)) <= threshold) {
            dragStartDocRef.current = doc;
            didTransformRef.current = false;
            interactionRef.current = {
              kind: 'edit_vertex',
              nodeId: pNode.id,
              pointIndex: i,
              target: 'anchor',
              startWx: wx,
              startWy: wy,
              origPoint: { ...pt },
            };
            return;
          }
        }
      }
      setEditingPathNodeId?.(null);
    }

    // Select tool: check rotation handle & resize handles on single selected node
    if (selectedIds.length === 1) {
      const target = doc.nodes[selectedIds[0]];
      const abs = getAbsoluteBounds(doc.nodes, selectedIds[0]);
      if (target && abs && !target.locked) {
        if (hitTestRotationHandle(abs, wx, wy, zoom)) {
          dragStartDocRef.current = doc;
          didTransformRef.current = false;
          interactionRef.current = {
            kind: 'rotating',
            nodeId: target.id,
            cx: abs.x + abs.width / 2,
            cy: abs.y + abs.height / 2,
          };
          return;
        }
        const handle = hitTestResizeHandle(abs, wx, wy, zoom);
        if (handle) {
          dragStartDocRef.current = doc;
          didTransformRef.current = false;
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
        dragStartDocRef.current = doc;
        didTransformRef.current = false;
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
      if (hitId !== hoveredId) {
        setHoveredId(hitId);
        props.onHoverNodeChange?.(hitId);
      }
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
      if (node.type === 'line' || node.type === 'arrow') {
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

        const snapped = computeSnapGuides(movingBox, siblings, 6 / zoom, page?.guides ?? []);
        dx += snapped.dx;
        dy += snapped.dy;
        setSnapGuides(snapped.guides);
      }

      didTransformRef.current = true;
      if (snapToGrid && entries.length === 1 && !snapGuides.length) {
        dx = Math.round((entries[0][1].abs.x + dx) / 8) * 8 - entries[0][1].abs.x;
        dy = Math.round((entries[0][1].abs.y + dy) / 8) * 8 - entries[0][1].abs.y;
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

    if (state.kind === 'rotating') {
      didTransformRef.current = true;
      let deg = Math.round((Math.atan2(wy - state.cy, wx - state.cx) * 180) / Math.PI + 90);
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      onUpdateNode(state.nodeId, { rotation: ((deg % 360) + 360) % 360 }, false);
      return;
    }

    if (state.kind === 'resizing') {
      didTransformRef.current = true;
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

      const targetNode = doc.nodes[state.nodeId];
      const parentAbs = targetNode?.parentId ? getAbsoluteBounds(doc.nodes, targetNode.parentId) : null;
      const ox = parentAbs ? parentAbs.x : 0;
      const oy = parentAbs ? parentAbs.y : 0;
      const page = doc.pages.find((p) => p.id === doc.activePageId);
      const siblingIds =
        targetNode?.parentId && doc.nodes[targetNode.parentId]?.children
          ? doc.nodes[targetNode.parentId].children!
          : page?.rootIds ?? [];
      const siblings = siblingIds
        .filter((id) => id !== state.nodeId)
        .map((id) => getAbsoluteBounds(doc.nodes, id))
        .filter((b): b is WorldBox => Boolean(b));
      const snapped = computeResizeSnap(
        { x: ox + x, y: oy + y, width, height },
        state.handle,
        siblings,
        6 / zoom,
        page?.guides ?? [],
      );
      x = snapped.box.x - ox;
      y = snapped.box.y - oy;
      width = snapped.box.width;
      height = snapped.box.height;
      if (snapToGrid && snapped.guides.length === 0) {
        if (state.handle.includes('e')) width = Math.max(8, Math.round(width / 8) * 8);
        if (state.handle.includes('s')) height = Math.max(8, Math.round(height / 8) * 8);
      }
      setSnapGuides(snapped.guides);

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
      return;
    }

    if (state.kind === 'pen_handle') {
      setDraftPathPoints((prev) =>
        prev.map((pt, idx) => {
          if (idx !== state.pointIndex) return pt;
          if (Math.hypot(wx - pt.x, wy - pt.y) < 4 / zoom) return pt;
          return {
            ...pt,
            cp2x: Math.round(wx),
            cp2y: Math.round(wy),
            cp1x: Math.round(2 * pt.x - wx),
            cp1y: Math.round(2 * pt.y - wy),
          };
        }),
      );
      return;
    }

    if (state.kind === 'edit_vertex') {
      const pNode = doc.nodes[state.nodeId];
      if (!pNode?.points) return;
      didTransformRef.current = true;
      const dx = Math.round(wx - state.startWx);
      const dy = Math.round(wy - state.startWy);
      const nextPoints = pNode.points.map((pt, idx) => {
        if (idx !== state.pointIndex) return pt;
        const orig = state.origPoint;
        if (state.target === 'cp1') {
          return { ...pt, cp1x: (orig.cp1x ?? orig.x) + dx, cp1y: (orig.cp1y ?? orig.y) + dy };
        }
        if (state.target === 'cp2') {
          return { ...pt, cp2x: (orig.cp2x ?? orig.x) + dx, cp2y: (orig.cp2y ?? orig.y) + dy };
        }
        return {
          ...pt,
          x: orig.x + dx,
          y: orig.y + dy,
          ...(orig.cp1x !== undefined && orig.cp1y !== undefined
            ? { cp1x: orig.cp1x + dx, cp1y: orig.cp1y + dy }
            : {}),
          ...(orig.cp2x !== undefined && orig.cp2y !== undefined
            ? { cp2x: orig.cp2x + dx, cp2y: orig.cp2y + dy }
            : {}),
        };
      });
      onUpdateNode(pNode.id, { points: nextPoints }, false);
      return;
    }

    if (state.kind === 'drawing_pencil') {
      const pt = { x: Math.round(wx), y: Math.round(wy) };
      const last = state.points[state.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
        state.points.push(pt);
        setDraftPathPoints([...state.points]);
      }
    }
  };

  const handlePointerUp = () => {
    const state = interactionRef.current;
    interactionRef.current = { kind: 'idle' };
    setSnapGuides([]);

    if (
      (state.kind === 'moving' ||
        state.kind === 'resizing' ||
        state.kind === 'rotating' ||
        state.kind === 'edit_vertex') &&
      didTransformRef.current &&
      dragStartDocRef.current
    ) {
      onPushUndoSnapshot(dragStartDocRef.current);
      dragStartDocRef.current = null;
      didTransformRef.current = false;
      return;
    }
    if (state.kind === 'pen_handle') {
      return;
    }
    dragStartDocRef.current = null;
    didTransformRef.current = false;

    if (state.kind === 'placing_text') {
      setEditingTextId(state.nodeId);
      return;
    }

    if (state.kind === 'drawing_pencil') {
      const pts = state.points;
      setDraftPathPoints([]);
      if (pts.length >= 2) {
        const minX = Math.min(...pts.map((p) => p.x));
        const minY = Math.min(...pts.map((p) => p.y));
        const maxX = Math.max(...pts.map((p) => p.x));
        const maxY = Math.max(...pts.map((p) => p.y));
        const id = createId('path');
        onSendOp({
          type: 'add_node',
          pageId: doc.activePageId,
          node: {
            id,
            type: 'path',
            name: 'Pencil Sketch',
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
            points: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),
            closed: false,
          },
        });
        onSelect([id]);
      }
      setTool('select');
      return;
    }

    if (state.kind === 'creating') {
      const node = doc.nodes[state.nodeId];
      if (node && Math.abs(node.width) <= 8 && Math.abs(node.height) <= 8 && node.type !== 'line' && node.type !== 'arrow') {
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
        const abs = getAbsoluteBounds(doc.nodes, rid, true);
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
      finishDraftPath(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, pan, zoom);
    const hitId = hitTestPage(doc, doc.activePageId, world.x, world.y);
    if (hitId && doc.nodes[hitId]?.type === 'text') {
      setEditingTextId(hitId);
    } else if (hitId && doc.nodes[hitId]?.type === 'path') {
      setEditingPathNodeId?.(hitId);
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
        onContextMenu={(e) => {
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const { wx, wy } = getPointerCoords(e as unknown as React.PointerEvent<HTMLCanvasElement>);
          const hitId = hitTestPage(doc, doc.activePageId, wx, wy);
          if (hitId && !selectedIds.includes(hitId)) {
            onSelect([hitId]);
          }
          setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }}
        onWheel={handleWheel}
      />

      {contextMenu && (
        <div
          role="menu"
          aria-label="Canvas Context Menu"
          style={{
            position: 'absolute',
            left: Math.max(8, contextMenu.x),
            top: Math.max(8, contextMenu.y),
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 6,
            width: 190,
            boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
            zIndex: 20,
          }}
        >
          {selectedIds.length > 0 && (
            <>
              <button type="button" className="menu-item" onClick={() => { props.onCopy?.(); setContextMenu(null); }}>
                <span>Copy</span><span>⌘C</span>
              </button>
              <button type="button" className="menu-item" onClick={() => { props.onDuplicate?.(); setContextMenu(null); }}>
                <span>Duplicate</span><span>⌘D</span>
              </button>
            </>
          )}
          <button type="button" className="menu-item" onClick={() => { props.onPaste?.(); setContextMenu(null); }}>
            <span>Paste</span><span>⌘V</span>
          </button>
          {selectedIds.length >= 2 && (
            <button type="button" className="menu-item" onClick={() => { props.onGroup?.(); setContextMenu(null); }}>
              <span>Group Selection</span><span>⌘G</span>
            </button>
          )}
          {selectedIds.length === 1 && doc.nodes[selectedIds[0]]?.type === 'group' && (
            <button type="button" className="menu-item" onClick={() => { props.onUngroup?.(); setContextMenu(null); }}>
              <span>Ungroup</span><span>⌘⇧G</span>
            </button>
          )}
          {selectedIds.length === 1 && (
            <>
              <button type="button" className="menu-item" onClick={() => { props.onReorderLayer?.(selectedIds[0], 'up'); setContextMenu(null); }}>
                <span>Bring Forward</span><span>]</span>
              </button>
              <button type="button" className="menu-item" onClick={() => { props.onReorderLayer?.(selectedIds[0], 'down'); setContextMenu(null); }}>
                <span>Send Backward</span><span>[</span>
              </button>
            </>
          )}
          {selectedIds.length > 0 && (
            <button type="button" className="menu-item" style={{ color: 'var(--danger)' }} onClick={() => { props.onDelete?.(); setContextMenu(null); }}>
              <span>Delete</span><span>Del</span>
            </button>
          )}
        </div>
      )}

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
          <span>Drag to curve Bézier handles · Click 1st point to close, double-click or Enter to finish</span>
          {draftPathPoints.length >= 2 && (
            <button type="button" className="primary-btn" onClick={() => finishDraftPath(false)}>
              Finish Path
            </button>
          )}
        </div>
      )}

      {(mode === 'inspect' || props.focusNodeId) && (
        <div
          aria-label="Developer Mode Indicator"
          style={{
            position: 'absolute',
            top: showRulers ? 28 : 10,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 12,
            background: 'rgba(15, 23, 42, 0.92)',
            color: '#f8fafc',
            border: '1px solid rgba(236, 72, 153, 0.5)',
            borderRadius: 999,
            padding: '4px 12px',
            fontSize: 11,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          }}
        >
          {mode === 'inspect' && (
            <span>Dev Mode (Read-Only) · Hover layers to measure spacing</span>
          )}
          {props.focusNodeId && props.onExitFocus && (
            <button
              type="button"
              className="primary-btn"
              style={{ fontSize: 10, padding: '2px 8px' }}
              onClick={props.onExitFocus}
            >
              Exit Focus View
            </button>
          )}
        </div>
      )}

      {/* Canvas Minimap HUD */}
      {(() => {
        const roots = (activePage?.rootIds ?? [])
          .map((rid) => getAbsoluteBounds(doc.nodes, rid, true))
          .filter((b): b is WorldBox => Boolean(b));
        if (roots.length === 0) return null;
        let minX = Math.min(...roots.map((b) => b.x)) - 80;
        let minY = Math.min(...roots.map((b) => b.y)) - 80;
        let maxX = Math.max(...roots.map((b) => b.x + b.width)) + 80;
        let maxY = Math.max(...roots.map((b) => b.y + b.height)) + 80;
        const spanW = Math.max(100, maxX - minX);
        const spanH = Math.max(100, maxY - minY);
        const mapW = 148;
        const mapH = 92;
        const scaleM = Math.min(mapW / spanW, mapH / spanH);
        const canvasEl = canvasRef.current;
        const viewW = canvasEl?.clientWidth ?? 900;
        const viewH = canvasEl?.clientHeight ?? 600;
        const vpX = -pan.x / zoom;
        const vpY = -pan.y / zoom;
        const vpW = viewW / zoom;
        const vpH = viewH / zoom;

        return (
          <div
            aria-label="Canvas Minimap"
            style={{
              position: 'absolute',
              right: 12,
              bottom: 12,
              width: mapW,
              height: mapH,
              background: 'rgba(18, 18, 25, 0.85)',
              border: '1px solid var(--border-strong)',
              borderRadius: 8,
              overflow: 'hidden',
              cursor: 'crosshair',
              boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const clickWx = minX + (e.clientX - rect.left) / scaleM;
              const clickWy = minY + (e.clientY - rect.top) / scaleM;
              setPan({
                x: Math.round(viewW / 2 - clickWx * zoom),
                y: Math.round(viewH / 2 - clickWy * zoom),
              });
            }}
          >
            <svg width={mapW} height={mapH}>
              {roots.map((r, i) => (
                <rect
                  key={i}
                  x={(r.x - minX) * scaleM}
                  y={(r.y - minY) * scaleM}
                  width={Math.max(3, r.width * scaleM)}
                  height={Math.max(3, r.height * scaleM)}
                  fill="rgba(99, 102, 241, 0.35)"
                  stroke="#818cf8"
                  strokeWidth={1}
                />
              ))}
              <rect
                x={(vpX - minX) * scaleM}
                y={(vpY - minY) * scaleM}
                width={Math.max(6, vpW * scaleM)}
                height={Math.max(6, vpH * scaleM)}
                fill="none"
                stroke="#f8fafc"
                strokeWidth={1}
                opacity={0.75}
              />
            </svg>
          </div>
        );
      })()}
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
      (node.type === 'frame' || node.type === 'component' || node.type === 'section') &&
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
