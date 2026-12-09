import {
  ArrowUpRight,
  Circle,
  Code2,
  Command,
  Download,
  Frame,
  Grid,
  Hand,
  History,
  ImagePlus,
  LayoutPanelTop,
  MessageSquare,
  Minus,
  Moon,
  MousePointer2,
  Pencil,
  PenTool,
  Play,
  Redo2,
  Ruler,
  Square,
  Star,
  Sun,
  Triangle,
  Type,
  Undo2,
  Users,
} from 'lucide-react';
import { sanitizeImageDataUrl, type CollaboratorPresence, type DesignDocument } from '@craftpad/shared';
import type { ActiveTool, InspectorMode } from '../state/useDesignStore.js';
import { downloadTextFile, exportPageToSvg } from '../engine/export.js';

interface TopBarProps {
  doc: DesignDocument;
  tool: ActiveTool;
  mode?: InspectorMode;
  onToggleDevMode?: () => void;
  setTool: (tool: ActiveTool) => void;
  zoom: number;
  setZoom: (z: number) => void;
  zoomToFit: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  showGrid: boolean;
  toggleGrid: () => void;
  showRulers: boolean;
  toggleRulers: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRenameDocument: (name: string) => void;
  onBackToHub: () => void;
  onOpenPrototype: () => void;
  onOpenCommandPalette: () => void;
  onOpenCollabModal: () => void;
  onOpenVersionsModal: () => void;
  onUploadImage: (dataUrl: string, width: number, height: number, name: string) => void;
  peers: CollaboratorPresence[];
  wsStatus: 'disconnected' | 'connecting' | 'connected';
  onExportPng: (scale?: 1 | 2 | 3) => void;
  onExportJpg: (scale?: 1 | 2 | 3) => void;
  onExportPdf: () => void;
  onExportTokensJson: () => void;
  onExportBatchFramesZip: () => void;
  onExportHandoffPackage: () => void;
}

const TOOLS: Array<{ id: ActiveTool; label: string; shortcut: string; Icon: typeof Square }> = [
  { id: 'select', label: 'Move', shortcut: 'V', Icon: MousePointer2 },
  { id: 'frame', label: 'Frame', shortcut: 'F', Icon: Frame },
  { id: 'section', label: 'Section', shortcut: 'Shift+X', Icon: LayoutPanelTop },
  { id: 'rect', label: 'Rectangle', shortcut: 'R', Icon: Square },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'O', Icon: Circle },
  { id: 'line', label: 'Line', shortcut: 'L', Icon: Minus },
  { id: 'arrow', label: 'Arrow', shortcut: 'Shift+L', Icon: ArrowUpRight },
  { id: 'polygon', label: 'Polygon', shortcut: 'Shift+Y', Icon: Triangle },
  { id: 'star', label: 'Star', shortcut: 'Shift+S', Icon: Star },
  { id: 'path', label: 'Pen', shortcut: 'P', Icon: PenTool },
  { id: 'pencil', label: 'Pencil', shortcut: 'Shift+P', Icon: Pencil },
  { id: 'text', label: 'Text', shortcut: 'T', Icon: Type },
  { id: 'comment', label: 'Comment', shortcut: 'C', Icon: MessageSquare },
  { id: 'hand', label: 'Hand', shortcut: 'H', Icon: Hand },
];

