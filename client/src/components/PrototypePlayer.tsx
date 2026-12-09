import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Smartphone, X } from 'lucide-react';
import {
  sanitizeColor,
  type DesignDocument,
  type DesignNode,
  type PrototypeInteraction,
  type VariableValue,
} from '@craftpad/shared';

interface PrototypePlayerProps {
  open: boolean;
  doc: DesignDocument;
  onClose: () => void;
}

type DeviceFramePreset = 'none' | 'phone' | 'tablet' | 'browser';

interface LayerGeometrySnapshot {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

function resolveEasingCss(easing?: PrototypeInteraction['easing']): string {
  if (easing === 'linear') return 'linear';
  if (easing === 'ease-in-out') return 'ease-in-out';
  if (easing === 'spring') return 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  return 'ease-out';
}

export function PrototypePlayer({ open, doc, onClose }: PrototypePlayerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frames = Object.values(doc.nodes).filter(
    (n) => (n.type === 'frame' || n.type === 'component') && !n.parentId,
  );
  const flowStarts = frames.filter((f) => Boolean(f.prototypeFlowName));
  const selectableFlows = flowStarts.length > 0 ? flowStarts : frames;

  const [activeFlowStartId, setActiveFlowStartId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [overlayFrameId, setOverlayFrameId] = useState<string | null>(null);
  const [transitionMode, setTransitionMode] =
    useState<PrototypeInteraction['transition']>('instant');
  const [transitionDurationMs, setTransitionDurationMs] = useState(280);
  const [transitionEasing, setTransitionEasing] =
    useState<NonNullable<PrototypeInteraction['easing']>>('ease-out');
  const [animPhase, setAnimPhase] = useState(0);
  const [deviceFrame, setDeviceFrame] = useState<DeviceFramePreset>('none');
  const [runtimeVars, setRuntimeVars] = useState<Record<string, VariableValue>>({});
  const [smartFromMap, setSmartFromMap] = useState<Record<string, LayerGeometrySnapshot>>({});
  const [smartActive, setSmartActive] = useState(false);

  const dragOriginRef = useRef<{ nodeId: string; x: number; y: number } | null>(null);

  const buildInitialVars = (): Record<string, VariableValue> => {
    const out: Record<string, VariableValue> = {};
    for (const v of Object.values(doc.variables ?? {})) {
      const col = doc.variableCollections?.[v.collectionId];
      const modeId = col?.activeModeId ?? Object.keys(v.valuesByMode)[0];
      if (modeId && v.valuesByMode[modeId] !== undefined) {
        out[v.id] = v.valuesByMode[modeId];
      }
    }
    return out;
  };

  const currentFrameId = history[history.length - 1] ?? selectableFlows[0]?.id ?? frames[0]?.id ?? null;
  const currentFrame = currentFrameId ? doc.nodes[currentFrameId] : null;
  const overlayFrame = overlayFrameId ? doc.nodes[overlayFrameId] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const initialId = activeFlowStartId && doc.nodes[activeFlowStartId]
        ? activeFlowStartId
        : (selectableFlows[0]?.id ?? frames[0]?.id ?? null);
      setActiveFlowStartId(initialId);
      setHistory(initialId ? [initialId] : []);
      setOverlayFrameId(null);
      setTransitionMode('instant');
      setRuntimeVars(buildInitialVars());
      setSmartFromMap({});
      setSmartActive(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const captureFrameLayerSnapshots = (frame: DesignNode | null): Record<string, LayerGeometrySnapshot> => {
    const map: Record<string, LayerGeometrySnapshot> = {};
    if (!frame) return map;
    const visit = (id: string) => {
      const n = doc.nodes[id];
      if (!n) return;
      map[n.name] = { x: n.x, y: n.y, width: n.width, height: n.height, opacity: n.opacity };
      n.children?.forEach(visit);
    };
    frame.children?.forEach(visit);
    return map;
  };

  const runInteraction = (inter: PrototypeInteraction) => {
    if (inter.conditionVarId) {
      const actual = runtimeVars[inter.conditionVarId];
      if (String(actual) !== String(inter.conditionValue ?? '')) {
        return;
      }
    }

    const dur = inter.durationMs ?? 280;
    const easing = inter.easing ?? 'ease-out';
    setTransitionMode(inter.transition);
    setTransitionDurationMs(dur);
    setTransitionEasing(easing);
    setAnimPhase((p) => p + 1);

    if (inter.action === 'set-variable') {
      if (inter.variableId && inter.variableValue !== undefined) {
        setRuntimeVars((prev) => ({ ...prev, [inter.variableId!]: inter.variableValue! }));
      }
      return;
    }

    if (inter.transition === 'smart-animate') {
      const prevSnap = captureFrameLayerSnapshots(currentFrame);
      setSmartFromMap(prevSnap);
      setSmartActive(false);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setSmartActive(true));
      });
    } else {
      setSmartFromMap({});
      setSmartActive(false);
    }

    if (inter.action === 'back') {
      setOverlayFrameId(null);
      if (history.length > 1) setHistory((h) => h.slice(0, -1));
    } else if (inter.action === 'overlay' && inter.targetFrameId && doc.nodes[inter.targetFrameId]) {
      setOverlayFrameId(inter.targetFrameId);
    } else if (inter.targetFrameId && doc.nodes[inter.targetFrameId]) {
      setOverlayFrameId(null);
      setHistory((h) => [...h, inter.targetFrameId!]);
    }
  };

