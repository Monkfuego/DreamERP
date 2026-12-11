import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, Plus, Sparkles, StickyNote, Trash2, X } from 'lucide-react';
import type { PinboardColor, PinboardNoteDto } from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  open: boolean;
  api: ErpApiClient;
  onClose: () => void;
  onSendToAi: (command: string) => void;
}

const COLOR_MAP: Record<PinboardColor, { bg: string; border: string; badge: string }> = {
  amber: { bg: '#fffbeb', border: '#fcd34d', badge: '#b45309' },
  blue: { bg: '#eff6ff', border: '#93c5fd', badge: '#1d4ed8' },
  green: { bg: '#f0fdf4', border: '#86efac', badge: '#15803d' },
  purple: { bg: '#faf5ff', border: '#d8b4fe', badge: '#7e22ce' },
  slate: { bg: '#ffffff', border: '#cbd5e1', badge: '#334155' },
};

export const BusinessPinboardModal: React.FC<Props> = ({
  open,
  api,
  onClose,
  onSendToAi,
}) => {
  const [notes, setNotes] = useState<PinboardNoteDto[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tag, setTag] = useState<PinboardNoteDto['tag']>('IDEA');
  const [color, setColor] = useState<PinboardColor>('amber');

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const load = async () => {
    try {
      const list = await api.listPinboardNotes();
      setNotes(list);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, api]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    const created = await api.createPinboardNote({
      title: title.trim() || 'Quick Business Note',
      body: body.trim() || title.trim(),
      tag,
      color,
    });
    setTitle('');
    setBody('');
    setNotes((prev) => [created, ...prev]);
  };

  const handlePointerDown = (e: React.PointerEvent, note: PinboardNoteDto) => {
    if ((e.target as HTMLElement).closest('button')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      id: note.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: note.x,
      origY: note.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const nx = Math.max(12, d.origX + (e.clientX - d.startX));
    const ny = Math.max(12, d.origY + (e.clientY - d.startY));
    setNotes((prev) => prev.map((n) => (n.id === d.id ? { ...n, x: nx, y: ny } : n)));
  };

  const handlePointerUp = async () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const updated = notes.find((n) => n.id === d.id);
    if (updated) {
      await api.updatePinboardNote(updated.id, { x: Math.round(updated.x), y: Math.round(updated.y) });
    }
  };

  return (
    <div
      className="erp-modal-backdrop"
      style={{ padding: '1rem' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="erp-modal"
        style={{
          width: 'min(1120px, 96vw)',
          maxWidth: '1120px',
          height: 'min(760px, 90vh)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div className="erp-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="cat-icon-pill" style={{ background: '#fef3c7', color: '#b45309' }}>
              <StickyNote size={16} />
            </span>
            <div>
              <h3 className="erp-panel-title" style={{ fontSize: '1rem' }}>
                Business Pinboard & Idea Canvas
              </h3>
              <div className="muted" style={{ fontSize: '0.76rem' }}>
                Drag cards to organize deals, supplier rates & targets — click "Send to DreamAI" to act on any note.
              </div>
            </div>
          </div>
          <button type="button" className="erp-btn erp-btn-sm" onClick={onClose}>
            <X size={14} /> Esc
          </button>
        </div>

        {/* Quick Add Bar */}
        <form
          onSubmit={handleAdd}
          style={{
            padding: '0.75rem 1rem',
            borderBottom: '1px solid var(--border-silver)',
            background: '#ffffff',
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <input
            className="erp-input"
            style={{ flex: '1 1 180px' }}
            placeholder="Card title (e.g. Call Fortis Hospital)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="erp-input"
            style={{ flex: '2 1 240px' }}
            placeholder="Details, rate, qty or idea..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <select
            className="erp-select"
            value={tag}
            onChange={(e) => setTag(e.target.value as PinboardNoteDto['tag'])}
          >
            <option value="IDEA">Idea</option>
            <option value="DEAL">Deal</option>
            <option value="SUPPLIER">Supplier</option>
            <option value="REORDER">Reorder</option>
            <option value="TARGET">Target</option>
          </select>
          <select
            className="erp-select"
            value={color}
            onChange={(e) => setColor(e.target.value as PinboardColor)}
          >
            <option value="amber">Amber</option>
            <option value="blue">Blue</option>
            <option value="green">Green</option>
            <option value="purple">Purple</option>
            <option value="slate">White</option>
          </select>
          <button type="submit" className="erp-btn erp-btn-primary erp-btn-sm">
            <Plus size={14} /> Pin Card
          </button>
        </form>

        {/* Dotted Grid Canvas */}
        <div
          ref={canvasRef}
          style={{
            flex: 1,
            position: 'relative',
            overflow: 'auto',
            backgroundColor: '#f8fafc',
            backgroundImage: 'radial-gradient(#cbd5e1 1.35px, transparent 1.35px)',
            backgroundSize: '22px 22px',
          }}
        >
          {notes.map((n) => {
            const theme = COLOR_MAP[n.color] ?? COLOR_MAP.amber;
            return (
              <div
                key={n.id}
                onPointerDown={(e) => handlePointerDown(e, n)}
                onPointerMove={handlePointerMove}
                onPointerUp={() => void handlePointerUp()}
                style={{
                  position: 'absolute',
                  left: n.x,
                  top: n.y,
                  width: 256,
                  background: theme.bg,
                  border: `1.5px solid ${theme.border}`,
                  borderRadius: 14,
                  padding: '0.75rem 0.85rem',
                  boxShadow: '0 6px 18px rgba(15, 23, 42, 0.08)',
                  cursor: 'grab',
                  userSelect: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: theme.badge }}>
                    <GripVertical size={13} /> {n.tag}
                  </span>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    style={{ padding: '2px 6px' }}
                    title="Delete Note"
                    onClick={async () => {
                      await api.deletePinboardNote(n.id);
                      setNotes((prev) => prev.filter((x) => x.id !== n.id));
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#18181b' }}>{n.title}</div>
                <div style={{ fontSize: '0.8rem', color: '#3f3f46', lineHeight: 1.4 }}>{n.body}</div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                    onClick={() => {
                      onSendToAi(`${n.title} — ${n.body}`);
                      onClose();
                    }}
                  >
                    <Sparkles size={11} /> Send to DreamAI
                  </button>
                </div>
              </div>
            );
          })}
          {notes.length === 0 && (
            <div style={{ padding: '3rem', textAlign: 'center' }} className="muted">
              Pin your first business idea, supplier quote note, or deal reminder above.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
