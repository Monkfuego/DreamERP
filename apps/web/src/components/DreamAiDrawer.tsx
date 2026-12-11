import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Copy,
  Check,
  MessageSquare,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { AiInsightDto, AiQueryResponseDto } from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  open: boolean;
  api: ErpApiClient;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const QUICK_PROMPTS = [
  'Who owes us money?',
  'Any batches expiring soon?',
  'CRM pipeline & open quotes?',
  'Business P&L snapshot',
];

export const DreamAiDrawer: React.FC<Props> = ({ open, api, onClose, onNavigate }) => {
  const [insights, setInsights] = useState<AiInsightDto[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AiQueryResponseDto | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    api.getAiInsights().then(setInsights).catch(() => {});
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

  const runQuery = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setLoading(true);
    try {
      const res = await api.askAi(trimmed);
      setResponse(res);
    } finally {
      setLoading(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div
      className="erp-modal-backdrop"
      style={{ justifyContent: 'flex-end', alignItems: 'stretch', padding: 0 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        aria-label="DreamAI Business Assistant"
        style={{
          width: 'min(440px, 96vw)',
          background: '#ffffff',
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          borderLeft: '1px solid #e4e4e7',
          boxShadow: '-12px 0 32px rgba(15,23,42,0.12)',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e4e4e7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="cat-icon-pill purple">
              <Sparkles size={15} />
            </span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: '#18181b' }}>
                DreamAI Business Assistant
              </div>
              <div style={{ fontSize: 11.5, color: '#71717a' }}>
                Live insights, alerts & WhatsApp drafts · Esc to close
              </div>
            </div>
          </div>
          <button type="button" className="erp-btn erp-btn-sm" onClick={onClose} aria-label="Close DreamAI">
            <X size={14} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Ask DreamAI */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#52525b', marginBottom: 8 }}>
              Ask about your live business data
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runQuery(query);
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                className="erp-input"
                autoFocus
                placeholder="Ask: receivables, expiring stock, CRM deals..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="erp-btn erp-btn-primary" type="submit" disabled={loading}>
                <Send size={13} />
                {loading ? '...' : 'Ask'}
              </button>
            </form>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="erp-btn erp-btn-sm"
                  onClick={() => void runQuery(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* AI Response */}
          {response && (
            <div
              style={{
                border: '1px solid #d4d4d8',
                borderRadius: 12,
                padding: 14,
                background: '#fafafa',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 13.5, color: '#18181b', lineHeight: 1.5 }}>{response.answer}</div>
              {response.metrics && response.metrics.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
                  {response.metrics.map((m) => (
                    <div
                      key={m.label}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #e4e4e7',
                        borderRadius: 8,
                        padding: '8px 10px',
                      }}
                    >
                      <div style={{ fontSize: 11, color: '#71717a' }}>{m.label}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: '#18181b', marginTop: 2 }}>
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {response.whatsappDraft && (
                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: 8,
                    padding: 10,
                    fontSize: 12,
                    color: '#166534',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MessageSquare size={12} /> Ready-to-send WhatsApp Reminder
                    </strong>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      onClick={() => copyText('resp-wa', response.whatsappDraft!)}
                    >
                      {copiedId === 'resp-wa' ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === 'resp-wa' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <div>{response.whatsappDraft}</div>
                </div>
              )}
              {response.suggestedTab && (
                <div>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    onClick={() => {
                      onNavigate(response.suggestedTab!);
                      onClose();
                    }}
                  >
                    {response.suggestedActionLabel || 'Open Screen'} <ArrowRight size={12} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Proactive Insights */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#52525b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
              Proactive Alerts ({insights.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {insights.map((ins) => (
                <div
                  key={ins.id}
                  style={{
                    border: '1px solid #e4e4e7',
                    borderRadius: 12,
                    padding: 12,
                    background: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13, color: '#18181b', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle
                        size={14}
                        color={ins.severity === 'CRITICAL' ? '#dc2626' : ins.severity === 'WARNING' ? '#d97706' : '#2563eb'}
                      />
                      {ins.title}
                    </span>
                    <span className="badge">{ins.category}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#52525b' }}>{ins.summary}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      onClick={() => {
                        onNavigate(ins.targetTab);
                        onClose();
                      }}
                    >
                      {ins.recommendedActionLabel} <ArrowRight size={12} />
                    </button>
                    {ins.whatsappTemplate && (
                      <button
                        type="button"
                        className="erp-btn erp-btn-sm"
                        onClick={() => copyText(ins.id, ins.whatsappTemplate!)}
                      >
                        {copiedId === ins.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedId === ins.id ? 'WhatsApp Copied' : 'Copy WhatsApp Reminder'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {insights.length === 0 && (
                <div className="muted" style={{ fontSize: 13 }}>
                  Everything looks healthy — no urgent anomalies detected.
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
