import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  items: CommandItem[];
  onClose: () => void;
}

export function CommandPalette({ open, items, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = items.filter((it) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      it.label.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q) ||
      (it.shortcut?.toLowerCase().includes(q) ?? false)
    );
  });

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  if (!open) return null;

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      filtered[activeIdx].onSelect();
      onClose();
    }
  }

  return (
    <div
      className="erp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
    >
      <div
        className="erp-modal"
        style={{ maxWidth: '540px' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="erp-modal-header" style={{ padding: '0.55rem 0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
            <Search size={15} color="var(--ink-3)" />
            <input
              ref={inputRef}
              type="text"
              className="erp-input"
              style={{ border: 0, boxShadow: 'none', width: '100%', padding: '0.2rem 0' }}
              placeholder="Type a screen, action, or shortcut (e.g. Sales Bill, Stock, IAM)..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
            />
          </div>
          <button type="button" className="erp-btn erp-btn-sm erp-btn-icon" onClick={onClose}>
            <X size={14} />
          </button>
        </div>

        <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '0.35rem' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--ink-3)', fontSize: '0.82rem' }}>
              No matching commands.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  textAlign: 'left',
                  padding: '0.5rem 0.65rem',
                  border: 0,
                  borderRadius: '4px',
                  background: idx === activeIdx ? 'var(--bg-selected)' : 'transparent',
                  cursor: 'pointer',
                  fontFamily: 'var(--erp-font-sans)',
                }}
              >
                <span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ink-3)', marginRight: '0.5rem', textTransform: 'uppercase', fontWeight: 600 }}>
                    {item.category}
                  </span>
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-1)' }}>
                    {item.label}
                  </span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {item.shortcut && <span className="quickrail-key">{item.shortcut}</span>}
                  {idx === activeIdx && <CornerDownLeft size={13} color="var(--navy)" />}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
