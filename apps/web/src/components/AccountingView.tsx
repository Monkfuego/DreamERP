import { useState } from 'react';
import type {
  AccountingReportsDto,
  CreateInvoiceRequest,
  CreateManualJournalRequest,
  GstSummaryDto,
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
  gstSummary: GstSummaryDto | null;
  accountingReports: AccountingReportsDto | null;
  tallyExportData: Record<string, unknown> | null;
  onCreateInvoice: (req: CreateInvoiceRequest) => Promise<void>;
  onCreateManualJournal: (req: CreateManualJournalRequest) => Promise<void>;
  onRecordPayment: (invoiceId: string, req: RecordPaymentRequest) => Promise<void>;
  onLoadTallyExport: () => Promise<void>;
  onDownloadTallyXml: () => Promise<void>;
}

export function AccountingView({
  mode,
  invoices,
  journals,
  suppliers,
  purchaseOrders,
  gstSummary,
  accountingReports,
  tallyExportData,
  onCreateInvoice,
  onCreateManualJournal,
  onRecordPayment,
  onLoadTallyExport,
  onDownloadTallyXml,
}: AccountingViewProps) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [poId, setPoId] = useState(purchaseOrders[0]?.id ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-2026-${Math.floor(100 + Math.random() * 899)}`);
  const [subtotalRs, setSubtotalRs] = useState('48500');
  const [gstRs, setGstRs] = useState('5820');
  const [submitting, setSubmitting] = useState(false);

  const [jvNarration, setJvNarration] = useState('');
  const jvDrCode = '5200';
  const [jvDrName, setJvDrName] = useState('Godown Rent & Utilities');
  const jvCrCode = '1110';
  const [jvCrName, setJvCrName] = useState('Bank / Cash Account');
  const [jvAmountRs, setJvAmountRs] = useState('15000');
  const [billSearch, setBillSearch] = useState('');
  const [payingBill, setPayingBill] = useState<SupplierInvoiceDto | null>(null);
  const [billPayRs, setBillPayRs] = useState('');
  const [billPayRef, setBillPayRef] = useState('');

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

  function downloadCsv(filename: string, rows: string[][]) {
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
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
        {gstSummary && (
          <section aria-label="GST Return Summary" className="kpi-strip">
            <div className="kpi-cell">
              <div className="kpi-head"><span>GSTR-1 Outward Sales</span></div>
              <div className="kpi-value">{formatInr(gstSummary.outwardTaxablePaise)}</div>
              <div className="kpi-sub">{gstSummary.outwardCount} invoice(s) · Output GST {formatInr(gstSummary.outwardGstPaise)}</div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-head"><span>GSTR-2B Inward Purchases</span></div>
              <div className="kpi-value">{formatInr(gstSummary.inwardTaxablePaise)}</div>
              <div className="kpi-sub">{gstSummary.inwardCount} bill(s) · Input ITC {formatInr(gstSummary.inwardItcPaise)}</div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-head"><span>Net GST Liability / (Credit)</span></div>
              <div className="kpi-value">{formatInr(gstSummary.netGstPayablePaise)}</div>
              <div className="kpi-sub">Output GST minus Inward ITC</div>
            </div>
          </section>
        )}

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
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="search"
                aria-label="Search supplier invoices"
                className="erp-input"
                style={{ minWidth: '220px' }}
                placeholder="Search Bill # or Supplier..."
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
              />
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() =>
                  downloadCsv(`dreamerp-gstr2b-purchases-${new Date().toISOString().slice(0, 10)}.csv`, [
                    ['Bill #', 'Date', 'Supplier', 'PO #', 'Taxable (INR)', 'Input ITC (INR)', 'Total (INR)', 'Match', 'Payment'],
                    ...invoices.map((i) => [
                      i.invoiceNumber,
                      i.invoiceDate,
                      i.supplierName,
                      i.poNumber ?? '',
                      (Number(i.subtotalPaise) / 100).toFixed(2),
                      (Number(i.gstPaise) / 100).toFixed(2),
                      (Number(i.totalPaise) / 100).toFixed(2),
                      i.matchStatus,
                      i.paymentStatus,
                    ]),
                  ])
                }
              >
                Export GSTR-2B CSV
              </button>
            </div>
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
                {invoices
                  .filter((inv) => {
                    const q = billSearch.trim().toLowerCase();
                    return !q || inv.invoiceNumber.toLowerCase().includes(q) || inv.supplierName.toLowerCase().includes(q);
                  })
                  .map((inv) => {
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
                            className="erp-btn erp-btn-primary erp-btn-sm"
                            onClick={() => {
                              setPayingBill(inv);
                              setBillPayRs((Number(balance) / 100).toFixed(2));
                              setBillPayRef(`NEFT-${Date.now().toString().slice(-5)}`);
                            }}
                          >
                            Record Payment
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

        {payingBill && (
          <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPayingBill(null)}>
            <div className="erp-modal" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
              <div className="erp-modal-header">
                <div>
                  <h3 className="erp-panel-title">Record Supplier Payment</h3>
                  <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>
                    {payingBill.invoiceNumber} · {payingBill.supplierName}
                  </div>
                </div>
                <button type="button" className="erp-btn erp-btn-sm" onClick={() => setPayingBill(null)}>Close</button>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await onRecordPayment(payingBill.id, {
                    amountPaise: paiseFromRupeesInput(billPayRs),
                    reference: billPayRef.trim() || 'NEFT',
                  });
                  setPayingBill(null);
                }}
              >
                <div className="erp-modal-body form-grid">
                  <div className="field">
                    <label htmlFor="bp-amt">Payment Amount (₹)</label>
                    <input id="bp-amt" type="number" step="0.01" className="erp-input mono" value={billPayRs} onChange={(e) => setBillPayRs(e.target.value)} required autoFocus />
                  </div>
                  <div className="field">
                    <label htmlFor="bp-ref">NEFT / UTR / Cheque Ref</label>
                    <input id="bp-ref" className="erp-input mono" value={billPayRef} onChange={(e) => setBillPayRef(e.target.value)} required />
                  </div>
                </div>
                <div className="erp-modal-footer">
                  <button type="button" className="erp-btn" onClick={() => setPayingBill(null)}>Cancel</button>
                  <button type="submit" className="erp-btn erp-btn-primary">Confirm Payment</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  if (mode === 'journals') {
    const trialMap = new Map<string, { code: string; name: string; dr: bigint; cr: bigint }>();
    for (const j of journals) {
      for (const l of j.lines) {
        const cur = trialMap.get(l.accountCode) ?? {
          code: l.accountCode,
          name: l.accountName,
          dr: 0n,
          cr: 0n,
        };
        cur.dr += BigInt(l.debitPaise);
        cur.cr += BigInt(l.creditPaise);
        trialMap.set(l.accountCode, cur);
      }
    }
    const trialRows = Array.from(trialMap.values()).sort((a, b) => a.code.localeCompare(b.code));
    const totalTrialDr = trialRows.reduce((s, r) => s + r.dr, 0n);
    const totalTrialCr = trialRows.reduce((s, r) => s + r.cr, 0n);

    return (
      <>
        {accountingReports && (
          <section aria-label="Financial Statements Snapshot" className="kpi-strip">
            <div className="kpi-cell">
              <div className="kpi-head"><span>Profit &amp; Loss (Net Profit)</span></div>
              <div className="kpi-value">{formatInr(accountingReports.profitAndLoss.netProfitPaise)}</div>
              <div className="kpi-sub">
                Sales {formatInr(accountingReports.profitAndLoss.salesRevenuePaise)} · OpEx {formatInr(accountingReports.profitAndLoss.operatingExpensesPaise)}
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-head"><span>Balance Sheet (Total Assets)</span></div>
              <div className="kpi-value">{formatInr(accountingReports.balanceSheet.totalAssetsPaise)}</div>
              <div className="kpi-sub">
                AR {formatInr(accountingReports.balanceSheet.accountsReceivablePaise)} · Stock {formatInr(accountingReports.balanceSheet.inventoryValuationPaise)}
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-head"><span>Liabilities &amp; Payables</span></div>
              <div className="kpi-value">{formatInr(accountingReports.balanceSheet.accountsPayablePaise)}</div>
              <div className="kpi-sub">
                Net GST {formatInr(accountingReports.balanceSheet.netGstLiabilityPaise)} · Retained {formatInr(accountingReports.balanceSheet.retainedEarningsPaise)}
              </div>
            </div>
          </section>
        )}

        <section className="erp-panel" aria-labelledby="manual-jv-heading">
          <div className="erp-panel-header">
            <h2 id="manual-jv-heading" className="erp-panel-title">
              Post Manual Journal Voucher (Rent, Utilities, Expenses)
            </h2>
          </div>
          <form
            className="erp-panel-body form-grid"
            style={{ alignItems: 'end' }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!jvNarration.trim()) return;
              const amt = paiseFromRupeesInput(jvAmountRs);
              await onCreateManualJournal({
                narration: jvNarration,
                lines: [
                  { accountCode: jvDrCode, accountName: jvDrName, debitPaise: amt, creditPaise: '0' },
                  { accountCode: jvCrCode, accountName: jvCrName, debitPaise: '0', creditPaise: amt },
                ],
              });
              setJvNarration('');
            }}
          >
            <div className="field">
              <label htmlFor="jv-narr">Narration / Particulars</label>
              <input id="jv-narr" className="erp-input" value={jvNarration} onChange={(e) => setJvNarration(e.target.value)} placeholder="December Godown Rent" required />
            </div>
            <div className="field">
              <label htmlFor="jv-dr">Debit Account</label>
              <input id="jv-dr" className="erp-input" value={jvDrName} onChange={(e) => setJvDrName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="jv-cr">Credit Account</label>
              <input id="jv-cr" className="erp-input" value={jvCrName} onChange={(e) => setJvCrName(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="jv-amt">Amount (₹)</label>
              <input id="jv-amt" type="number" step="0.01" className="erp-input mono" value={jvAmountRs} onChange={(e) => setJvAmountRs(e.target.value)} required />
            </div>
            <div>
              <button type="submit" className="erp-btn erp-btn-primary">Post Voucher</button>
            </div>
          </form>
        </section>

        {accountingReports && accountingReports.aging.length > 0 && (
          <section className="erp-panel" aria-labelledby="aging-heading">
            <div className="erp-panel-header">
              <h2 id="aging-heading" className="erp-panel-title">Party Receivable &amp; Payable Aging</h2>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Party</th>
                    <th>Type</th>
                    <th className="num">0–30 Days</th>
                    <th className="num">31–60 Days</th>
                    <th className="num">60+ Days</th>
                    <th className="num">Total Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  {accountingReports.aging.map((a) => (
                    <tr key={`${a.kind}-${a.partyId}`}>
                      <td style={{ fontWeight: 600 }}>{a.partyName}</td>
                      <td><StatusStamp status={a.kind} /></td>
                      <td className="num">{formatInr(a.currentPaise)}</td>
                      <td className="num">{formatInr(a.days31To60Paise)}</td>
                      <td className="num">{formatInr(a.days60PlusPaise)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(a.totalOutstandingPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="erp-panel" aria-labelledby="tb-heading">
          <div className="erp-panel-header">
            <h2 id="tb-heading" className="erp-panel-title">
              Trial Balance ({trialRows.length} Active Ledgers)
            </h2>
            <button
              type="button"
              className="erp-btn erp-btn-sm"
              onClick={() =>
                downloadCsv('dreamerp-trial-balance.csv', [
                  ['Account Code', 'Account Name', 'Debit (INR)', 'Credit (INR)', 'Net Balance (INR)'],
                  ...trialRows.map((r) => [
                    r.code,
                    r.name,
                    (Number(r.dr) / 100).toFixed(2),
                    (Number(r.cr) / 100).toFixed(2),
                    (Number(r.dr - r.cr) / 100).toFixed(2),
                  ]),
                ])
              }
            >
              Export Trial Balance CSV
            </button>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Ledger Account</th>
                  <th className="num">Total Debit</th>
                  <th className="num">Total Credit</th>
                  <th className="num">Net Balance</th>
                </tr>
              </thead>
              <tbody>
                {trialRows.map((r) => {
                  const net = r.dr - r.cr;
                  return (
                    <tr key={r.code}>
                      <td className="mono">{r.code}</td>
                      <td style={{ fontWeight: 600 }}>{r.name}</td>
                      <td className="num">{formatInr(r.dr)}</td>
                      <td className="num">{formatInr(r.cr)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {net >= 0n ? `${formatInr(net)} Dr` : `${formatInr(-net)} Cr`}
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ background: 'var(--bg-app)', fontWeight: 700 }}>
                  <td colSpan={2}>Grand Total (Must Balance)</td>
                  <td className="num">{formatInr(totalTrialDr)}</td>
                  <td className="num">{formatInr(totalTrialCr)}</td>
                  <td className="num">{totalTrialDr === totalTrialCr ? 'BALANCED' : 'DIFF'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="erp-panel" aria-labelledby="jv-heading">
          <div className="erp-panel-header">
            <h2 id="jv-heading" className="erp-panel-title">
              Daybook & Journal Vouchers ({journals.length} Balanced Vouchers)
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
      </>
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
          <button
            type="button"
            className="erp-btn erp-btn-sm"
            onClick={() => void onDownloadTallyXml()}
          >
            Download Tally XML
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
