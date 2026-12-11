import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  BranchDto,
  CrmDealStage,
  CrmLeadDealDto,
  CustomerDto,
  ItemDto,
  SalesQuoteOrderDto,
} from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  api: ErpApiClient;
  activeBranchId: string;
  branches: BranchDto[];
  customers: CustomerDto[];
  items: ItemDto[];
  isReadOnly?: boolean;
  initialSubTab?: 'pipeline' | 'orders';
  onRefreshAll: () => void;
  onConvertedToInvoice: (invoiceNumber: string) => void;
}

const STAGES: CrmDealStage[] = ['NEW', 'QUALIFIED', 'QUOTED', 'NEGOTIATION', 'WON', 'LOST'];

const fmtInr = (paise: string | number) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const CrmPipelineView: React.FC<Props> = ({
  api,
  activeBranchId,
  branches,
  customers,
  items,
  isReadOnly = false,
  initialSubTab = 'pipeline',
  onRefreshAll,
  onConvertedToInvoice,
}) => {
  const [subTab, setSubTab] = useState<'pipeline' | 'orders'>(initialSubTab);
  const [leads, setLeads] = useState<CrmLeadDealDto[]>([]);
  const [orders, setOrders] = useState<SalesQuoteOrderDto[]>([]);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Add Lead Modal
  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadForm, setLeadForm] = useState({
    companyName: '',
    contactName: '',
    phone: '',
    city: 'Mumbai',
    gstin: '',
    source: 'DIRECT' as const,
    expectedInr: '50000',
    notes: '',
  });

  // Add Sales Quote / Order Modal
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({
    kind: 'QUOTE' as 'QUOTE' | 'ORDER',
    customerId: customers[0]?.id ?? '',
    dealId: '',
    notes: '',
    lines: [{ itemId: items[0]?.id ?? '', qty: 5, unitPriceInr: '320', discountPct: 0 }],
  });

  // Edit Lead / Deal & Edit Quote / Order Modals
  const [editingLead, setEditingLead] = useState<CrmLeadDealDto | null>(null);
  const [editLeadForm, setEditLeadForm] = useState({
    companyName: '',
    contactName: '',
    phone: '',
    city: '',
    gstin: '',
    expectedInr: '0',
    nextFollowUpDate: '',
    notes: '',
  });
  const [editingOrder, setEditingOrder] = useState<SalesQuoteOrderDto | null>(null);
  const [editOrderNotes, setEditOrderNotes] = useState('');
  const [editOrderValidUntil, setEditOrderValidUntil] = useState('');

  const loadData = async () => {
    try {
      const [l, o] = await Promise.all([api.listCrmLeads(), api.listSalesQuotesOrders()]);
      setLeads(l);
      setOrders(o);
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Failed to load CRM data' });
    }
  };

  useEffect(() => {
    void loadData();
  }, [api]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowLeadModal(false);
        setShowOrderModal(false);
        setEditingLead(null);
        setEditingOrder(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== 'ALL' && l.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        l.companyName.toLowerCase().includes(q) ||
        l.contactName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.city.toLowerCase().includes(q)
      );
    });
  }, [leads, search, stageFilter]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    });
  }, [orders, search]);

  const pipelineStats = useMemo(() => {
    const open = leads.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST');
    const totalPaise = open.reduce((acc, l) => acc + BigInt(l.expectedValuePaise || '0'), 0n);
    const wonCount = leads.filter((l) => l.stage === 'WON').length;
    return {
      openCount: open.length,
      pipelinePaise: totalPaise.toString(),
      wonCount,
      openQuotesOrders: orders.filter((o) => o.status !== 'INVOICED' && o.status !== 'CANCELLED').length,
    };
  }, [leads, orders]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCrmLead({
        companyName: leadForm.companyName,
        contactName: leadForm.contactName,
        phone: leadForm.phone,
        city: leadForm.city,
        gstin: leadForm.gstin || undefined,
        source: leadForm.source,
        expectedValuePaise: String(Math.round(Number(leadForm.expectedInr || 0) * 100)),
        notes: leadForm.notes || undefined,
      });
      setShowLeadModal(false);
      setLeadForm({
        companyName: '',
        contactName: '',
        phone: '',
        city: 'Mumbai',
        gstin: '',
        source: 'DIRECT',
        expectedInr: '50000',
        notes: '',
      });
      setMsg({ kind: 'ok', text: 'New Lead / Deal added to pipeline.' });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Could not create lead' });
    }
  };

  const handleMoveStage = async (leadId: string, stage: CrmDealStage) => {
    try {
      await api.updateCrmLeadStage(leadId, { stage });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Stage update failed' });
    }
  };

  const handleConvertLeadToQuote = async (lead: CrmLeadDealDto) => {
    try {
      const res = await api.convertCrmLead(lead.id);
      onRefreshAll();
      setOrderForm({
        kind: 'QUOTE',
        customerId: res.customer.id,
        dealId: lead.id,
        notes: `Quote for ${lead.code} (${lead.companyName})`,
        lines: [{ itemId: items[0]?.id ?? '', qty: 10, unitPriceInr: '320', discountPct: 0 }],
      });
      setSubTab('orders');
      setShowOrderModal(true);
      await loadData();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Could not convert lead' });
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const branchId = activeBranchId || branches[0]?.id;
      const created = await api.createSalesQuoteOrder({
        kind: orderForm.kind,
        customerId: orderForm.customerId,
        branchId,
        dealId: orderForm.dealId || undefined,
        notes: orderForm.notes || undefined,
        lines: orderForm.lines.map((l) => ({
          itemId: l.itemId,
          qty: Number(l.qty),
          unitPricePaise: String(Math.round(Number(l.unitPriceInr || 0) * 100)),
          discountPct: Number(l.discountPct || 0),
        })),
      });
      setShowOrderModal(false);
      setMsg({ kind: 'ok', text: `${created.orderNumber} created.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Could not create quote/order' });
    }
  };

  const handleConfirmOrder = async (id: string) => {
    try {
      const updated = await api.confirmSalesOrder(id);
      setMsg({ kind: 'ok', text: `${updated.orderNumber} confirmed as Sales Order.` });
      await loadData();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Confirm failed' });
    }
  };

  const handleConvertToInvoice = async (id: string) => {
    try {
      const res = await api.convertSalesOrderToInvoice(id, 'CREDIT');
      setMsg({ kind: 'ok', text: `Converted to GST Invoice ${res.invoice.invoiceNumber}!` });
      onRefreshAll();
      await loadData();
      onConvertedToInvoice(res.invoice.invoiceNumber);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Conversion failed' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="erp-panel">
        <div className="erp-panel-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 className="erp-panel-title" style={{ fontSize: '1.05rem' }}>CRM Pipeline, Sales Quotes & Orders</h1>
            <p className="muted" style={{ fontSize: '0.82rem', margin: '0.2rem 0 0' }}>
              Track leads from first enquiry to Sales Quote, Sales Order, and 1-click GST Invoice.
            </p>
          </div>
          {!isReadOnly && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button type="button" className="erp-btn" onClick={() => setShowLeadModal(true)}>
                <Plus size={14} /> New Lead / Deal
              </button>
              <button
                type="button"
                className="erp-btn erp-btn-primary"
                onClick={() => {
                  setOrderForm({
                    kind: 'QUOTE',
                    customerId: customers[0]?.id ?? '',
                    dealId: '',
                    notes: '',
                    lines: [{ itemId: items[0]?.id ?? '', qty: 5, unitPriceInr: '320', discountPct: 0 }],
                  });
                  setShowOrderModal(true);
                }}
              >
                <FileText size={14} /> New Sales Quote / Order
              </button>
            </div>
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

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem' }}>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Active Deals</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{pipelineStats.openCount}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>In pipeline</div>
        </div>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Pipeline Value</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{fmtInr(pipelineStats.pipelinePaise)}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>Expected revenue</div>
        </div>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Open Quotes & Orders</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{pipelineStats.openQuotesOrders}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>Ready to invoice</div>
        </div>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Deals Won</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{pipelineStats.wonCount}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>Closed won</div>
        </div>
      </div>

      {/* Sub-tabs + Search */}
      <div className="erp-panel" style={{ padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={subTab === 'pipeline' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
            onClick={() => setSubTab('pipeline')}
          >
            Leads & Deals ({leads.length})
          </button>
          <button
            type="button"
            className={subTab === 'orders' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
            onClick={() => setSubTab('orders')}
          >
            Sales Quotes & Orders ({orders.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#71717a' }} />
            <input
              className="erp-input"
              style={{ paddingLeft: 30, width: 240 }}
              placeholder="Search party, code, city..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {subTab === 'pipeline' && (
            <select
              className="erp-select"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
            >
              <option value="ALL">All Stages</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {subTab === 'pipeline' ? (
        <div className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>Deal Code</th>
                <th>Hospital / Party</th>
                <th>Contact & Source</th>
                <th>Stage</th>
                <th className="num">Est. Value</th>
                <th>Follow-Up</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((l) => (
                <tr
                  key={l.id}
                  className="clickable"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button, select')) return;
                    setEditingLead(l);
                    setEditLeadForm({
                      companyName: l.companyName,
                      contactName: l.contactName,
                      phone: l.phone,
                      city: l.city,
                      gstin: l.gstin ?? '',
                      expectedInr: String(Math.round(Number(l.expectedValuePaise || 0) / 100)),
                      nextFollowUpDate: l.nextFollowUpDate,
                      notes: l.notes ?? '',
                    });
                  }}
                >
                  <td className="mono">{l.code}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{l.companyName}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {l.city} {l.gstin ? `· ${l.gstin}` : ''}
                    </div>
                  </td>
                  <td>
                    <div>{l.contactName}</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {l.phone} · <span className="badge">{l.source}</span>
                    </div>
                  </td>
                  <td>
                    <select
                      className="erp-select"
                      disabled={isReadOnly}
                      value={l.stage}
                      onChange={(e) => void handleMoveStage(l.id, e.target.value as CrmDealStage)}
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">
                    <strong>{fmtInr(l.expectedValuePaise)}</strong>
                    <div className="muted" style={{ fontSize: 11 }}>{l.probabilityPct}% prob.</div>
                  </td>
                  <td className="mono">{l.nextFollowUpDate}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {!isReadOnly && (
                        <button
                          type="button"
                          className="erp-btn erp-btn-sm"
                          title="Convert to Customer & Create Quote"
                          onClick={() => void handleConvertLeadToQuote(l)}
                        >
                          <UserPlus size={12} /> Quote
                        </button>
                      )}
                      <button
                        type="button"
                        className="erp-btn erp-btn-sm"
                        title="Copy WhatsApp follow-up"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            `Namaste ${l.contactName}, following up on your requirement with ${l.companyName} (${l.code}). Would you like us to share the updated GST quotation?`,
                          );
                          setMsg({ kind: 'ok', text: `WhatsApp follow-up copied for ${l.companyName}.` });
                        }}
                      >
                        <Copy size={12} /> WA
                      </button>
                      {!isReadOnly && (
                        <button
                          type="button"
                          className="erp-btn erp-btn-sm"
                          onClick={() => void api.deleteCrmLead(l.id).then(loadData)}
                          title="Delete Lead"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLeads.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24 }} className="muted">
                    No matching leads or deals.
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
                <th>Doc #</th>
                <th>Type</th>
                <th>Customer</th>
                <th>Items</th>
                <th className="num">Total (incl. GST)</th>
                <th>Status</th>
                <th>Next Step</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((o) => (
                <tr
                  key={o.id}
                  className="clickable"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    setEditingOrder(o);
                    setEditOrderNotes(o.notes ?? '');
                    setEditOrderValidUntil(o.validUntil ?? '');
                  }}
                >
                  <td className="mono">{o.orderNumber}</td>
                  <td>
                    <span className="badge">{o.kind}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{o.customerName}</div>
                    {o.customerGstin && <div className="muted mono" style={{ fontSize: 11 }}>{o.customerGstin}</div>}
                  </td>
                  <td>{o.lines.map((ln) => `${ln.itemName} × ${ln.qty}`).join(', ')}</td>
                  <td className="num">
                    <strong>{fmtInr(o.totalPaise)}</strong>
                  </td>
                  <td>
                    <span className={`badge ${o.status === 'INVOICED' ? 'badge-ok' : ''}`}>{o.status}</span>
                    {o.linkedInvoiceNumber && (
                      <div className="muted mono" style={{ fontSize: 11 }}>{o.linkedInvoiceNumber}</div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {!isReadOnly && o.kind === 'QUOTE' && o.status === 'QUOTE_SENT' && (
                        <button type="button" className="erp-btn erp-btn-sm" onClick={() => void handleConfirmOrder(o.id)}>
                          <CheckCircle2 size={12} /> Confirm Order
                        </button>
                      )}
                      {!isReadOnly && o.status !== 'INVOICED' && o.status !== 'CANCELLED' && (
                        <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => void handleConvertToInvoice(o.id)}>
                          Convert to GST Bill <ArrowRight size={12} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 24 }} className="muted">
                    No Sales Quotes or Orders yet. Click "New Sales Quote / Order" to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal: New Lead / Deal */}
      {showLeadModal && (
        <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowLeadModal(false)}>
          <div className="erp-modal" style={{ maxWidth: 520 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Add New Lead / B2B Deal</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowLeadModal(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="erp-modal-body" style={{ display: 'grid', gap: 12 }}>
              <div className="field">
                <label>Hospital / Company Name *</label>
                <input
                  className="erp-input"
                  required
                  autoFocus
                  value={leadForm.companyName}
                  onChange={(e) => setLeadForm({ ...leadForm, companyName: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Contact Person *</label>
                  <input
                    className="erp-input"
                    required
                    value={leadForm.contactName}
                    onChange={(e) => setLeadForm({ ...leadForm, contactName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp *</label>
                  <input
                    className="erp-input"
                    required
                    value={leadForm.phone}
                    onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>City</label>
                  <input
                    className="erp-input"
                    value={leadForm.city}
                    onChange={(e) => setLeadForm({ ...leadForm, city: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Source</label>
                  <select
                    className="erp-select"
                    value={leadForm.source}
                    onChange={(e) => setLeadForm({ ...leadForm, source: e.target.value as typeof leadForm.source })}
                  >
                    <option value="DIRECT">Direct</option>
                    <option value="REFERRAL">Referral</option>
                    <option value="INDIAMART">IndiaMART</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="FIELD_VISIT">Field Visit</option>
                  </select>
                </div>
                <div className="field">
                  <label>Est. Deal Value (₹)</label>
                  <input
                    className="erp-input"
                    type="number"
                    min="0"
                    value={leadForm.expectedInr}
                    onChange={(e) => setLeadForm({ ...leadForm, expectedInr: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setShowLeadModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="erp-btn erp-btn-primary">
                  Save Lead / Deal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New Sales Quote / Order */}
      {showOrderModal && (
        <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowOrderModal(false)}>
          <div className="erp-modal" style={{ maxWidth: 640 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Create Sales Quote / Sales Order</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowOrderModal(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="erp-modal-body" style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                <div className="field">
                  <label>Document Type</label>
                  <select
                    className="erp-select"
                    value={orderForm.kind}
                    onChange={(e) => setOrderForm({ ...orderForm, kind: e.target.value as 'QUOTE' | 'ORDER' })}
                  >
                    <option value="QUOTE">Sales Quote (Estimate)</option>
                    <option value="ORDER">Confirmed Sales Order</option>
                  </select>
                </div>
                <div className="field">
                  <label>Customer *</label>
                  <select
                    className="erp-select"
                    required
                    value={orderForm.customerId}
                    onChange={(e) => setOrderForm({ ...orderForm, customerId: e.target.value })}
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label className="field-label" style={{ margin: 0 }}>Line Items</label>
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    onClick={() =>
                      setOrderForm({
                        ...orderForm,
                        lines: [
                          ...orderForm.lines,
                          { itemId: items[0]?.id ?? '', qty: 1, unitPriceInr: '320', discountPct: 0 },
                        ],
                      })
                    }
                  >
                    + Add Line
                  </button>
                </div>
                {orderForm.lines.map((ln, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 70px 90px 70px', gap: 8, marginBottom: 6 }}>
                    <select
                      className="erp-select"
                      value={ln.itemId}
                      onChange={(e) => {
                        const next = [...orderForm.lines];
                        next[idx] = { ...ln, itemId: e.target.value };
                        setOrderForm({ ...orderForm, lines: next });
                      }}
                    >
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} ({it.sku})
                        </option>
                      ))}
                    </select>
                    <input
                      className="erp-input"
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={ln.qty}
                      onChange={(e) => {
                        const next = [...orderForm.lines];
                        next[idx] = { ...ln, qty: Number(e.target.value) };
                        setOrderForm({ ...orderForm, lines: next });
                      }}
                    />
                    <input
                      className="erp-input"
                      type="number"
                      min="0"
                      placeholder="Rate ₹"
                      value={ln.unitPriceInr}
                      onChange={(e) => {
                        const next = [...orderForm.lines];
                        next[idx] = { ...ln, unitPriceInr: e.target.value };
                        setOrderForm({ ...orderForm, lines: next });
                      }}
                    />
                    <input
                      className="erp-input"
                      type="number"
                      min="0"
                      max="100"
                      placeholder="Disc%"
                      value={ln.discountPct}
                      onChange={(e) => {
                        const next = [...orderForm.lines];
                        next[idx] = { ...ln, discountPct: Number(e.target.value) };
                        setOrderForm({ ...orderForm, lines: next });
                      }}
                    />
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setShowOrderModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="erp-btn erp-btn-primary">
                  Save {orderForm.kind === 'QUOTE' ? 'Sales Quote' : 'Sales Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Lead / Deal */}
      {editingLead && (
        <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setEditingLead(null)}>
          <div className="erp-modal" style={{ maxWidth: 560 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Edit Lead / Deal — {editingLead.code}</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingLead(null)}>
                <X size={14} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.updateCrmLead(editingLead.id, {
                  companyName: editLeadForm.companyName,
                  contactName: editLeadForm.contactName,
                  phone: editLeadForm.phone,
                  city: editLeadForm.city,
                  gstin: editLeadForm.gstin || undefined,
                  expectedValuePaise: String(Math.round(Number(editLeadForm.expectedInr || 0) * 100)),
                  nextFollowUpDate: editLeadForm.nextFollowUpDate,
                  notes: editLeadForm.notes,
                });
                setEditingLead(null);
                setMsg({ kind: 'ok', text: `${editingLead.code} updated.` });
                await loadData();
              }}
              className="erp-modal-body"
              style={{ display: 'grid', gap: 12 }}
            >
              <div className="field">
                <label>Hospital / Company Name *</label>
                <input
                  className="erp-input"
                  required
                  autoFocus
                  disabled={isReadOnly}
                  value={editLeadForm.companyName}
                  onChange={(e) => setEditLeadForm({ ...editLeadForm, companyName: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Contact Person *</label>
                  <input
                    className="erp-input"
                    required
                    disabled={isReadOnly}
                    value={editLeadForm.contactName}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, contactName: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Phone / WhatsApp *</label>
                  <input
                    className="erp-input"
                    required
                    disabled={isReadOnly}
                    value={editLeadForm.phone}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, phone: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>City</label>
                  <input
                    className="erp-input"
                    disabled={isReadOnly}
                    value={editLeadForm.city}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, city: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Est. Value (₹)</label>
                  <input
                    className="erp-input mono"
                    type="number"
                    disabled={isReadOnly}
                    value={editLeadForm.expectedInr}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, expectedInr: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Next Follow-Up</label>
                  <input
                    className="erp-input mono"
                    type="date"
                    disabled={isReadOnly}
                    value={editLeadForm.nextFollowUpDate}
                    onChange={(e) => setEditLeadForm({ ...editLeadForm, nextFollowUpDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label>Notes</label>
                <input
                  className="erp-input"
                  disabled={isReadOnly}
                  value={editLeadForm.notes}
                  onChange={(e) => setEditLeadForm({ ...editLeadForm, notes: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setEditingLead(null)}>
                  Close
                </button>
                {!isReadOnly && (
                  <button type="submit" className="erp-btn erp-btn-primary">
                    Save Changes
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View / Edit Sales Quote / Order */}
      {editingOrder && (
        <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setEditingOrder(null)}>
          <div className="erp-modal" style={{ maxWidth: 620 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">{editingOrder.orderNumber} — {editingOrder.customerName}</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingOrder(null)}>
                <X size={14} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.updateSalesQuoteOrder(editingOrder.id, {
                  validUntil: editOrderValidUntil || undefined,
                  notes: editOrderNotes,
                });
                setEditingOrder(null);
                setMsg({ kind: 'ok', text: `${editingOrder.orderNumber} updated.` });
                await loadData();
              }}
              className="erp-modal-body"
              style={{ display: 'grid', gap: 12 }}
            >
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {editingOrder.lines.map((ln) => (
                    <tr key={ln.id}>
                      <td>{ln.itemName}</td>
                      <td className="num mono">{ln.qty}</td>
                      <td className="num mono">{fmtInr(ln.unitPricePaise)}</td>
                      <td className="num mono"><strong>{fmtInr(ln.lineTotalPaise)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                <div className="field">
                  <label>Valid Until</label>
                  <input
                    className="erp-input mono"
                    type="date"
                    disabled={isReadOnly}
                    value={editOrderValidUntil}
                    onChange={(e) => setEditOrderValidUntil(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Notes / Terms</label>
                  <input
                    className="erp-input"
                    disabled={isReadOnly}
                    value={editOrderNotes}
                    onChange={(e) => setEditOrderNotes(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="erp-btn" onClick={() => setEditingOrder(null)}>Close</button>
                {!isReadOnly && (
                  <button type="submit" className="erp-btn erp-btn-primary">Save Changes</button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
