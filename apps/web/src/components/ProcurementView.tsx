import { useState } from 'react';
import { Check, FilePlus2, PackageCheck, Search, Sparkles, X } from 'lucide-react';
import type {
  BranchDto,
  CreateGrnRequest,
  CreateQuoteRequest,
  DocumentExtractionRequest,
  DocumentExtractionResultDto,
  ItemDto,
  PurchaseOrderDto,
  SupplierDto,
  SupplierQuoteDto,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface ProcurementViewProps {
  mode: 'quotes' | 'purchase-orders';
  quotes: SupplierQuoteDto[];
  purchaseOrders: PurchaseOrderDto[];
  suppliers: SupplierDto[];
  items: ItemDto[];
  branches: BranchDto[];
  activeBranchId: string;
  onCreateQuote: (req: CreateQuoteRequest) => Promise<void>;
  onApproveQuote: (quoteId: string) => Promise<void>;
  onCreatePoFromQuote: (quoteId: string, branchId: string) => Promise<void>;
  onApprovePo: (poId: string) => Promise<void>;
  onQuickReceivePo: (req: CreateGrnRequest) => Promise<void>;
  onExtractDocument: (req: DocumentExtractionRequest) => Promise<DocumentExtractionResultDto>;
  onGoToGrn: () => void;
}

export function ProcurementView({
  mode,
  quotes,
  purchaseOrders,
  suppliers,
  items,
  branches,
  activeBranchId,
  onCreateQuote,
  onApproveQuote,
  onCreatePoFromQuote,
  onApprovePo,
  onQuickReceivePo,
  onExtractDocument,
  onGoToGrn,
}: ProcurementViewProps) {
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [quoteNumber, setQuoteNumber] = useState(`QT-2026-${Math.floor(100 + Math.random() * 899)}`);
  const [leadTimeDays, setLeadTimeDays] = useState('4');
  const [freightTerms, setFreightTerms] = useState('Ex-Works (Freight Extra)');
  const [estFreightRs, setEstFreightRs] = useState('1200');
  const [itemId, setItemId] = useState(items[0]?.id ?? '');
  const [qty, setQty] = useState('50');
  const [unitPriceRs, setUnitPriceRs] = useState('240');
  const [submitting, setSubmitting] = useState(false);

  // Filter & Inspector state
  const [poFilter, setPoFilter] = useState<'ALL' | 'PENDING_APPROVAL' | 'APPROVED' | 'RECEIVED'>('ALL');
  const [tableQuery, setTableQuery] = useState('');
  const [inspectedPo, setInspectedPo] = useState<PurchaseOrderDto | null>(null);
  const [showExtractor, setShowExtractor] = useState(false);
  const [rawQuoteText, setRawQuoteText] = useState('QT-2026-881 MedLine Surgicals\nSURG-GLV-NIT-M | 100 | 238.00\nSURG-IVC-20G | 50 | 470.00');
  const [extractedResult, setExtractedResult] = useState<DocumentExtractionResultDto | null>(null);

  async function handleQuoteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supplierId || !itemId) return;
    setSubmitting(true);
    try {
      await onCreateQuote({
        supplierId,
        quoteNumber,
        leadTimeDays: Number(leadTimeDays) || 3,
        freightTerms,
        estimatedFreightPaise: paiseFromRupeesInput(estFreightRs),
        lines: [
          {
            itemId,
            qty: Number(qty) || 1,
            unitPricePaise: paiseFromRupeesInput(unitPriceRs),
          },
        ],
      });
      setShowQuoteModal(false);
      setQuoteNumber(`QT-2026-${Math.floor(100 + Math.random() * 899)}`);
    } finally {
      setSubmitting(false);
    }
  }

  if (mode === 'quotes') {
    const filteredQuotes = quotes.filter((q) => {
      if (!tableQuery.trim()) return true;
      const needle = tableQuery.toLowerCase();
      return (
        q.quoteNumber.toLowerCase().includes(needle) ||
        q.supplierName.toLowerCase().includes(needle)
      );
    });

    return (
      <>
        <section className="erp-panel" aria-labelledby="quotes-heading">
          <div className="erp-panel-header">
            <h2 id="quotes-heading" className="erp-panel-title">
              Supplier Quotation Register & Landed-Cost Comparison
            </h2>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => setShowExtractor((v) => !v)}
              >
                <Sparkles size={13} />
                {showExtractor ? 'Hide Quote Reader' : 'Smart Quote Reader'}
              </button>
              <button
                type="button"
                className="erp-btn erp-btn-primary erp-btn-sm"
                onClick={() => {
                  if (!supplierId && suppliers[0]) setSupplierId(suppliers[0].id);
                  if (!itemId && items[0]) setItemId(items[0].id);
                  setShowQuoteModal(true);
                }}
              >
                <FilePlus2 size={14} />
                Capture Supplier Quote
              </button>
            </div>
          </div>
          {showExtractor && (
            <div className="erp-panel-body" style={{ borderBottom: '1px solid var(--border-silver)', background: 'var(--bg-app)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Paste Supplier Quote Text / Email / CSV (Human-Review Before Saving)
              </div>
              <textarea
                rows={3}
                className="erp-input mono"
                value={rawQuoteText}
                onChange={(e) => setRawQuoteText(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="erp-btn erp-btn-primary erp-btn-sm"
                  onClick={async () => {
                    const res = await onExtractDocument({ docType: 'SUPPLIER_QUOTE', rawText: rawQuoteText });
                    setExtractedResult(res);
                  }}
                >
                  Extract Quote Lines
                </button>
                {extractedResult && extractedResult.lines.length > 0 && (
                  <button
                    type="button"
                    className="erp-btn erp-btn-sm"
                    onClick={async () => {
                      const matchedLines = extractedResult.lines
                        .filter((l) => l.matchedItemId)
                        .map((l) => ({
                          itemId: l.matchedItemId!,
                          qty: l.qty,
                          unitPricePaise: l.unitPricePaise,
                        }));
                      if (matchedLines.length === 0 || !suppliers[0]) return;
                      await onCreateQuote({
                        supplierId: suppliers[0].id,
                        quoteNumber: extractedResult.detectedDocumentNumber ?? `QT-EXT-${Date.now().toString().slice(-4)}`,
                        leadTimeDays: 4,
                        freightTerms: 'Extracted (Human Verified)',
                        estimatedFreightPaise: '0',
                        lines: matchedLines,
                      });
                      setShowExtractor(false);
                      setExtractedResult(null);
                    }}
                  >
                    Save Verified Quote ({extractedResult.lines.filter((l) => l.matchedItemId).length} matched lines)
                  </button>
                )}
              </div>
              {extractedResult && (
                <div style={{ fontSize: '0.76rem', color: 'var(--ink-2)' }}>
                  Detected Doc: <strong className="mono">{extractedResult.detectedDocumentNumber ?? '—'}</strong> ·
                  Confidence: <strong>{Math.round(extractedResult.confidenceScore * 100)}%</strong> ·
                  Lines Found: <strong>{extractedResult.lines.length}</strong>
                </div>
              )}
            </div>
          )}
          <div className="table-toolbar">
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={13} style={{ position: 'absolute', left: '0.5rem', color: 'var(--ink-3)' }} />
              <input
                type="search"
                aria-label="Filter quotations"
                className="erp-input"
                style={{ paddingLeft: '1.7rem', width: '16rem' }}
                placeholder="Filter by quote # or supplier..."
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
              />
            </div>
            <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
              {filteredQuotes.length} quotation(s)
            </span>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Quote #</th>
                  <th>Ver</th>
                  <th>Supplier & Items</th>
                  <th>Lead Time</th>
                  <th>Freight Terms</th>
                  <th className="num">Base Value</th>
                  <th className="num">Est. Freight</th>
                  <th className="num">Total Landed</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuotes.map((q) => (
                  <tr key={q.id}>
                    <td className="mono">{q.quoteNumber}</td>
                    <td className="mono">v{q.version}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{q.supplierName}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>
                        {q.lines.map((l) => `${l.itemName} × ${l.qty}`).join(' · ')}
                      </div>
                    </td>
                    <td className="mono">{q.leadTimeDays ?? '—'} d</td>
                    <td>{q.freightTerms ?? '—'}</td>
                    <td className="num">{formatInr(q.totalBasePaise)}</td>
                    <td className="num">{formatInr(q.estimatedFreightPaise)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {formatInr(q.totalLandedPaise)}
                    </td>
                    <td>
                      <StatusStamp status={q.status} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {q.status !== 'APPROVED' && (
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() => void onApproveQuote(q.id)}
                          >
                            <Check size={13} />
                            Approve
                          </button>
                        )}
                        {q.status === 'APPROVED' && (
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary erp-btn-sm"
                            onClick={() =>
                              void onCreatePoFromQuote(q.id, activeBranchId || branches[0]?.id)
                            }
                          >
                            Raise PO
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {showQuoteModal && (
          <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quote-modal-title">
            <form className="erp-modal" onSubmit={(e) => void handleQuoteSubmit(e)}>
              <div className="erp-modal-header">
                <h3 id="quote-modal-title" className="erp-panel-title">
                  Capture Supplier Quotation
                </h3>
                <button
                  type="button"
                  className="erp-btn erp-btn-sm erp-btn-icon"
                  aria-label="Close modal"
                  onClick={() => setShowQuoteModal(false)}
                >
                  <X size={14} />
                </button>
              </div>
              <div className="erp-modal-body">
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="q-supplier">Supplier</label>
                    <select
                      id="q-supplier"
                      className="erp-select"
                      value={supplierId}
                      onChange={(e) => setSupplierId(e.target.value)}
                    >
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="q-num">Quote Number</label>
                    <input
                      id="q-num"
                      className="erp-input mono"
                      value={quoteNumber}
                      onChange={(e) => setQuoteNumber(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="q-lead">Lead Time (Days)</label>
                    <input
                      id="q-lead"
                      type="number"
                      min={1}
                      className="erp-input mono"
                      value={leadTimeDays}
                      onChange={(e) => setLeadTimeDays(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="q-freight-terms">Freight Terms</label>
                    <input
                      id="q-freight-terms"
                      className="erp-input"
                      value={freightTerms}
                      onChange={(e) => setFreightTerms(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="q-est-freight">Est. Freight (₹)</label>
                    <input
                      id="q-est-freight"
                      type="number"
                      step="0.01"
                      min={0}
                      className="erp-input mono"
                      value={estFreightRs}
                      onChange={(e) => setEstFreightRs(e.target.value)}
                    />
                  </div>
                </div>

                <div className="erp-panel">
                  <div className="erp-panel-header">
                    <span className="erp-panel-title">Quoted Line Item</span>
                  </div>
                  <div className="erp-panel-body form-grid">
                    <div className="field">
                      <label htmlFor="q-item">Item</label>
                      <select
                        id="q-item"
                        className="erp-select"
                        value={itemId}
                        onChange={(e) => setItemId(e.target.value)}
                      >
                        {items.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.sku} — {it.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="q-qty">Quantity</label>
                      <input
                        id="q-qty"
                        type="number"
                        min={1}
                        className="erp-input mono"
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="q-price">Unit Price (₹)</label>
                      <input
                        id="q-price"
                        type="number"
                        step="0.01"
                        min={0.01}
                        className="erp-input mono"
                        value={unitPriceRs}
                        onChange={(e) => setUnitPriceRs(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="erp-modal-footer">
                <button
                  type="button"
                  className="erp-btn"
                  onClick={() => setShowQuoteModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Quotation'}
                </button>
              </div>
            </form>
          </div>
        )}
      </>
    );
  }

  const filteredPos = purchaseOrders.filter((po) => {
    if (poFilter !== 'ALL' && po.status !== poFilter) return false;
    if (!tableQuery.trim()) return true;
    const needle = tableQuery.toLowerCase();
    return (
      po.poNumber.toLowerCase().includes(needle) ||
      po.supplierName.toLowerCase().includes(needle)
    );
  });

  return (
    <>
      <section className="erp-panel" aria-labelledby="po-heading">
        <div className="erp-panel-header">
          <h2 id="po-heading" className="erp-panel-title">
            Purchase Order Register ({filteredPos.length})
          </h2>
          <span style={{ fontSize: '0.75rem', color: 'var(--ink-3)' }}>
            Click any row to inspect line items
          </span>
        </div>
        <div className="table-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter PO by status">
            {(
              [
                ['ALL', 'All'],
                ['PENDING_APPROVAL', 'Pending Approval'],
                ['APPROVED', 'Approved'],
                ['RECEIVED', 'Received'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className="filter-tab"
                aria-pressed={poFilter === val}
                onClick={() => setPoFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={13} style={{ position: 'absolute', left: '0.5rem', color: 'var(--ink-3)' }} />
            <input
              type="search"
              aria-label="Filter purchase orders"
              className="erp-input"
              style={{ paddingLeft: '1.7rem', width: '15rem' }}
              placeholder="Search PO # or supplier..."
              value={tableQuery}
              onChange={(e) => setTableQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>PO Number</th>
                <th>Supplier</th>
                <th>Branch</th>
                <th>Quote Ver</th>
                <th>Fulfilment (Recv / Ord)</th>
                <th className="num">Total Value</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPos.map((po) => (
                <tr
                  key={po.id}
                  className="clickable"
                  onClick={() => setInspectedPo(po)}
                >
                  <td className="mono">{po.poNumber}</td>
                  <td style={{ fontWeight: 600 }}>{po.supplierName}</td>
                  <td>{po.branchName}</td>
                  <td className="mono">{po.quoteVersion ? `v${po.quoteVersion}` : '—'}</td>
                  <td className="mono" style={{ fontSize: '0.76rem' }}>
                    {po.lines
                      .map((l) => `${l.itemSku}: ${l.receivedQty}/${l.orderedQty}`)
                      .join(' · ')}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {formatInr(po.totalPaise)}
                  </td>
                  <td>
                    <StatusStamp status={po.status} />
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {(po.status === 'PENDING_APPROVAL' || po.status === 'DRAFT') && (
                        <button
                          type="button"
                          className="erp-btn erp-btn-primary erp-btn-sm"
                          onClick={() => void onApprovePo(po.id)}
                        >
                          <Check size={13} />
                          Approve
                        </button>
                      )}
                      {(po.status === 'APPROVED' || po.status === 'PARTIAL_RECEIVED') && (
                        <button
                          type="button"
                          className="erp-btn erp-btn-sm"
                          onClick={() => {
                            const lines = po.lines
                              .map((l) => ({
                                itemId: l.itemId,
                                acceptedQty: Math.max(0, l.orderedQty - l.receivedQty),
                                batchNumber: `B-${po.poNumber.slice(-4)}`,
                              }))
                              .filter((l) => l.acceptedQty > 0);
                            if (lines.length > 0) {
                              void onQuickReceivePo({
                                poId: po.id,
                                branchId: po.branchId,
                                idempotencyKey: `grn-${po.id}-${Date.now()}`,
                                lines,
                              });
                            } else {
                              onGoToGrn();
                            }
                          }}
                          title="Receive remaining balance directly into branch stock"
                        >
                          <PackageCheck size={13} />
                          Receive All
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Right-Side Document Inspector Drawer */}
      {inspectedPo && (
        <div
          className="erp-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="po-drawer-title"
          onClick={() => setInspectedPo(null)}
        >
          <div className="erp-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="erp-drawer-header">
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Purchase Order</div>
                <h3 id="po-drawer-title" className="erp-panel-title mono">
                  {inspectedPo.poNumber}
                </h3>
              </div>
              <button
                type="button"
                className="erp-btn erp-btn-sm erp-btn-icon"
                aria-label="Close inspector"
                onClick={() => setInspectedPo(null)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="erp-drawer-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.82rem' }}>
                <div>
                  <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Supplier</div>
                  <div style={{ fontWeight: 600 }}>{inspectedPo.supplierName}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Branch</div>
                  <div>{inspectedPo.branchName}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Status</div>
                  <StatusStamp status={inspectedPo.status} />
                </div>
                <div>
                  <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Order Total</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{formatInr(inspectedPo.totalPaise)}</div>
                </div>
              </div>

              <div className="erp-panel">
                <div className="erp-panel-header">
                  <span className="erp-panel-title">Line Items ({inspectedPo.lines.length})</span>
                </div>
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th className="num">Ord</th>
                      <th className="num">Recv</th>
                      <th className="num">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectedPo.lines.map((l) => (
                      <tr key={l.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{l.itemName}</div>
                          <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-3)' }}>
                            {l.itemSku}
                          </div>
                        </td>
                        <td className="num">{l.orderedQty}</td>
                        <td className="num">{l.receivedQty}</td>
                        <td className="num">{formatInr(l.unitPricePaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
