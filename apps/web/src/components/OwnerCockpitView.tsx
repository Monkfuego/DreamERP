import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Package,
  TrendingUp,
} from 'lucide-react';
import type {
  OwnerDashboardDto,
  ProfitabilityReportDto,
  PurchaseOrderDto,
  StockValuationRowDto,
  SupplierInvoiceDto,
} from '@dream-erp/api-contracts';
import { formatInr } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface OwnerCockpitViewProps {
  dashboard: OwnerDashboardDto | null;
  profitability?: ProfitabilityReportDto | null;
  purchaseOrders: PurchaseOrderDto[];
  valuation: StockValuationRowDto[];
  invoices: SupplierInvoiceDto[];
  onApprovePo: (poId: string) => Promise<void>;
  onNavigate: (tab: string) => void;
}

export function OwnerCockpitView({
  dashboard,
  profitability,
  purchaseOrders,
  valuation,
  invoices,
  onApprovePo,
  onNavigate,
}: OwnerCockpitViewProps) {
  const pendingPos = purchaseOrders.filter(
    (p) => p.status === 'PENDING_APPROVAL' || p.status === 'DRAFT',
  );

  const totalStockBig = valuation.reduce((s, r) => s + BigInt(r.totalValuePaise), 0n);
  const totalInvBig = invoices.reduce((s, i) => s + BigInt(i.totalPaise), 0n);
  const paidInvBig = invoices.reduce((s, i) => s + BigInt(i.paidPaise), 0n);

  return (
    <>
      {/* 4-Column Executive KPI Strip */}
      <section aria-label="Key Financial and Stock Indicators" className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Stock Valuation (Landed)</span>
            <Package size={15} strokeWidth={1.6} />
          </div>
          <div className="kpi-value">
            {dashboard ? formatInr(dashboard.totalStockValuationPaise) : '—'}
          </div>
          <div className="kpi-sub">
            Incl. {dashboard ? formatInr(dashboard.totalLandedChargesCapitalizedPaise) : '₹0.00'}{' '}
            capitalized freight
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Pending PO Approvals</span>
            <Clock size={15} strokeWidth={1.6} />
          </div>
          <div className="kpi-value">{dashboard?.pendingPoApprovalsCount ?? 0}</div>
          <div className="kpi-sub">
            Exposure: {dashboard ? formatInr(dashboard.pendingPoApprovalsPaise) : '₹0.00'}
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Open Payables</span>
            <IndianRupee size={15} strokeWidth={1.6} />
          </div>
          <div className="kpi-value">
            {dashboard ? formatInr(dashboard.openPayablesPaise) : '—'}
          </div>
          <div className="kpi-sub">
            Matched: {dashboard?.matchedInvoicesCount ?? 0} · Discrepancies:{' '}
            {dashboard?.discrepancyInvoicesCount ?? 0}
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Gross Margin (Landed)</span>
            <TrendingUp size={15} strokeWidth={1.6} />
          </div>
          <div className="kpi-value">
            {dashboard ? `${(dashboard.estimatedGrossMarginBps / 100).toFixed(2)}%` : '—'}
          </div>
          <div className="kpi-sub">Excludes recoverable GST ITC</div>
        </div>
      </section>

      {/* 2-Column Asymmetric Operational Split */}
      <div className="cockpit-grid">
        <div className="cockpit-col">
          {/* Pending Approvals */}
          <section className="erp-panel" aria-labelledby="pending-approvals-heading">
            <div className="erp-panel-header">
              <h2 id="pending-approvals-heading" className="erp-panel-title">
                <CheckCircle2 size={15} strokeWidth={1.7} />
                Purchase Orders Awaiting Approval ({pendingPos.length})
              </h2>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => onNavigate('purchase-orders')}
              >
                Open PO Register
                <ArrowUpRight size={13} />
              </button>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>PO Number</th>
                    <th>Supplier</th>
                    <th>Branch</th>
                    <th className="num">Order Total</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingPos.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ color: 'var(--ink-3)' }}>
                        All purchase orders are approved.
                      </td>
                    </tr>
                  ) : (
                    pendingPos.map((po) => (
                      <tr key={po.id}>
                        <td className="mono">{po.poNumber}</td>
                        <td>{po.supplierName}</td>
                        <td>{po.branchName}</td>
                        <td className="num" style={{ fontWeight: 600 }}>
                          {formatInr(po.totalPaise)}
                        </td>
                        <td>
                          <StatusStamp status={po.status} />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="erp-btn erp-btn-primary erp-btn-sm"
                            onClick={() => void onApprovePo(po.id)}
                          >
                            Approve PO
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Unified Transaction Timeline */}
          <section className="erp-panel" aria-labelledby="timeline-heading">
            <div className="erp-panel-header">
              <h2 id="timeline-heading" className="erp-panel-title">
                Unified Operations Timeline (Quote → Settlement)
              </h2>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th>Document</th>
                    <th>Counterparty / Ref</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(dashboard?.recentTimeline ?? []).map((row) => {
                    const targetTab =
                      row.stage === 'QUOTE'
                        ? 'quotes'
                        : row.stage === 'PO'
                          ? 'purchase-orders'
                          : row.stage === 'GRN'
                            ? 'grn'
                            : 'invoices';
                    return (
                      <tr
                        key={`${row.stage}-${row.refId}`}
                        className="clickable"
                        onClick={() => onNavigate(targetTab)}
                        title="Click to open module"
                      >
                        <td>
                          <StatusStamp status={row.stage} />
                        </td>
                        <td className="mono">{row.docNumber}</td>
                        <td>{row.partyName}</td>
                        <td className="num">{formatInr(row.amountPaise)}</td>
                        <td>
                          <StatusStamp status={row.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Analytical Column */}
        <div className="cockpit-col">
          <section className="erp-panel" aria-labelledby="stock-mix-heading">
            <div className="erp-panel-header">
              <h2 id="stock-mix-heading" className="erp-panel-title">
                <Package size={15} strokeWidth={1.7} />
                Inventory Capitalization by SKU
              </h2>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => onNavigate('stock')}
              >
                Ledger
              </button>
            </div>
            <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {valuation.length === 0 ? (
                <div style={{ color: 'var(--ink-3)', fontSize: '0.82rem' }}>
                  No stock movements posted yet.
                </div>
              ) : (
                valuation.map((row) => {
                  const pct =
                    totalStockBig > 0n
                      ? Number((BigInt(row.totalValuePaise) * 100n) / totalStockBig)
                      : 0;
                  return (
                    <div key={`${row.itemId}-${row.branchId}`}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.8rem',
                          marginBottom: '0.22rem',
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>
                          {row.name}{' '}
                          <span className="mono" style={{ color: 'var(--ink-3)', fontSize: '0.73rem' }}>
                            ({row.qtyOnHand} {row.baseUnit})
                          </span>
                        </span>
                        <span className="mono" style={{ fontWeight: 600 }}>
                          {formatInr(row.totalValuePaise)}
                        </span>
                      </div>
                      <div className="bar-track" aria-hidden="true">
                        <div className="bar-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="erp-panel" aria-labelledby="ap-health-heading">
            <div className="erp-panel-header">
              <h2 id="ap-health-heading" className="erp-panel-title">
                <AlertTriangle size={15} strokeWidth={1.7} />
                3-Way Match & Payables Control
              </h2>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                onClick={() => onNavigate('invoices')}
              >
                Review
              </button>
            </div>
            <div className="erp-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--ink-2)' }}>Total Billed Payables</span>
                <span className="mono" style={{ fontWeight: 700 }}>{formatInr(totalInvBig)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--ink-2)' }}>Settled / Paid</span>
                <span className="mono" style={{ color: 'var(--ok-tx)', fontWeight: 600 }}>
                  {formatInr(paidInvBig)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--silver-line-soft)', paddingTop: '0.45rem' }}>
                <span style={{ fontWeight: 600 }}>Outstanding Balance</span>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {formatInr(totalInvBig - paidInvBig)}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {profitability && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
          <section className="erp-panel">
            <div className="erp-panel-header">
              <h2 className="erp-panel-title">
                <TrendingUp size={15} strokeWidth={1.7} /> SKU Margin & Profitability
              </h2>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('sales')}>
                Sales
              </button>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>SKU / Item</th>
                    <th className="num">Qty</th>
                    <th className="num">Revenue</th>
                    <th className="num">Gross Profit</th>
                    <th className="num">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {profitability.skuProfitability.map((r) => (
                    <tr key={r.itemId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{r.itemName}</div>
                        <div className="muted mono" style={{ fontSize: '0.72rem' }}>{r.sku}</div>
                      </td>
                      <td className="num mono">{r.qtySold}</td>
                      <td className="num mono">{formatInr(r.revenuePaise)}</td>
                      <td className="num mono" style={{ color: 'var(--ok-tx)', fontWeight: 600 }}>
                        {formatInr(r.grossProfitPaise)}
                      </td>
                      <td className="num mono">{r.marginPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                  {profitability.skuProfitability.length === 0 && (
                    <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 16 }}>Post a GST sale to view SKU margins.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="erp-panel">
            <div className="erp-panel-header">
              <h2 className="erp-panel-title">
                <IndianRupee size={15} strokeWidth={1.7} /> Customer Margin & Operating Overhead
              </h2>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('expenses')}>
                Expenses
              </button>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th className="num">Bills</th>
                    <th className="num">Net Sales</th>
                    <th className="num">Gross Profit</th>
                    <th className="num">Margin</th>
                  </tr>
                </thead>
                <tbody>
                  {profitability.customerProfitability.map((c) => (
                    <tr key={c.customerId}>
                      <td style={{ fontWeight: 600 }}>{c.customerName}</td>
                      <td className="num mono">{c.invoiceCount}</td>
                      <td className="num mono">{formatInr(c.revenuePaise)}</td>
                      <td className="num mono" style={{ color: 'var(--ok-tx)', fontWeight: 600 }}>
                        {formatInr(c.grossProfitPaise)}
                      </td>
                      <td className="num mono">{c.marginPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                  {profitability.customerProfitability.length === 0 && (
                    <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 16 }}>No customer sales posted yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="erp-panel-body" style={{ borderTop: '1px solid var(--silver-line-soft)', display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
              <span className="muted">Total Operating Overheads (Rent, Power, Freight, etc.)</span>
              <strong className="mono">{formatInr(profitability.totalOperatingExpensePaise)}</strong>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
