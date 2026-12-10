import { useEffect, useRef, useState } from 'react';
import { LayoutTemplate, Plus, Printer, Receipt, Trash2, Users } from 'lucide-react';
import type {
  BranchDto,
  CreateSalesInvoiceRequest,
  CustomerDto,
  ItemDto,
  SalesInvoiceDto,
  StockValuationRowDto,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface SalesBillingViewProps {
  initialSubTab?: 'new-bill' | 'register' | 'customers' | 'print-layout';
  branches: BranchDto[];
  activeBranchId: string;
  customers: CustomerDto[];
  items: ItemDto[];
  valuation: StockValuationRowDto[];
  salesInvoices: SalesInvoiceDto[];
  onCreateSalesInvoice: (req: CreateSalesInvoiceRequest) => Promise<void>;
  onCreateCustomer: (data: Omit<CustomerDto, 'id' | 'outstandingPaise'>) => Promise<void>;
}

interface DraftLine {
  itemId: string;
  itemSku: string;
  itemName: string;
  hsnCode?: string;
  qty: number;
  unitPriceRs: string;
  discountPct: number;
  gstRateBps: number;
}

export interface BillPrintTemplate {
  presetId: 'classic-a4' | 'modern-a4' | 'thermal-80mm' | 'compact-a5';
  title: string;
  accentColor: string;
  showLogo: boolean;
  showGstin: boolean;
  showHsn: boolean;
  showDiscount: boolean;
  showGstSplit: boolean;
  showBankDetails: boolean;
  showSignatory: boolean;
  footerTerms: string;
}

const PRINT_PRESETS: Record<BillPrintTemplate['presetId'], Omit<BillPrintTemplate, 'presetId'>> = {
  'classic-a4': {
    title: 'TAX INVOICE',
    accentColor: '#1e3a5f',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: true,
    showGstSplit: true,
    showBankDetails: true,
    showSignatory: true,
    footerTerms: 'Goods once sold will not be taken back. Subject to Mumbai jurisdiction.',
  },
  'modern-a4': {
    title: 'GST INVOICE',
    accentColor: '#0f172a',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: false,
    showGstSplit: true,
    showBankDetails: true,
    showSignatory: false,
    footerTerms: 'Thank you for your business. Pay via NEFT/UPI within due date.',
  },
  'thermal-80mm': {
    title: 'RETAIL / COUNTER BILL',
    accentColor: '#0f172a',
    showLogo: false,
    showGstin: true,
    showHsn: false,
    showDiscount: true,
    showGstSplit: false,
    showBankDetails: false,
    showSignatory: false,
    footerTerms: 'Thank you! Visit again.',
  },
  'compact-a5': {
    title: 'DISPATCH CHALLAN / BILL',
    accentColor: '#334155',
    showLogo: true,
    showGstin: true,
    showHsn: true,
    showDiscount: true,
    showGstSplit: false,
    showBankDetails: false,
    showSignatory: true,
    footerTerms: 'Checked & verified at dispatch bay.',
  },
};

const TEMPLATE_KEY = 'dreamerp_bill_template_v1';

export function SalesBillingView({
  initialSubTab,
  branches,
  activeBranchId,
  customers,
  items,
  valuation,
  salesInvoices,
  onCreateSalesInvoice,
  onCreateCustomer,
}: SalesBillingViewProps) {
  const [subTab, setSubTab] = useState<'new-bill' | 'register' | 'customers' | 'print-layout'>(
    initialSubTab ?? 'new-bill',
  );
  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [branchId, setBranchId] = useState(activeBranchId || branches[0]?.id || '');
  const [paymentMode, setPaymentMode] = useState<'CREDIT' | 'CASH' | 'UPI'>('CREDIT');

  const [template, setTemplate] = useState<BillPrintTemplate>(() => {
    try {
      const saved = localStorage.getItem(TEMPLATE_KEY);
      if (saved) return JSON.parse(saved) as BillPrintTemplate;
    } catch {
      // ignore
    }
    return { presetId: 'classic-a4', ...PRINT_PRESETS['classic-a4'] };
  });

  useEffect(() => {
    localStorage.setItem(TEMPLATE_KEY, JSON.stringify(template));
  }, [template]);

  const itemRef = useRef<HTMLSelectElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const rateRef = useRef<HTMLInputElement>(null);
  const discRef = useRef<HTMLInputElement>(null);

  const [selectedItemId, setSelectedItemId] = useState(items[0]?.id ?? '');
  const [qty, setQty] = useState('5');
  const [rateRs, setRateRs] = useState('320');
  const [discPct, setDiscPct] = useState('0');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [inspectedInv, setInspectedInv] = useState<SalesInvoiceDto | null>(null);

  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cGstin, setCGstin] = useState('');
  const [cLimitRs, setCLimitRs] = useState('100000');

  const activeCust = customers.find((c) => c.id === (customerId || customers[0]?.id));
  const activeBrId = branchId || activeBranchId || branches[0]?.id || '';
  const selectedItem = items.find((i) => i.id === (selectedItemId || items[0]?.id));

  const stockOnHand = selectedItem
    ? valuation.find((v) => v.itemId === selectedItem.id && v.branchId === activeBrId)?.qtyOnHand ?? 0
    : 0;

  function addDraftLine() {
    if (!selectedItem) return;
    const q = Number(qty) || 0;
    if (q <= 0) return;
    setDraftLines((prev) => [
      ...prev,
      {
        itemId: selectedItem.id,
        itemSku: selectedItem.sku,
        itemName: selectedItem.name,
        hsnCode: selectedItem.hsnCode,
        qty: q,
        unitPriceRs: rateRs,
        discountPct: Number(discPct) || 0,
        gstRateBps: selectedItem.gstRateBps,
      },
    ]);
    setQty('1');
    setDiscPct('0');
    itemRef.current?.focus();
  }

  const totals = draftLines.reduce(
    (acc, l) => {
      const unitP = BigInt(paiseFromRupeesInput(l.unitPriceRs));
      const gross = unitP * BigInt(Math.round(l.qty));
      const disc = (gross * BigInt(Math.round(l.discountPct * 100))) / 10000n;
      const taxable = gross - disc;
      const gst = (taxable * BigInt(l.gstRateBps)) / 10000n;
      return {
        taxable: acc.taxable + taxable,
        gst: acc.gst + gst,
        grand: acc.grand + taxable + gst,
      };
    },
    { taxable: 0n, gst: 0n, grand: 0n },
  );

  async function handlePostBill() {
    const cid = customerId || customers[0]?.id;
    if (!cid || !activeBrId || draftLines.length === 0) return;
    setSubmitting(true);
    try {
      await onCreateSalesInvoice({
        customerId: cid,
        branchId: activeBrId,
        paymentMode,
        lines: draftLines.map((l) => ({
          itemId: l.itemId,
          qty: l.qty,
          unitPricePaise: paiseFromRupeesInput(l.unitPriceRs),
          discountBps: Math.round(l.discountPct * 100),
        })),
      });
      setDraftLines([]);
      setSubTab('register');
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && subTab === 'new-bill') {
        e.preventDefault();
        void handlePostBill();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function renderPrintableSheet(inv: SalesInvoiceDto) {
    const isThermal = template.presetId === 'thermal-80mm';
    return (
      <div
        style={{
          maxWidth: isThermal ? '340px' : '100%',
          margin: '0 auto',
          background: '#ffffff',
          border: `1px solid ${template.accentColor}`,
          borderTop: `4px solid ${template.accentColor}`,
          padding: isThermal ? '0.85rem' : '1.35rem',
          fontSize: isThermal ? '0.76rem' : '0.82rem',
          color: '#0f172a',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '0.75rem' }}>
          <div>
            {template.showLogo && (
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: template.accentColor }}>
                Apex MedSupply Distributors Pvt Ltd
              </div>
            )}
            {!template.showLogo && <div style={{ fontWeight: 700 }}>Apex MedSupply</div>}
            <div style={{ fontSize: '0.74rem', color: '#475569' }}>MIDC Cross Rd B, Andheri East, Mumbai 400093</div>
            {template.showGstin && <div className="mono" style={{ fontSize: '0.72rem' }}>GSTIN: 27AABCA1234F1Z5</div>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: template.accentColor }}>{template.title}</div>
            <div className="mono" style={{ fontSize: '0.75rem' }}>{inv.invoiceNumber}</div>
            <div className="mono" style={{ fontSize: '0.72rem', color: '#64748b' }}>Date: {inv.invoiceDate}</div>
          </div>
        </div>

        <div style={{ marginBottom: '0.75rem', fontSize: '0.78rem' }}>
          <strong>Billed To:</strong> {inv.customerName}
          {template.showGstin && (
            <div className="mono" style={{ fontSize: '0.72rem', color: '#475569' }}>
              Party GSTIN: {inv.customerGstin ?? 'Unregistered'}
            </div>
          )}
        </div>

        <table className="erp-table" style={{ border: '1px solid #e2e8f0' }}>
          <thead>
            <tr>
              <th>Item</th>
              {template.showHsn && <th>HSN</th>}
              <th className="num">Qty</th>
              <th className="num">Rate</th>
              {template.showDiscount && <th className="num">Disc</th>}
              <th className="num">GST</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.itemName}</td>
                {template.showHsn && <td className="mono">{l.hsnCode ?? '—'}</td>}
                <td className="num">{l.qty}</td>
                <td className="num">{formatInr(l.unitPricePaise)}</td>
                {template.showDiscount && <td className="num">{(l.discountBps / 100).toFixed(0)}%</td>}
                <td className="num">{formatInr(l.gstPaise)}</td>
                <td className="num" style={{ fontWeight: 700 }}>{formatInr(l.lineTotalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.85rem', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '0.72rem', color: '#475569', maxWidth: '60%' }}>
            {template.showBankDetails && (
              <div style={{ marginBottom: '0.35rem' }}>
                <strong>Bank:</strong> HDFC Bank · A/C 5020001928374 · IFSC HDFC0000142
              </div>
            )}
            <div>{template.footerTerms}</div>
          </div>
          <div style={{ textAlign: 'right', minWidth: '170px' }}>
            <div>Taxable: <span className="mono">{formatInr(inv.subtotalPaise)}</span></div>
            {template.showGstSplit ? (
              <>
                <div>CGST: <span className="mono">{formatInr(BigInt(inv.gstPaise) / 2n)}</span></div>
                <div>SGST: <span className="mono">{formatInr(BigInt(inv.gstPaise) / 2n)}</span></div>
              </>
            ) : (
              <div>GST: <span className="mono">{formatInr(inv.gstPaise)}</span></div>
            )}
            <div style={{ fontWeight: 700, fontSize: '0.95rem', marginTop: '0.25rem', color: template.accentColor }}>
              Total: <span className="mono">{formatInr(inv.totalPaise)}</span>
            </div>
            {template.showSignatory && (
              <div style={{ marginTop: '1.25rem', borderTop: '1px solid #cbd5e1', paddingTop: '0.25rem', fontSize: '0.7rem' }}>
                Authorized Signatory
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const sampleInv: SalesInvoiceDto = salesInvoices[0] ?? {
    id: 'sample',
    invoiceNumber: 'INV-26-0001',
    invoiceDate: '2026-12-09',
    branchId: activeBrId,
    branchName: 'Mumbai Andheri Hub',
    customerId: 'c1',
    customerName: 'Apollo City Hospital & Trauma',
    customerGstin: '27AAACA8821B1Z9',
    subtotalPaise: '160000',
    gstPaise: '19200',
    totalPaise: '179200',
    paidPaise: '0',
    paymentStatus: 'UNPAID',
    createdAt: '',
    lines: [
      {
        id: 'l1',
        itemId: 'i1',
        itemSku: 'SURG-GLV-NIT-M',
        itemName: 'Nitrile Examination Gloves (Box/100)',
        hsnCode: '40151900',
        qty: 5,
        unitPricePaise: '32000',
        discountBps: 0,
        gstRateBps: 1200,
        taxablePaise: '160000',
        gstPaise: '19200',
        lineTotalPaise: '179200',
      },
    ],
  };

  return (
    <>
      <div className="table-toolbar" style={{ border: '1px solid var(--border-silver)', borderRadius: '8px', background: '#ffffff' }}>
        <div className="filter-tabs" role="tablist">
          <button type="button" className="filter-tab" aria-pressed={subTab === 'new-bill'} onClick={() => setSubTab('new-bill')}>
            Fast Keyboard Bill (Alt+N)
          </button>
          <button type="button" className="filter-tab" aria-pressed={subTab === 'register'} onClick={() => setSubTab('register')}>
            Sales Register ({salesInvoices.length})
          </button>
          <button type="button" className="filter-tab" aria-pressed={subTab === 'print-layout'} onClick={() => setSubTab('print-layout')}>
            Bill Printout Layout & Presets
          </button>
          <button type="button" className="filter-tab" aria-pressed={subTab === 'customers'} onClick={() => setSubTab('customers')}>
            Customers ({customers.length})
          </button>
        </div>
        <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>
          Enter: Next Field · Ctrl+S: Post Invoice
        </span>
      </div>

      {subTab === 'new-bill' && (
        <section className="erp-panel" aria-labelledby="fast-bill-heading">
          <div className="erp-panel-header">
            <h2 id="fast-bill-heading" className="erp-panel-title">
              <Receipt size={16} />
              New GST Tax Invoice (Keyboard-First Entry)
            </h2>
            {activeCust && (
              <span style={{ fontSize: '0.78rem', color: 'var(--ink-2)' }}>
                Credit Limit: <strong className="mono">{formatInr(activeCust.creditLimitPaise)}</strong> ·
                Outstanding: <strong className="mono">{formatInr(activeCust.outstandingPaise)}</strong>
              </span>
            )}
          </div>

          <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="sb-cust">Customer / Party</label>
                <select
                  id="sb-cust"
                  className="erp-select"
                  value={customerId || customers[0]?.id || ''}
                  onChange={(e) => setCustomerId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      itemRef.current?.focus();
                    }
                  }}
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.city ?? 'India'})</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb-branch">Dispatch Godown</label>
                <select id="sb-branch" className="erp-select" value={activeBrId} onChange={(e) => setBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sb-pay">Payment Mode</label>
                <select id="sb-pay" className="erp-select" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as 'CREDIT' | 'CASH' | 'UPI')}>
                  <option value="CREDIT">Credit (Party Ledger)</option>
                  <option value="CASH">Cash Counter Sale</option>
                  <option value="UPI">UPI / Instant Bank</option>
                </select>
              </div>
            </div>

            <div style={{ padding: '0.85rem', background: 'var(--bg-app)', border: '1px solid var(--border-silver)', borderRadius: '6px' }}>
              <div className="form-grid" style={{ alignItems: 'end' }}>
                <div className="field">
                  <label htmlFor="sb-item">
                    Item (Stock:{' '}
                    <strong className="mono" style={{ color: stockOnHand > 0 ? 'var(--ok-tx)' : 'var(--err-tx)' }}>
                      {stockOnHand} {selectedItem?.baseUnit ?? ''}
                    </strong>
                    )
                  </label>
                  <select
                    ref={itemRef}
                    id="sb-item"
                    className="erp-select"
                    value={selectedItemId || items[0]?.id || ''}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        qtyRef.current?.focus();
                      }
                    }}
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sb-qty">Qty</label>
                  <input ref={qtyRef} id="sb-qty" type="number" min={1} className="erp-input mono" value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); rateRef.current?.focus(); } }} />
                </div>
                <div className="field">
                  <label htmlFor="sb-rate">Rate (₹)</label>
                  <input ref={rateRef} id="sb-rate" type="number" step="0.01" min={0.01} className="erp-input mono" value={rateRs} onChange={(e) => setRateRs(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); discRef.current?.focus(); } }} />
                </div>
                <div className="field">
                  <label htmlFor="sb-disc">Disc %</label>
                  <input ref={discRef} id="sb-disc" type="number" step="0.5" min={0} max={100} className="erp-input mono" value={discPct} onChange={(e) => setDiscPct(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDraftLine(); } }} />
                </div>
                <div>
                  <button type="button" className="erp-btn erp-btn-primary" onClick={addDraftLine}>
                    <Plus size={14} />
                    Add Line (Enter)
                  </button>
                </div>
              </div>
            </div>

            <div className="erp-table-wrap" style={{ border: '1px solid var(--border-silver)', borderRadius: '6px' }}>
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>SKU</th>
                    <th>Item Description</th>
                    <th>HSN</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate (₹)</th>
                    <th className="num">Disc %</th>
                    <th className="num">GST %</th>
                    <th className="num">Line Total</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {draftLines.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: '1.25rem' }}>
                        Add items above (press <strong>Enter</strong> to advance fields) to build the GST invoice.
                      </td>
                    </tr>
                  ) : (
                    draftLines.map((l, idx) => {
                      const unitP = BigInt(paiseFromRupeesInput(l.unitPriceRs));
                      const gross = unitP * BigInt(Math.round(l.qty));
                      const disc = (gross * BigInt(Math.round(l.discountPct * 100))) / 10000n;
                      const taxable = gross - disc;
                      const gst = (taxable * BigInt(l.gstRateBps)) / 10000n;
                      return (
                        <tr key={`${l.itemId}-${idx}`}>
                          <td className="mono">{idx + 1}</td>
                          <td className="mono">{l.itemSku}</td>
                          <td style={{ fontWeight: 600 }}>{l.itemName}</td>
                          <td className="mono">{l.hsnCode ?? '—'}</td>
                          <td className="num">{l.qty}</td>
                          <td className="num">{formatInr(unitP)}</td>
                          <td className="num">{l.discountPct}%</td>
                          <td className="num">{(l.gstRateBps / 100).toFixed(0)}%</td>
                          <td className="num" style={{ fontWeight: 700 }}>{formatInr(taxable + gst)}</td>
                          <td>
                            <button type="button" className="erp-btn erp-btn-sm erp-btn-icon" aria-label="Remove line" onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}>
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
                <div><span style={{ color: 'var(--ink-3)' }}>Taxable:</span> <strong className="mono">{formatInr(totals.taxable)}</strong></div>
                <div><span style={{ color: 'var(--ink-3)' }}>CGST + SGST:</span> <strong className="mono">{formatInr(totals.gst)}</strong></div>
                <div><span style={{ color: 'var(--ink-3)' }}>Grand Total:</span> <strong className="mono" style={{ fontSize: '1.08rem' }}>{formatInr(totals.grand)}</strong></div>
              </div>
              <button type="button" className="erp-btn erp-btn-primary" disabled={submitting || draftLines.length === 0} onClick={() => void handlePostBill()}>
                {submitting ? 'Posting...' : 'Post GST Tax Invoice (Ctrl+S)'}
              </button>
            </div>
          </div>
        </section>
      )}

      {subTab === 'register' && (
        <section className="erp-panel" aria-labelledby="sales-reg-heading">
          <div className="erp-panel-header">
            <h2 id="sales-reg-heading" className="erp-panel-title">
              Sales Tax Invoice Register ({salesInvoices.length})
            </h2>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Branch</th>
                  <th className="num">Taxable</th>
                  <th className="num">GST</th>
                  <th className="num">Total</th>
                  <th>Status</th>
                  <th>Print</th>
                </tr>
              </thead>
              <tbody>
                {salesInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: 'var(--ink-3)', padding: '1.25rem' }}>
                      No sales invoices posted yet.
                    </td>
                  </tr>
                ) : (
                  salesInvoices.map((inv) => (
                    <tr key={inv.id} className="clickable" onClick={() => setInspectedInv(inv)}>
                      <td className="mono">{inv.invoiceNumber}</td>
                      <td className="mono">{inv.invoiceDate}</td>
                      <td style={{ fontWeight: 600 }}>{inv.customerName}</td>
                      <td>{inv.branchName}</td>
                      <td className="num">{formatInr(inv.subtotalPaise)}</td>
                      <td className="num">{formatInr(inv.gstPaise)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(inv.totalPaise)}</td>
                      <td><StatusStamp status={inv.paymentStatus} /></td>
                      <td>
                        <button type="button" className="erp-btn erp-btn-sm">
                          <Printer size={12} />
                          Print
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'print-layout' && (
        <div className="cockpit-grid">
          <section className="erp-panel" aria-labelledby="layout-editor-heading">
            <div className="erp-panel-header">
              <h2 id="layout-editor-heading" className="erp-panel-title">
                <LayoutTemplate size={16} />
                Bill Printout Designer & Presets
              </h2>
            </div>
            <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: '0.45rem' }}>
                  1. Choose a Printout Preset
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                  {(
                    [
                      ['classic-a4', 'Classic GST Invoice (A4)'],
                      ['modern-a4', 'Modern Minimalist (A4)'],
                      ['thermal-80mm', 'Thermal POS (80mm)'],
                      ['compact-a5', 'Compact Challan (A5)'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`erp-btn ${template.presetId === id ? 'erp-btn-primary' : ''}`}
                      onClick={() => setTemplate({ presetId: id, ...PRINT_PRESETS[id] })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="tpl-title">Document Heading</label>
                  <input id="tpl-title" className="erp-input" value={template.title} onChange={(e) => setTemplate((t) => ({ ...t, title: e.target.value }))} />
                </div>
                <div className="field">
                  <label htmlFor="tpl-color">Accent Color</label>
                  <select id="tpl-color" className="erp-select" value={template.accentColor} onChange={(e) => setTemplate((t) => ({ ...t, accentColor: e.target.value }))}>
                    <option value="#1e3a5f">Corporate Navy</option>
                    <option value="#0f172a">Obsidian Black</option>
                    <option value="#334155">Slate Silver</option>
                    <option value="#166534">Forest Green</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.82rem' }}>
                {(
                  [
                    ['showLogo', 'Company Full Name'],
                    ['showGstin', 'Show GSTIN Numbers'],
                    ['showHsn', 'Show HSN Column'],
                    ['showDiscount', 'Show Discount Column'],
                    ['showGstSplit', 'Split CGST / SGST'],
                    ['showBankDetails', 'Bank & IFSC Details'],
                    ['showSignatory', 'Authorized Signatory'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={template[key]}
                      onChange={(e) => setTemplate((t) => ({ ...t, [key]: e.target.checked }))}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="field">
                <label htmlFor="tpl-terms">Footer Terms & Conditions</label>
                <input id="tpl-terms" className="erp-input" value={template.footerTerms} onChange={(e) => setTemplate((t) => ({ ...t, footerTerms: e.target.value }))} />
              </div>
            </div>
          </section>

          <section className="erp-panel" aria-labelledby="layout-preview-heading">
            <div className="erp-panel-header">
              <h2 id="layout-preview-heading" className="erp-panel-title">Live Printout Preview</h2>
              <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => window.print()}>
                <Printer size={13} />
                Test Print
              </button>
            </div>
            <div className="erp-panel-body" style={{ background: 'var(--bg-app)' }}>
              {renderPrintableSheet(sampleInv)}
            </div>
          </section>
        </div>
      )}

      {subTab === 'customers' && (
        <section className="erp-panel" aria-labelledby="cust-heading">
          <div className="erp-panel-header">
            <h2 id="cust-heading" className="erp-panel-title">
              <Users size={16} />
              Customer Master & Credit Control ({customers.length})
            </h2>
          </div>
          <div className="erp-panel-body" style={{ borderBottom: '1px solid var(--border-silver)' }}>
            <form
              className="form-grid"
              style={{ alignItems: 'end' }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!cCode || !cName) return;
                await onCreateCustomer({
                  code: cCode,
                  name: cName,
                  gstin: cGstin || undefined,
                  creditLimitPaise: paiseFromRupeesInput(cLimitRs),
                });
                setCCode('');
                setCName('');
                setCGstin('');
              }}
            >
              <div className="field">
                <label htmlFor="c-code">Code</label>
                <input id="c-code" className="erp-input mono" value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="CUST-004" required />
              </div>
              <div className="field">
                <label htmlFor="c-name">Customer Legal Name</label>
                <input id="c-name" className="erp-input" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Fortis Clinic Pune" required />
              </div>
              <div className="field">
                <label htmlFor="c-gstin">GSTIN</label>
                <input id="c-gstin" className="erp-input mono" value={cGstin} onChange={(e) => setCGstin(e.target.value)} placeholder="27AAACF1234E1Z5" />
              </div>
              <div className="field">
                <label htmlFor="c-limit">Credit Limit (₹)</label>
                <input id="c-limit" type="number" className="erp-input mono" value={cLimitRs} onChange={(e) => setCLimitRs(e.target.value)} />
              </div>
              <div>
                <button type="submit" className="erp-btn erp-btn-primary">+ Add Customer</button>
              </div>
            </form>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Customer Name</th>
                  <th>GSTIN</th>
                  <th>City</th>
                  <th className="num">Credit Limit</th>
                  <th className="num">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{c.code}</td>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td className="mono">{c.gstin ?? '—'}</td>
                    <td>{c.city ?? '—'}</td>
                    <td className="num">{formatInr(c.creditLimitPaise)}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{formatInr(c.outstandingPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {inspectedInv && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInspectedInv(null)}>
          <div className="erp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title mono">Invoice Preview ({template.presetId})</h3>
              <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => window.print()}>
                <Printer size={13} />
                Print Invoice
              </button>
            </div>
            <div className="erp-modal-body" style={{ background: 'var(--bg-app)' }}>
              {renderPrintableSheet(inspectedInv)}
            </div>
            <div className="erp-modal-footer">
              <button type="button" className="erp-btn" onClick={() => setSubTab('print-layout')}>Customize Layout</button>
              <button type="button" className="erp-btn" onClick={() => setInspectedInv(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