  const handleNodeClick = (node: DesignNode) => {
    const clickInter = node.interactions?.find((i) => i.trigger === 'on-click');
    if (clickInter) runInteraction(clickInter);
  };

  const handleNodeHover = (node: DesignNode) => {
    const hoverInter = node.interactions?.find((i) => i.trigger === 'on-hover');
    if (hoverInter) runInteraction(hoverInter);
  };

  const handleNodeDragTrigger = (node: DesignNode) => {
    const dragInter = node.interactions?.find((i) => i.trigger === 'on-drag');
    if (dragInter) runInteraction(dragInter);
  };

  const dispatchKeyTriggerInSubtree = (keyName: string) => {
    if (!currentFrame) return;
    const queue = [currentFrame.id, ...(currentFrame.children ?? [])];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const node = doc.nodes[id];
      if (!node || !node.visible) continue;
      const match = node.interactions?.find(
        (i) =>
          i.trigger === 'on-key' &&
          (!i.keyTrigger || i.keyTrigger.toLowerCase() === keyName.toLowerCase()),
      );
      if (match) {
        runInteraction(match);
        return;
      }
      if (node.children) queue.push(...node.children);
    }
  };

  const renderPreviewNode = (nodeId: string): React.ReactNode => {
    const node = doc.nodes[nodeId];
    if (!node) return null;
    const boundVisible =
      node.variableBindings?.visible && runtimeVars[node.variableBindings.visible] !== undefined
        ? Boolean(runtimeVars[node.variableBindings.visible])
        : node.visible;
    if (!boundVisible) return null;

    const boundChars =
      node.variableBindings?.characters &&
      runtimeVars[node.variableBindings.characters] !== undefined
        ? String(runtimeVars[node.variableBindings.characters])
        : node.characters;

    const boundFillColor =
      node.variableBindings?.fillColor &&
      typeof runtimeVars[node.variableBindings.fillColor] === 'string'
        ? String(runtimeVars[node.variableBindings.fillColor])
        : null;

    const isInteractive = Boolean(node.interactions?.length);
    const fill = node.fills.find((f) => f.visible);
    const stroke = node.strokes.find((s) => s.visible);

    const background = boundFillColor
      ? sanitizeColor(boundFillColor, 'transparent')
      : fill?.type === 'solid'
        ? sanitizeColor(fill.color, 'transparent')
        : fill?.type === 'linear-gradient'
          ? `linear-gradient(${Number.isFinite(fill.angle) ? fill.angle : 135}deg, ${sanitizeColor(fill.startColor)}, ${sanitizeColor(fill.endColor)})`
          : 'transparent';

    const scrollStyle: React.CSSProperties =
      node.overflowScroll === 'vertical'
        ? { overflowY: 'auto', overflowX: 'hidden' }
        : node.overflowScroll === 'horizontal'
          ? { overflowX: 'auto', overflowY: 'hidden' }
          : node.overflowScroll === 'both'
            ? { overflow: 'auto' }
            : { overflow: node.clipsContent ? 'hidden' : 'visible' };

    const snap = transitionMode === 'smart-animate' ? smartFromMap[node.name] : undefined;
    const geom =
      snap && !smartActive
        ? snap
        : { x: node.x, y: node.y, width: node.width, height: node.height, opacity: node.opacity };

    return (
      <div
        key={node.id}
        onClick={(e) => {
          if (node.interactions?.some((i) => i.trigger === 'on-click')) {
            e.stopPropagation();
            handleNodeClick(node);
          }
        }}
        onMouseEnter={() => {
          if (node.interactions?.some((i) => i.trigger === 'on-hover')) handleNodeHover(node);
        }}
        onPointerDown={(e) => {
          if (node.interactions?.some((i) => i.trigger === 'on-drag')) {
            e.stopPropagation();
            dragOriginRef.current = { nodeId: node.id, x: e.clientX, y: e.clientY };
          }
        }}
        onPointerMove={(e) => {
          const orig = dragOriginRef.current;
          if (orig && orig.nodeId === node.id) {
            if (Math.hypot(e.clientX - orig.x, e.clientY - orig.y) >= 18) {
              dragOriginRef.current = null;
              handleNodeDragTrigger(node);
            }
          }
        }}
        onPointerUp={() => {
          dragOriginRef.current = null;
        }}
        style={{
          position: 'absolute',
          left: geom.x,
          top: geom.y,
          width: geom.width,
          height: geom.height,
          opacity: geom.opacity,
          borderRadius: node.type === 'ellipse' ? '50%' : (node.cornerRadius ?? 0),
          background: node.type === 'text' ? 'transparent' : background,
          border: stroke ? `${stroke.width}px solid ${sanitizeColor(stroke.color, '#94a3b8')}` : undefined,
          color:
            node.type === 'text'
              ? boundFillColor
                ? sanitizeColor(boundFillColor, '#0f172a')
                : fill?.type === 'solid'
                  ? sanitizeColor(fill.color, '#0f172a')
                  : '#0f172a'
              : '#fff',
          fontFamily: node.fontFamily,
          fontSize: node.fontSize,
          fontWeight: node.fontWeight,
          lineHeight: node.lineHeight ?? 1.3,
          letterSpacing: node.letterSpacing ? `${node.letterSpacing}px` : undefined,
          textDecoration: node.textDecoration,
          textAlign: node.textAlign,
          cursor: isInteractive ? 'pointer' : 'default',
          outline: isInteractive ? '2px dashed rgba(14, 165, 233, 0.5)' : undefined,
          ...scrollStyle,
          transition:
            transitionMode === 'smart-animate'
              ? `all ${transitionDurationMs}ms ${resolveEasingCss(transitionEasing)}`
              : undefined,
          whiteSpace: 'pre-wrap',
          display: node.type === 'instance' && !node.children?.length && boundChars ? 'flex' : undefined,
          alignItems: node.type === 'instance' ? 'center' : undefined,
          justifyContent: node.type === 'instance' ? 'center' : undefined,
        }}
      >
        {node.type === 'image' && node.imageUrl && (
          <img
            src={node.imageUrl}
            alt={node.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        )}
        {boundChars}
        {node.children?.map((cid) => renderPreviewNode(cid))}
      </div>
    );
  };

  const scale = currentFrame
    ? Math.min(1, 820 / currentFrame.width, 580 / currentFrame.height)
    : 1;
  const easingCss = resolveEasingCss(transitionEasing);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="prototype-title"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') {
          dispatchKeyTriggerInSubtree(e.key === ' ' ? 'Space' : e.key);
        }
      }}
      style={{ inlineSize: '980px', blockSize: '760px' }}
    >
      <style>{`
        @keyframes cpDissolve { from { opacity: 0.25; } to { opacity: 1; } }
        @keyframes cpSlideLeft { from { opacity: 0.5; transform: translateX(36px); } to { opacity: 1; transform: translateX(0); } }
      `}</style>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBlockEnd: '1px solid var(--border-subtle)',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 id="prototype-title" style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            Prototype Preview · {currentFrame?.name ?? 'No Frames'}
          </h1>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Transition: {transitionMode}
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            ({transitionDurationMs}ms)
          </span>
          {selectableFlows.length > 1 && (
            <select
              aria-label="Select Prototype Flow"
              className="field-input"
              style={{ fontSize: 11, padding: '3px 6px', width: 'auto' }}
              value={activeFlowStartId ?? selectableFlows[0]?.id ?? ''}
              onChange={(e) => {
                setActiveFlowStartId(e.target.value);
                setOverlayFrameId(null);
                setHistory([e.target.value]);
                setRuntimeVars(buildInitialVars());
                e.currentTarget.blur();
                dialogRef.current?.focus();
              }}
            >
              {selectableFlows.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.prototypeFlowName || f.name}
                </option>
              ))}
            </select>
          )}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
            <Smartphone size={13} aria-hidden="true" />
            <select
              aria-label="Device Bezel"
              className="field-input"
              style={{ fontSize: 11, padding: '3px 6px', width: 'auto' }}
              value={deviceFrame}
              onChange={(e) => {
                setDeviceFrame(e.target.value as DeviceFramePreset);
                e.currentTarget.blur();
                dialogRef.current?.focus();
              }}
            >
              <option value="none">Fit Canvas</option>
              <option value="phone">Phone Bezel</option>
              <option value="tablet">Tablet Bezel</option>
              <option value="browser">Browser Chrome</option>
            </select>
          </label>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="secondary-btn"
            disabled={history.length <= 1 && !overlayFrameId}
            onClick={() => {
              if (overlayFrameId) setOverlayFrameId(null);
              else setHistory((h) => h.slice(0, -1));
            }}
          >
            <ArrowLeft size={14} aria-hidden="true" /> Back
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              const startId = activeFlowStartId ?? selectableFlows[0]?.id ?? frames[0]?.id ?? null;
              setOverlayFrameId(null);
              setRuntimeVars(buildInitialVars());
              setHistory(startId ? [startId] : []);
            }}
          >
            <RotateCcw size={14} aria-hidden="true" /> Restart
          </button>
          <button type="button" className="icon-btn" aria-label="Close Preview" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          blockSize: 'calc(100% - 57px)',
          overflow: 'auto',
          padding: 24,
          background: '#0b0b0f',
        }}
      >
        {currentFrame ? (
          <div
            key={`${currentFrame.id}-${animPhase}`}
            data-transition={transitionMode}
            data-device={deviceFrame}
            style={{
              position: 'relative',
              padding: deviceFrame === 'phone' ? 14 : deviceFrame === 'tablet' ? 18 : deviceFrame === 'browser' ? '28px 6px 6px' : 0,
              borderRadius: deviceFrame === 'phone' ? 32 : deviceFrame === 'tablet' ? 24 : deviceFrame === 'browser' ? 12 : 0,
              background: deviceFrame === 'none' ? 'transparent' : '#1c1c26',
              border: deviceFrame === 'none' ? undefined : '2px solid #333548',
              boxShadow: deviceFrame === 'none' ? undefined : '0 28px 80px rgba(0,0,0,0.75)',
              animation:
                transitionMode === 'dissolve'
                  ? `cpDissolve ${transitionDurationMs}ms ${easingCss}`
                  : transitionMode === 'slide-left'
                    ? `cpSlideLeft ${transitionDurationMs}ms ${easingCss}`
                    : undefined,
            }}
          >
            {deviceFrame === 'browser' && (
              <div
                style={{
                  position: 'absolute',
                  top: 8,
                  left: 12,
                  display: 'flex',
                  gap: 5,
                  alignItems: 'center',
                }}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} />
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }} />
                <span style={{ fontSize: 10, color: '#94a3b8', marginLeft: 8 }}>{currentFrame.name}</span>
              </div>
            )}
            <div
              style={{
                position: 'relative',
                width: currentFrame.width * scale,
                height: currentFrame.height * scale,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: currentFrame.width,
                  height: currentFrame.height,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                  borderRadius: currentFrame.cornerRadius ?? 12,
                  overflowX:
                    currentFrame.overflowScroll === 'horizontal' ||
                    currentFrame.overflowScroll === 'both'
                      ? 'auto'
                      : 'hidden',
                  overflowY:
                    currentFrame.overflowScroll === 'vertical' ||
                    currentFrame.overflowScroll === 'both'
                      ? 'auto'
                      : 'hidden',
                  background:
                    currentFrame.fills[0]?.type === 'solid'
                      ? currentFrame.fills[0].color
                      : currentFrame.fills[0]?.type === 'linear-gradient'
                        ? `linear-gradient(${currentFrame.fills[0].angle}deg, ${currentFrame.fills[0].startColor}, ${currentFrame.fills[0].endColor})`
                        : '#ffffff',
                  boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
                }}
              >
                {currentFrame.children?.map((cid) => renderPreviewNode(cid))}
              </div>
            </div>
          </div>
        ) : (
          <p style={{ color: '#94a3b8' }}>Create a Frame to preview your interactive prototype.</p>
        )}

        {overlayFrame && (
          <div
            role="presentation"
            onClick={() => setOverlayFrameId(null)}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              display: 'grid',
              placeItems: 'center',
              zIndex: 10,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'relative',
                width: Math.min(640, overlayFrame.width * scale),
                height: Math.min(480, overlayFrame.height * scale),
                background:
                  overlayFrame.fills[0]?.type === 'solid' ? overlayFrame.fills[0].color : '#ffffff',
                borderRadius: overlayFrame.cornerRadius ?? 12,
                overflow: 'hidden',
                boxShadow: '0 24px 64px rgba(0,0,0,0.75)',
              }}
            >
              {overlayFrame.children?.map((cid) => renderPreviewNode(cid))}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