export function TopBar(props: TopBarProps) {
  const { doc, tool, setTool, zoom, setZoom, zoomToFit, theme, toggleTheme } = props;

  const closeExportPopover = () => {
    const pop = document.getElementById('export-popover') as HTMLElement | null;
    pop?.hidePopover?.();
  };

  const handleExportCraftpad = () => {
    const safeName = doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    downloadTextFile(`${safeName}.craftpad`, JSON.stringify(doc, null, 2), 'application/json');
    closeExportPopover();
  };

  const handleExportSvg = () => {
    const safeName = doc.name.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'design';
    const svg = exportPageToSvg(doc, doc.activePageId);
    downloadTextFile(`${safeName}.svg`, svg, 'image/svg+xml');
    closeExportPopover();
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file || file.size > 1_500_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = sanitizeImageDataUrl(reader.result);
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        props.onUploadImage(
          dataUrl,
          Math.min(640, Math.max(80, img.naturalWidth || 320)),
          Math.min(480, Math.max(80, img.naturalHeight || 240)),
          file.name.replace(/\.[^.]+$/, '') || 'Image',
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <header className="topbar">
      <div className="topbar-group">
        <button
          type="button"
          className="icon-btn"
          aria-label="craftPadDesign Dashboard"
          onClick={props.onBackToHub}
          style={{ paddingInline: 6 }}
        >
          <img
            src="/brand/icon.png"
            alt=""
            style={{ inlineSize: 22, blockSize: 22, borderRadius: 5 }}
          />
          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>craftPadDesign</span>
        </button>

        <nav aria-label="Design Tools" className="topbar-group">
          {TOOLS.map(({ id, label, shortcut, Icon }) => (
            <button
              key={id}
              type="button"
              className="icon-btn"
              aria-label={`${label} (${shortcut})`}
              title={`${label} (${shortcut})`}
              aria-pressed={tool === id}
              onClick={() => setTool(id)}
            >
              <Icon size={15} aria-hidden="true" />
            </button>
          ))}
          <label className="icon-btn" aria-label="Place Image" title="Place Image (PNG/JPEG/WebP)">
            <ImagePlus size={15} aria-hidden="true" />
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="visually-hidden"
              onChange={(e) => {
                void handleImageFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </nav>

        <div className="topbar-group" style={{ marginInlineStart: 8 }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Undo"
            disabled={!props.canUndo}
            onClick={props.onUndo}
          >
            <Undo2 size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Redo"
            disabled={!props.canRedo}
            onClick={props.onRedo}
          >
            <Redo2 size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="topbar-group" style={{ minWidth: 160 }}>
        <label htmlFor="doc-name-input" className="visually-hidden">
          Project Name
        </label>
        <input
          id="doc-name-input"
          className="field-input"
          value={doc.name}
          onChange={(e) => props.onRenameDocument(e.target.value)}
          style={{
            textAlign: 'center',
            fontWeight: 600,
            background: 'transparent',
            borderColor: 'transparent',
            maxInlineSize: 240,
          }}
        />
      </div>

      <div className="topbar-group">
        <button
          type="button"
          className="icon-btn"
          aria-label="Command Palette"
          onClick={props.onOpenCommandPalette}
        >
          <Command size={14} aria-hidden="true" />
          <span>⌘K</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          aria-label={`Collaborators (${props.peers.length + 1} online)`}
          onClick={props.onOpenCollabModal}
        >
          <Users size={14} aria-hidden="true" />
          <span
            style={{
              inlineSize: 7,
              blockSize: 7,
              borderRadius: '50%',
              background: props.wsStatus === 'connected' ? 'var(--success)' : 'var(--danger)',
            }}
          />
          <span>{props.peers.length + 1}</span>
        </button>

        <button
          type="button"
          className="secondary-btn"
          aria-label="Present Interactive Prototype"
          title="Present Prototype"
          onClick={props.onOpenPrototype}
        >
          <Play size={13} aria-hidden="true" />
          <span>Present</span>
        </button>

        {props.onToggleDevMode && (
          <button
            type="button"
            className={props.mode === 'inspect' ? 'primary-btn' : 'secondary-btn'}
            aria-label="Toggle Dev Mode (Shift+D)"
            aria-pressed={props.mode === 'inspect'}
            title="Developer Inspect Mode (Shift+D)"
            onClick={props.onToggleDevMode}
          >
            <Code2 size={13} aria-hidden="true" />
            <span>Dev Mode</span>
          </button>
        )}

        <button
          type="button"
          className="icon-btn"
          popoverTarget="export-popover"
          aria-label="Export Options"
        >
          <Download size={15} aria-hidden="true" />
          <span>Export</span>
        </button>

        <div id="export-popover" popover="auto" style={{ position: 'fixed', insetBlockStart: 52, insetInlineEnd: 96, insetInlineStart: 'auto' }}>
          <button type="button" className="menu-item" onClick={handleExportCraftpad}>
            <span>Save .craftpad File</span>
            <span>JSON</span>
          </button>
          <button type="button" className="menu-item" onClick={handleExportSvg}>
            <span>Export Active Page</span>
            <span>SVG</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportPng(1);
              closeExportPopover();
            }}
          >
            <span>Export Canvas Image</span>
            <span>PNG @1x</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportPng(2);
              closeExportPopover();
            }}
          >
            <span>Export Canvas Hi-DPI</span>
            <span>PNG @2x</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportPng(3);
              closeExportPopover();
            }}
          >
            <span>Export Canvas Ultra</span>
            <span>PNG @3x</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportJpg(2);
              closeExportPopover();
            }}
          >
            <span>Export JPEG Image</span>
            <span>JPG</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportPdf();
              closeExportPopover();
            }}
          >
            <span>Export Document Page</span>
            <span>PDF</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportBatchFramesZip();
              closeExportPopover();
            }}
          >
            <span>Batch Export All Frames</span>
            <span>ZIP</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportTokensJson();
              closeExportPopover();
            }}
          >
            <span>Export Design Tokens</span>
            <span>JSON</span>
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              props.onExportHandoffPackage();
              closeExportPopover();
            }}
          >
            <span>Developer Handoff Package</span>
            <span>ZIP</span>
          </button>
        </div>

        <button
          type="button"
          className="icon-btn"
          aria-label="Toggle Grid"
          aria-pressed={props.showGrid}
          onClick={props.toggleGrid}
        >
          <Grid size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="icon-btn"
          aria-label="Toggle Rulers"
          aria-pressed={props.showRulers}
          onClick={props.toggleRulers}
        >
          <Ruler size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="icon-btn"
          aria-label="Version History"
          onClick={props.onOpenVersionsModal}
        >
          <History size={14} aria-hidden="true" />
        </button>

        <select
          aria-label="Canvas Zoom"
          className="field-input"
          style={{ inlineSize: 78 }}
          value={String(Math.round(zoom * 100))}
          onChange={(e) => {
            if (e.target.value === 'fit') zoomToFit();
            else setZoom(Number(e.target.value) / 100);
          }}
        >
          <option value="25">25%</option>
          <option value="50">50%</option>
          <option value="75">75%</option>
          <option value="100">100%</option>
          <option value="150">150%</option>
          <option value="200">200%</option>
          {![25, 50, 75, 100, 150, 200].includes(Math.round(zoom * 100)) && (
            <option value={String(Math.round(zoom * 100))}>{Math.round(zoom * 100)}%</option>
          )}
          <option value="fit">Fit</option>
        </select>

        <button
          type="button"
          className="icon-btn"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
