import { useEffect, useRef, useState } from 'react';

export interface PaletteCommand {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  commands: PaletteCommand[];
  onClose: () => void;
}

export function CommandPalette({ open, commands, onClose }: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const filtered = commands.filter((c) =>
    c.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cmd-palette-title"
      onClose={onClose}
      style={{ inlineSize: 480 }}
    >
      <div style={{ padding: 14, borderBlockEnd: '1px solid var(--border-subtle)' }}>
        <h1 id="cmd-palette-title" className="visually-hidden">
          Command Palette
        </h1>
        <label htmlFor="cmd-search" className="visually-hidden">
          Search commands
        </label>
        <input
          id="cmd-search"
          autoFocus
          className="field-input"
          placeholder="Type a command or action…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div style={{ maxBlockSize: 320, overflowY: 'auto', padding: 8 }}>
        {filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: 12, padding: 10, margin: 0 }}>
            No matching commands.
          </p>
        ) : (
          filtered.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              className="menu-item"
              onClick={() => {
                cmd.run();
                onClose();
              }}
            >
              <span>{cmd.label}</span>
              {cmd.shortcut && (
                <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>{cmd.shortcut}</span>
              )}
            </button>
          ))
        )}
      </div>
    </dialog>
  );
}
