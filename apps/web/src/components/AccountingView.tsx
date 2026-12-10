import { useState } from 'react';
import type {
  CreateInvoiceRequest,
  JournalEntryDto,
  PurchaseOrderDto,
  RecordPaymentRequest,
  SupplierDto,
  SupplierInvoiceDto,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface AccountingViewProps {
  mode: 'invoices' | 'journals' | 'tally';
  invoices: SupplierInvoiceDto[];
  journals: JournalEntryDto[];
  suppliers: SupplierDto[];
  purchaseOrders: PurchaseOrderDto[];
  tallyExportData: Record<string, unknown> | null;
  onCreateInvoice: (req: CreateInvoiceRequest) => Promise<void>;
  onRecordPayment: (invoiceId: string, req: RecordPaymentRequest) => Promise<void>;
  onLoadTallyExport: () => Promise<void>;
}

export function AccountingView({
  mode,
  invoices,
  journals,
  suppliers,
  purchaseOrders,
  tallyExportData,
  onCreateInvoice,
  onRecordPayment,
  onLoadTallyExport,
}: AccountingViewProps) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [poId, setPoId] = useState(purchaseOrders[0]?.id ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-2026-${Math.floor(100 + Math.random() * 899)}`);
  const [subtotalRs, setSubtotalRs] = useState('48500');
  const [gstRs, setGstRs] = useState('5820');
  const [submitting, setSubmitting] = useState(false);

  async function handleInvoiceSubmit(e: React.FormEvent) {
    e.preventDefault();
    const sid = supplierId || suppliers[0]?.id;
    if (!sid) return;
    setSubmitting(true);
    try {
      await onCreateInvoice({
        supplierId: sid,
        poId: poId || undefined,
        invoiceNumber,
        invoiceDate: new Date().toISOString().slice(0, 10),
        subtotalPaise: paiseFromRupeesInput(subtotalRs),
        gstPaise: paiseFromRupeesInput(gstRs),
      });
      setInvoiceNumber(`INV-2026-${Math.floor(100 + Math.random() * 899)}`);
    } finally {
      setSubmitting(false);
    }
  }

  function downloadTallyJson() {
    if (!tallyExportData) return;
    const blob = new Blob([JSON.stringify(tallyExportData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dreamerp-tallyprime-vouchers-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (mode === 'invoices') {
    return (
      <>
        <section className="erp-panel" aria-labelledby="inv-form-heading">
          <div className="erp-panel-header">
            <h2 id="inv-form-heading" className="erp-panel-title">
              Capture Supplier Invoice & Run 3-Way Match (PO ↔ GRN ↔ Invoice)
            </h2>
          </div>
          <form className="erp-panel-body" onSubmit={(e) => void handleInvoiceSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="inv-sup">Supplier</label>
                <select
                  id="inv-sup"
                  className="erp-select"
                  value={supplierId || suppliers[0]?.id || ''}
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
                <label htmlFor="inv-po">Reference PO</label>
                <select
                  id="inv-po"
                  className="erp-select"
                  value={poId}
                  onChange={(e) => setPoId(e.target.value)}
                >
                  <option value="">(Unlinked Direct Bill)</option>
                  {purchaseOrders.map((po) => (
                    <option key={po.id} value={po.id}>
                      {po.poNumber} — {formatInr(po.totalPaise)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="inv-num">Supplier Invoice #</label>
                <input
                  id="inv-num"
                  className="erp-input mono"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="inv-sub">Taxable Subtotal (₹)</label>
                <input
                  id="inv-sub"
                  type="number"
                  step="0.01"
                  min={0}
                  className="erp-input mono"
                  value={subtotalRs}
                  onChange={(e) => setSubtotalRs(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="inv-gst">GST Amount (₹)</label>
                <input
                  id="inv-gst"
                  type="number"
                  step="0.01"
                  min={0}
                  className="erp-input mono"
                  value={gstRs}
                  onChange={(e) => setGstRs(e.target.value)}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                {submitting ? 'Matching...' : 'Post Invoice & Run 3-Way Match'}
              </button>
            </div>
          </form>
        </section>

        <section className="erp-panel" aria-labelledby="inv-list-heading">
          <div className="erp-panel-header">
            <h2 id="inv-list-heading" className="erp-panel-title">
              Supplier Invoices & Payables ({invoices.length})
            </h2>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Supplier</th>
                  <th>PO #</th>
                  <th className="num">Subtotal</th>
                  <th className="num">GST</th>
                  <th className="num">Total</th>
                  <th className="num">Paid</th>
                  <th>3-Way Match</th>
                  <th>Payment</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const balance = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
                  return (
                    <tr key={inv.id}>
                      <td className="mono">{inv.invoiceNumber}</td>
                      <td>
                        <div>{inv.supplierName}</div>
                        {inv.discrepancyReason && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--err-text)' }}>
                            {inv.discrepancyReason}
                          </div>
                        )}
                      </td>
                      <td className="mono">{inv.poNumber ?? '—'}</td>
                      <td className="num">{formatInr(inv.subtotalPaise)}</td>
                      <td className="num">{formatInr(inv.gstPaise)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {formatInr(inv.totalPaise)}
                      </td>
                      <td className="num">{formatInr(inv.paidPaise)}</td>
                      <td>
                        <StatusStamp status={inv.matchStatus} />
                      </td>
                      <td>
                        <StatusStamp status={inv.paymentStatus} />
                      </td>
                      <td>
                        {balance > 0n && (
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() =>
                              void onRecordPayment(inv.id, {
                                amountPaise: balance.toString(),
                                reference: `NEFT-${Date.now().toString().slice(-5)}`,
                              })
                            }
                          >
                            Pay Balance
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  if (mode === 'journals') {
    return (
      <section className="erp-panel" aria-labelledby="jv-heading">
        <div className="erp-panel-header">
          <h2 id="jv-heading" className="erp-panel-title">
            Double-Entry General Ledger ({journals.length} Balanced Vouchers)
          </h2>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Voucher #</th>
                <th>Date</th>
                <th>Source</th>
                <th>Narration & Account Lines</th>
                <th className="num">Debit</th>
                <th className="num">Credit</th>
              </tr>
            </thead>
            <tbody>
              {journals.map((j) => {
                const totalDr = j.lines.reduce((s, l) => s + BigInt(l.debitPaise), 0n);
                const totalCr = j.lines.reduce((s, l) => s + BigInt(l.creditPaise), 0n);
                return (
                  <tr key={j.id}>
                    <td className="mono">{j.entryNumber}</td>
                    <td className="mono">{j.postingDate}</td>
                    <td>
                      <StatusStamp status={j.sourceType} />
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, marginBottom: '0.2rem' }}>{j.narration}</div>
                      {j.lines.map((l) => (
                        <div
                          key={l.id}
                          style={{
                            fontSize: '0.76rem',
                            color: 'var(--text-secondary)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '1rem',
                          }}
                        >
                          <span>
                            <span className="mono">{l.accountCode}</span> {l.accountName}
                          </span>
                          <span className="mono">
                            {BigInt(l.debitPaise) > 0n
                              ? `Dr ${formatInr(l.debitPaise)}`
                              : `Cr ${formatInr(l.creditPaise)}`}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="num">{formatInr(totalDr)}</td>
                    <td className="num">{formatInr(totalCr)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <section className="erp-panel" aria-labelledby="tally-heading">
      <div className="erp-panel-header">
        <h2 id="tally-heading" className="erp-panel-title">
          TallyPrime 7.0 Controlled JSON Bridge
        </h2>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button type="button" className="erp-btn erp-btn-sm" onClick={() => void onLoadTallyExport()}>
            Refresh Export Preview
          </button>
          <button
            type="button"
            className="erp-btn erp-btn-primary erp-btn-sm"
            disabled={!tallyExportData}
            onClick={downloadTallyJson}
          >
            Download Tally JSON
          </button>
        </div>
      </div>
      <div className="erp-panel-body">
        <p style={{ marginTop: 0, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          Controlled write-back export: only balanced, posted vouchers are formatted for TallyPrime
          Release 7.0 native JSON import. Nothing is silently pushed without explicit review.
        </p>
        <pre
          className="mono"
          style={{
            margin: 0,
            padding: '0.75rem',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--silver-border)',
            borderRadius: '2px',
            fontSize: '0.76rem',
            maxHeight: '420px',
            overflow: 'auto',
          }}
        >
          {tallyExportData
            ? JSON.stringify(tallyExportData, null, 2)
            : 'Click "Refresh Export Preview" to generate TallyPrime JSON.'}
        </pre>
      </div>
    </section>
  );
}
