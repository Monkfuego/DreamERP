import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  MessageSquare,
  Play,
  Send,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AiActionRunDto,
  AiActionStatsDto,
  AiInsightDto,
  AiQueryResponseDto,
} from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  open: boolean;
  api: ErpApiClient;
  initialCommand?: string | null;
  onClearInitialCommand?: () => void;
  onRefreshAll?: () => void;
  onClose: () => void;
  onNavigate: (tab: string) => void;
}

const QUICK_PROMPTS = [
  'Who owes us money?',
  'Any batches expiring soon?',
  'CRM pipeline & open quotes?',
  'Business P&L snapshot',
];

const ACTION_EXAMPLES = [
  'Add lead Metro Care Hospital 120000',
  'Reorder 40 Nitrile Gloves',
  'Create quote for Apollo City Hospital 10 Nitrile Gloves',
  'Record electricity expense Adani Electricity 1800',
];

export const DreamAiDrawer: React.FC<Props> = ({
  open,
  api,
  initialCommand,
  onClearInitialCommand,
  onRefreshAll,
  onClose,
  onNavigate,
}) => {
  const [tab, setTab] = useState<'qa' | 'actions'>('qa');
  const [insights, setInsights] = useState<AiInsightDto[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AiQueryResponseDto | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [command, setCommand] = useState('');
  const [runs, setRuns] = useState<AiActionRunDto[]>([]);
  const [stats, setStats] = useState<AiActionStatsDto>({
    totalRuns: 0,
    executedCount: 0,
    proposedCount: 0,
    humanEditedCount: 0,
  });
  const [editingRunId, setEditingRunId] = useState<string | null>(null);
  const [draftPayload, setDraftPayload] = useState<Record<string, string | number>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadAllAi = async () => {
    try {
      const [ins, r, st] = await Promise.all([
        api.getAiInsights(),
        api.listAiRuns(),
        api.getAiRunStats(),
      ]);
      setInsights(ins);
      setRuns(r);
      setStats(st);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadAllAi();
  }, [open, api]);

  useEffect(() => {
    if (open && initialCommand) {
      setTab('actions');
      setCommand(initialCommand);
      void api.proposeAiAction(initialCommand, false).then(async (created) => {
        setActionMsg(`Proposed ${created.runNumber}: review, edit, or execute below.`);
        onClearInitialCommand?.();
        await loadAllAi();
      });
    }
  }, [open, initialCommand]);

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

  const handlePropose = async (autoExecute: boolean) => {
    const trimmed = command.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await api.proposeAiAction(trimmed, autoExecute);
      setCommand('');
      setActionMsg(
        res.status === 'EXECUTED'
          ? `${res.runNumber} executed (${res.resultRef}).`
          : `${res.runNumber} proposed — edit fields or Approve & Execute.`,
      );
      if (res.status === 'EXECUTED') onRefreshAll?.();
      await loadAllAi();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'AI action failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async (runId: string) => {
    try {
      await api.editAiRun(runId, draftPayload);
      setEditingRunId(null);
      setActionMsg('Human edits saved on AI run.');
      await loadAllAi();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Failed to save edit');
    }
  };

  const handleExecute = async (runId: string) => {
    try {
      const res = await api.executeAiRun(runId);
      setActionMsg(`${res.runNumber} executed -> ${res.resultRef}`);
      onRefreshAll?.();
      await loadAllAi();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Execution failed');
    }
  };

  const handleReject = async (runId: string) => {
    try {
      await api.rejectAiRun(runId);
      await loadAllAi();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : 'Reject failed');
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
          width: 'min(490px, 96vw)',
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
                {stats.executedCount} completed · {stats.humanEditedCount} updated by staff · Esc to close
              </div>
            </div>
          </div>
          <button type="button" className="erp-btn erp-btn-sm" onClick={onClose} aria-label="Close DreamAI">
            <X size={14} />
          </button>
        </div>

        {/* Mode Switch */}
        <div style={{ padding: '10px 20px', borderBottom: '1px solid #e4e4e7', display: 'flex', gap: 8, background: '#ffffff' }}>
          <button
            type="button"
            className={tab === 'qa' ? 'erp-btn erp-btn-primary erp-btn-sm' : 'erp-btn erp-btn-sm'}
            onClick={() => setTab('qa')}
          >
            Insights & Q&A ({insights.length})
          </button>
          <button
            type="button"
            className={tab === 'actions' ? 'erp-btn erp-btn-primary erp-btn-sm' : 'erp-btn erp-btn-sm'}
            onClick={() => setTab('actions')}
          >
            Task Queue ({stats.totalRuns})
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {tab === 'qa' ? (
            <>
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
                    style={{ flex: 1, minWidth: 0 }}
                    autoFocus
                    placeholder="Ask: receivables, expiring stock, deals..."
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
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Stats Strip */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <div style={{ background: '#fafafa', border: '1px solid #e4e4e7', borderRadius: 10, padding: '8px 10px' }}>
                  <div style={{ fontSize: 11, color: '#71717a' }}>Total Tasks</div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{stats.totalRuns}</div>
                </div>
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '8px 10px' }}>
                  <div style={{ fontSize: 11, color: '#166534' }}>Completed</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#166534' }}>{stats.executedCount}</div>
                </div>
                <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '8px 10px' }}>
                  <div style={{ fontSize: 11, color: '#1d4ed8' }}>Updated by Staff</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#1d4ed8' }}>{stats.humanEditedCount}</div>
                </div>
              </div>

              {/* Command Input */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#52525b', marginBottom: 6 }}>
                  Tell DreamAI what to do in plain English
                </div>
                <textarea
                  className="erp-input"
                  rows={3}
                  style={{ width: '100%', boxSizing: 'border-box', minHeight: 74, resize: 'vertical' }}
                  placeholder="e.g. Add lead Medanta Lucknow 150000 · Reorder 50 Nitrile Gloves · Record electricity expense Adani 1800"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    disabled={loading || !command.trim()}
                    onClick={() => void handlePropose(false)}
                  >
                    <Edit3 size={12} /> Draft for Review
                  </button>
                  <button
                    type="button"
                    className="erp-btn erp-btn-primary erp-btn-sm"
                    disabled={loading || !command.trim()}
                    onClick={() => void handlePropose(true)}
                  >
                    <Play size={12} /> Do It Now
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {ACTION_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className="erp-btn erp-btn-sm"
                      style={{ fontSize: '0.72rem' }}
                      onClick={() => setCommand(ex)}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              {actionMsg && (
                <div className="erp-banner erp-banner-ok" style={{ fontSize: 12.5 }}>
                  <span>{actionMsg}</span>
                  <button type="button" className="erp-btn erp-btn-sm" onClick={() => setActionMsg(null)}>OK</button>
                </div>
              )}

              {/* Persisted Run History & Human Editor */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {runs.map((run) => {
                  const isEditing = editingRunId === run.id;
                  return (
                    <div
                      key={run.id}
                      style={{
                        border: '1px solid #e4e4e7',
                        borderRadius: 12,
                        padding: 12,
                        background: run.status === 'EXECUTED' ? '#f8fafc' : '#ffffff',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{run.runNumber}</span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: 99,
                              background: run.actorType === 'HUMAN_EDITED' ? '#eff6ff' : '#f4f4f5',
                              color: run.actorType === 'HUMAN_EDITED' ? '#1d4ed8' : '#52525b',
                            }}
                          >
                            {run.actorType === 'HUMAN_EDITED' ? 'Reviewed & Updated' : 'Assistant Draft'}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: 99,
                              background:
                                run.status === 'EXECUTED'
                                  ? '#dcfce7'
                                  : run.status === 'REJECTED'
                                    ? '#fee2e2'
                                    : '#fef3c7',
                              color:
                                run.status === 'EXECUTED'
                                  ? '#166534'
                                  : run.status === 'REJECTED'
                                    ? '#991b1b'
                                    : '#92400e',
                            }}
                          >
                            {run.status === 'EXECUTED'
                              ? 'Completed'
                              : run.status === 'REJECTED'
                                ? 'Cancelled'
                                : 'Needs Approval'}
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#18181b' }}>{run.summary}</div>
                      {run.resultRef && (
                        <div style={{ fontSize: 12, color: '#047857', fontWeight: 600 }}>
                          Created Record: <span className="mono">{run.resultRef}</span>
                        </div>
                      )}

                      {isEditing ? (
                        <div style={{ display: 'grid', gap: 6, background: '#fafafa', padding: 8, borderRadius: 8 }}>
                          {Object.entries(draftPayload).map(([k, v]) => (
                            <div key={k} style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 6, alignItems: 'center' }}>
                              <span className="mono" style={{ fontSize: 11, color: '#52525b' }}>{k}</span>
                              <input
                                className="erp-input"
                                style={{ padding: '4px 8px', fontSize: 12 }}
                                value={String(v)}
                                onChange={(e) =>
                                  setDraftPayload({
                                    ...draftPayload,
                                    [k]: typeof v === 'number' ? Number(e.target.value) : e.target.value,
                                  })
                                }
                              />
                            </div>
                          ))}
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingRunId(null)}>Cancel</button>
                            <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => void handleSaveEdit(run.id)}>Save Changes</button>
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: '#52525b' }} className="mono">
                          {Object.entries(run.payload)
                            .filter(([k]) => !k.endsWith('Id'))
                            .map(([k, v]) => `${k}: ${v}`)
                            .join(' · ')}
                        </div>
                      )}

                      {run.status === 'PROPOSED' && !isEditing && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() => {
                              setEditingRunId(run.id);
                              setDraftPayload({ ...run.payload });
                            }}
                          >
                            <Edit3 size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary erp-btn-sm"
                            onClick={() => void handleExecute(run.id)}
                          >
                            <CheckCircle2 size={12} /> Approve & Do It
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() => void handleReject(run.id)}
                          >
                            <XCircle size={12} /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {runs.length === 0 && (
                  <div className="muted" style={{ fontSize: 12.5 }}>
                    No AI actions run yet. Try an example command above to propose, edit, and execute a workflow.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
