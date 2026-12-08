import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, X } from 'lucide-react';
import { sanitizeColor, type DesignDocument, type DesignNode } from '@craftpad/shared';

interface PrototypePlayerProps {
  open: boolean;
  doc: DesignDocument;
  onClose: () => void;
}

export function PrototypePlayer({ open, doc, onClose }: PrototypePlayerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frames = Object.values(doc.nodes).filter(
    (n) => (n.type === 'frame' || n.type === 'component') && !n.parentId,
  );
  const [history, setHistory] = useState<string[]>([]);
  const [overlayFrameId, setOverlayFrameId] = useState<string | null>(null);
  const [transitionMode, setTransitionMode] = useState<'instant' | 'dissolve' | 'slide-left'>('instant');
  const [animPhase, setAnimPhase] = useState(0);
  const currentFrameId = history[history.length - 1] ?? frames[0]?.id ?? null;
  const currentFrame = currentFrameId ? doc.nodes[currentFrameId] : null;
  const overlayFrame = overlayFrameId ? doc.nodes[overlayFrameId] : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setHistory(frames[0] ? [frames[0].id] : []);
      setOverlayFrameId(null);
      setTransitionMode('instant');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const runInteraction = (inter: NonNullable<DesignNode['interactions']>[number]) => {
    setTransitionMode(inter.transition);
    setAnimPhase((p) => p + 1);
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

  const renderPreviewNode = (nodeId: string): React.ReactNode => {
    const node = doc.nodes[nodeId];
    if (!node || !node.visible) return null;
    const isInteractive = Boolean(node.interactions?.length);
    const fill = node.fills.find((f) => f.visible);
    const stroke = node.strokes.find((s) => s.visible);

    const background =
      fill?.type === 'solid'
        ? sanitizeColor(fill.color, 'transparent')
        : fill?.type === 'linear-gradient'
          ? `linear-gradient(${Number.isFinite(fill.angle) ? fill.angle : 135}deg, ${sanitizeColor(fill.startColor)}, ${sanitizeColor(fill.endColor)})`
          : 'transparent';

    return (
      <div
        key={node.id}
        onClick={(e) => {
          if (isInteractive) {
            e.stopPropagation();
            handleNodeClick(node);
          }
        }}
        onMouseEnter={() => {
          if (isInteractive) handleNodeHover(node);
        }}
        style={{
          position: 'absolute',
          left: node.x,
          top: node.y,
          width: node.width,
          height: node.height,
          opacity: node.opacity,
          borderRadius: node.type === 'ellipse' ? '50%' : (node.cornerRadius ?? 0),
          background: node.type === 'text' ? 'transparent' : background,
          border: stroke ? `${stroke.width}px solid ${sanitizeColor(stroke.color, '#94a3b8')}` : undefined,
          color: node.type === 'text' ? (fill?.type === 'solid' ? sanitizeColor(fill.color, '#0f172a') : '#0f172a') : '#fff',
          fontFamily: node.fontFamily,
          fontSize: node.fontSize,
          fontWeight: node.fontWeight,
          lineHeight: node.lineHeight ?? 1.3,
          letterSpacing: node.letterSpacing ? `${node.letterSpacing}px` : undefined,
          textDecoration: node.textDecoration,
          textAlign: node.textAlign,
          cursor: isInteractive ? 'pointer' : 'default',
          outline: isInteractive ? '2px dashed rgba(14, 165, 233, 0.5)' : undefined,
          overflow: node.clipsContent ? 'hidden' : 'visible',
          whiteSpace: 'pre-wrap',
          display: node.type === 'instance' && !node.children?.length && node.characters ? 'flex' : undefined,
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
        {node.characters}
        {node.children?.map((cid) => renderPreviewNode(cid))}
      </div>
    );
  };

  const scale = currentFrame
    ? Math.min(1, 860 / currentFrame.width, 620 / currentFrame.height)
    : 1;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="prototype-title"
      onClose={onClose}
      style={{ inlineSize: '960px', blockSize: '740px' }}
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
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h1 id="prototype-title" style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
            Prototype Preview · {currentFrame?.name ?? 'No Frames'}
          </h1>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Transition: {transitionMode}
          </span>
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
              setOverlayFrameId(null);
              setHistory(frames[0] ? [frames[0].id] : []);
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
            style={{
              position: 'relative',
              width: currentFrame.width * scale,
              height: currentFrame.height * scale,
              flexShrink: 0,
              animation:
                transitionMode === 'dissolve'
                  ? 'cpDissolve 220ms ease-out'
                  : transitionMode === 'slide-left'
                    ? 'cpSlideLeft 220ms ease-out'
                    : undefined,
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
                overflow: 'hidden',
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
