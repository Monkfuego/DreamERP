import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Search, Truck, X } from 'lucide-react';
import type {
  DispatchChallanDto,
  SalesInvoiceDto,
  UnifiedOpsItemDto,
} from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  api: ErpApiClient;
  salesInvoices: SalesInvoiceDto[];
  isReadOnly?: boolean;
  onNavigate: (target: string) => void;
}

const fmtInr = (paise: string | number) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const UnifiedOpsView: React.FC<Props> = ({
  api,
  salesInvoices,
  isReadOnly = false,
  onNavigate,
}) => {
  const [subTab, setSubTab] = useState<'desk' | 'dispatch'>('desk');
  const [items, setItems] = useState<UnifiedOpsItemDto[]>([]);
  const [challans, setChallans] = useState<DispatchChallanDto[]>([]);
  const [flowFilter, setFlowFilter] = useState<'ALL' | 'ORDER_TO_CASH' | 'PROCURE_TO_PAY'>('ALL');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [form, setForm] = useState({
    salesInvoiceId: salesInvoices[0]?.id ?? '',
    carrierName: 'BlueDart Surface',
    trackingNumber: '',
    vehicleNumber: '',
    ewayBillNumber: '',
  });

  const load = async () => {
    try {
      const [d, c] = await Promise.all([api.getUnifiedOpsDesk(), api.listDispatchChallans()]);
      setItems(d);
      setChallans(c);
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Failed to load Operations Desk' });
    }
  };

  useEffect(() => {
    void load();
  }, [api]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDispatchModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (flowFilter !== 'ALL' && it.flow !== flowFilter) return false;
      if (!q) return true;
      return (
        it.refNumber.toLowerCase().includes(q) ||
        it.partyName.toLowerCase().includes(q) ||
        it.stageLabel.toLowerCase().includes(q)
      );
    });
  }, [items, flowFilter, search]);

  const handleCreateDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createDispatchChallan(form);
      setShowDispatchModal(false);
      setForm({
        salesInvoiceId: salesInvoices[0]?.id ?? '',
        carrierName: 'BlueDart Surface',
        trackingNumber: '',
        vehicleNumber: '',
        ewayBillNumber: '',
      });
      setMsg({ kind: 'ok', text: `Dispatch Challan ${created.challanNumber} created.` });
      setSubTab('dispatch');
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to create dispatch' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="erp-panel">
        <div className="erp-panel-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 className="erp-panel-title" style={{ fontSize: '1.05rem' }}>
              Unified Operations Desk & Dispatch Control
            </h1>
            <p className="muted" style={{ fontSize: '0.82rem', margin: '0.2rem 0 0' }}>
              One live queue across Sales Orders, Approvals, Stock Receipts, Dispatch Challans & Proof of Delivery.
            </p>
          </div>
          {!isReadOnly && salesInvoices.length > 0 && (
            <button
              type="button"
              className="erp-btn erp-btn-primary"
              onClick={() => {
                setForm({
                  salesInvoiceId: salesInvoices[0]?.id ?? '',
                  carrierName: 'BlueDart Surface',
                  trackingNumber: `LR-${Math.floor(100000 + Math.random() * 900000)}`,
                  vehicleNumber: '',
                  ewayBillNumber: '',
                });
                setShowDispatchModal(true);
              }}
            >
              <Plus size={14} /> New Dispatch Challan
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className={`erp-banner ${msg.kind === 'ok' ? 'erp-banner-ok' : 'erp-banner-err'}`}>
          <span>{msg.text}</span>
          <button type="button" className="erp-btn erp-btn-sm" onClick={() => setMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div
        className="erp-panel"
        style={{
          padding: '0.75rem 1rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={subTab === 'desk' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
            onClick={() => setSubTab('desk')}
          >
            Live Work Queue ({items.length})
          </button>
          <button
            type="button"
            className={subTab === 'dispatch' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
            onClick={() => setSubTab('dispatch')}
          >
            <Truck size={14} /> Dispatch & e-Way Bills ({challans.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#71717a' }} />
            <input
              className="erp-input"
              style={{ paddingLeft: 30, width: 220 }}
              placeholder="Search ref #, party, stage..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {subTab === 'desk' && (
            <select
              className="erp-select"
              value={flowFilter}
              onChange={(e) => setFlowFilter(e.target.value as typeof flowFilter)}
            >
              <option value="ALL">All Flows</option>
              <option value="ORDER_TO_CASH">Order-to-Cash (Sales)</option>
              <option value="PROCURE_TO_PAY">Procure-to-Pay (Purchase)</option>
            </select>
          )}
        </div>
      </div>

      {subTab === 'desk' ? (
        <div className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>Ref #</th>
                <th>Flow</th>
                <th>Party</th>
                <th>Current Stage</th>
                <th>Owner Role</th>
                <th className="num">Amount</th>
                <th>Next Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => (
                <tr key={it.id}>
                  <td className="mono">{it.refNumber}</td>
                  <td>
                    <span className="badge">
                      {it.flow === 'ORDER_TO_CASH' ? 'Sales' : 'Purchase'}
                    </span>
                  </td>
                  <td style={{ fontWeight: 600 }}>{it.partyName}</td>
                  <td>
                    <div>{it.stageLabel}</div>
                    {it.exceptionText && (
                      <span className="badge" style={{ background: '#fef3c7', color: '#b45309', marginTop: 2 }}>
                        {it.exceptionText}
                      </span>
                    )}
                  </td>
                  <td className="muted">{it.ownerRole}</td>
                  <td className="num mono">{fmtInr(it.amountPaise)}</td>
                  <td>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      onClick={() => {
                        if (it.nextActionLabel === 'Create Dispatch Challan' && !isReadOnly) {
                          const inv = salesInvoices.find((s) => s.invoiceNumber === it.refNumber);
                          if (inv) {
                            setForm({
                              salesInvoiceId: inv.id,
                              carrierName: 'BlueDart Surface',
                              trackingNumber: `LR-${Math.floor(100000 + Math.random() * 900000)}`,
                              vehicleNumber: '',
                              ewayBillNumber: '',
                            });
                            setShowDispatchModal(true);
                            return;
                          }
                        }
                        onNavigate(it.targetTab);
                      }}
                    >
                      {it.nextActionLabel} <ArrowRight size={12} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24 }} className="muted">
                    All orders and receipts are settled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>Challan #</th>
                <th>Invoice #</th>
                <th>Customer</th>
                <th>Carrier / LR #</th>
                <th>e-Way Bill / Vehicle</th>
                <th>Status</th>
                <th>POD Action</th>
              </tr>
            </thead>
            <tbody>
              {challans.map((dc) => (
                <tr key={dc.id}>
                  <td className="mono">{dc.challanNumber}</td>
                  <td className="mono">{dc.invoiceNumber}</td>
                  <td style={{ fontWeight: 600 }}>{dc.customerName}</td>
                  <td>
                    <div>{dc.carrierName}</div>
                    <div className="muted mono" style={{ fontSize: 12 }}>{dc.trackingNumber}</div>
                  </td>
                  <td className="mono" style={{ fontSize: 12 }}>
                    {dc.ewayBillNumber || '—'} {dc.vehicleNumber ? `· ${dc.vehicleNumber}` : ''}
                  </td>
                  <td>
                    <span className={`badge ${dc.status === 'DELIVERED' ? 'badge-ok' : ''}`}>
                      {dc.status}
                    </span>
                    {dc.podNotes && (
                      <div className="muted" style={{ fontSize: 11 }}>{dc.podNotes}</div>
                    )}
                  </td>
                  <td>
                    {!isReadOnly && dc.status !== 'DELIVERED' && (
                      <button
                        type="button"
                        className="erp-btn erp-btn-primary erp-btn-sm"
                        onClick={async () => {
                          await api.markChallanDelivered(dc.id, 'Signed POD received');
                          setMsg({ kind: 'ok', text: `${dc.challanNumber} marked Delivered (POD).` });
                          await load();
                        }}
                      >
                        <CheckCircle2 size={12} /> Mark Delivered
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {challans.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24 }} className="muted">
                    No dispatch challans yet. Create one from a posted Sales Invoice.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showDispatchModal && (
        <div
          className="erp-modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setShowDispatchModal(false)}
        >
          <div className="erp-modal" style={{ maxWidth: 500 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Create Dispatch Challan & e-Way Bill</h3>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => setShowDispatchModal(false)}
              >
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleCreateDispatch} className="erp-modal-body" style={{ display: 'grid', gap: 12 }}>
              <div className="field">
                <label>Sales Invoice *</label>
                <select
                  className="erp-select"
                  required
                  value={form.salesInvoiceId}
                  onChange={(e) => setForm({ ...form, salesInvoiceId: e.target.value })}
                >
                  {salesInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Transporter / Carrier *</label>
                  <input
                    className="erp-input"
                    required
                    value={form.carrierName}
                    onChange={(e) => setForm({ ...form, carrierName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>LR / Tracking # *</label>
                  <input
                    className="erp-input mono"
                    required
                    value={form.trackingNumber}
                    onChange={(e) => setForm({ ...form, trackingNumber: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Vehicle #</label>
                  <input
                    className="erp-input mono"
                    placeholder="MH-02-AB-1234"
                    value={form.vehicleNumber}
                    onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>e-Way Bill # (12-digit)</label>
                  <input
                    className="erp-input mono"
                    placeholder="Optional"
                    value={form.ewayBillNumber}
                    onChange={(e) => setForm({ ...form, ewayBillNumber: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setShowDispatchModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="erp-btn erp-btn-primary">
                  Issue Dispatch Challan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
