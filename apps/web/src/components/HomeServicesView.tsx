import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Calculator,
  ClipboardList,
  Database,
  FileCheck2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  PackageCheck,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  BatchLotDto,
  OwnerDashboardDto,
  PurchaseOrderDto,
  SalesInvoiceDto,
} from '@dream-erp/api-contracts';
import { formatInr } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

export interface ServiceTile {
  id: string;
  label: string;
  sub: string;
  shortcut?: string;
  icon: typeof Receipt;
  iconBg: string;
  iconColor: string;
  tab: string;
}

const SERVICE_TILES: ServiceTile[] = [
  { id: 'sales', label: 'GST Billing', sub: 'Fast invoice & POS', shortcut: 'Alt+N', icon: Receipt, iconBg: '#e0e7ff', iconColor: '#3730a3', tab: 'sales:new-bill' },
  { id: 'stock', label: 'Inventory & Stock', sub: 'In / Out & Transfers', shortcut: 'Alt+5', icon: Boxes, iconBg: '#d1fae5', iconColor: '#047857', tab: 'stock:overview' },
  { id: 'products', label: 'Products & Pricing', sub: 'SKUs, HSN & GST', icon: Database, iconBg: '#ccfbf1', iconColor: '#0f766e', tab: 'stock:products' },
  { id: 'grn', label: 'Receive Goods', sub: 'GRN & batch log', shortcut: 'Alt+4', icon: PackageCheck, iconBg: '#dcfce7', iconColor: '#15803d', tab: 'grn' },
  { id: 'po', label: 'Purchase Orders', sub: 'Approve & order', shortcut: 'Alt+3', icon: ClipboardList, iconBg: '#fef3c7', iconColor: '#b45309', tab: 'purchase-orders' },
  { id: 'quotes', label: 'Supplier Quotes', sub: 'Compare rates', shortcut: 'Alt+2', icon: FileSpreadsheet, iconBg: '#ffedd5', iconColor: '#c2410c', tab: 'quotes' },
  { id: 'landed', label: 'Landed Cost', sub: 'Freight & duty', shortcut: 'Alt+6', icon: Calculator, iconBg: '#fae8ff', iconColor: '#86198f', tab: 'landed-cost' },
  { id: 'match', label: 'Purchase Bills & GST', sub: 'PO ↔ GRN ↔ Bill', shortcut: 'Alt+7', icon: FileCheck2, iconBg: '#ede9fe', iconColor: '#6d28d9', tab: 'invoices' },
  { id: 'layout', label: 'Bill Print Layout', sub: 'Presets & design', icon: LayoutTemplate, iconBg: '#e0f2fe', iconColor: '#0369a1', tab: 'sales:print-layout' },
  { id: 'cockpit', label: 'Owner Cockpit', sub: 'Margins & approvals', shortcut: 'Alt+1', icon: LayoutDashboard, iconBg: '#dbeafe', iconColor: '#1d4ed8', tab: 'cockpit' },
  { id: 'journals', label: 'Daybook & Ledger', sub: 'Vouchers & Trial Bal.', icon: BookOpen, iconBg: '#f3e8ff', iconColor: '#7e22ce', tab: 'journals' },
  { id: 'tally', label: 'Tally Export', sub: 'TallyPrime vouchers', icon: ArrowLeftRight, iconBg: '#ecfeff', iconColor: '#0e7490', tab: 'tally' },
  { id: 'iam', label: 'Staff & Access', sub: 'Roles & limits', shortcut: 'Alt+8', icon: Lock, iconBg: '#f1f5f9', iconColor: '#334155', tab: 'iam' },
  { id: 'audit', label: 'Activity Log', sub: 'Change history', icon: History, iconBg: '#f4f4f5', iconColor: '#52525b', tab: 'audit' },
];

interface HomeServicesViewProps {
  allowedTabs: string[];
  dashboard: OwnerDashboardDto | null;
  pendingPoCount: number;
  purchaseOrders: PurchaseOrderDto[];
  salesInvoices: SalesInvoiceDto[];
  batches: BatchLotDto[];
  onApprovePo: (poId: string) => Promise<void>;
  onCollectPayment: (invoiceId: string, amountPaise: string, reference: string) => Promise<void>;
  onNavigate: (tab: string) => void;
}

export function HomeServicesView({
  allowedTabs,
  dashboard,
  pendingPoCount,
  purchaseOrders,
  salesInvoices,
  batches,
  onApprovePo,
  onCollectPayment,
  onNavigate,
}: HomeServicesViewProps) {
  const visibleTiles = SERVICE_TILES.filter((t) => allowedTabs.includes(t.tab.split(':')[0]));
  const pendingPos = purchaseOrders.filter((p) => p.status === 'PENDING_APPROVAL' || p.status === 'DRAFT');
  const unpaidSales = salesInvoices.filter((s) => s.status !== 'CANCELLED' && s.paymentStatus !== 'PAID');
  const expiringBatches = batches.filter((b) => b.daysToExpiry <= 90);
  const totalReceivablesPaise = unpaidSales.reduce(
    (s, inv) => s + (BigInt(inv.totalPaise) - BigInt(inv.paidPaise)),
    0n,
  );
  const totalPayablesPaise = BigInt(dashboard?.openPayablesPaise ?? '0');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Zoho-Style Receivables & Payables Strip */}
      <section className="kpi-strip" aria-label="Receivables and Payables">
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Total Receivables</span>
            {allowedTabs.includes('sales') && (
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('sales:new-bill')}>
                + New Bill
              </button>
            )}
          </div>
          <div className="kpi-value">{formatInr(totalReceivablesPaise)}</div>
          <div style={{ height: '6px', borderRadius: '4px', background: '#e4e4e7', overflow: 'hidden', display: 'flex', margin: '0.2rem 0' }}>
            <div style={{ width: totalReceivablesPaise > 0n ? '100%' : '0%', background: '#2563eb' }} />
          </div>
          <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Current: <strong className="mono">{formatInr(totalReceivablesPaise)}</strong></span>
            <span>{unpaidSales.length} unpaid bill(s)</span>
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Total Payables</span>
            {allowedTabs.includes('invoices') && (
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('invoices')}>
                + New Bill
              </button>
            )}
          </div>
          <div className="kpi-value">{formatInr(totalPayablesPaise)}</div>
          <div style={{ height: '6px', borderRadius: '4px', background: '#e4e4e7', overflow: 'hidden', display: 'flex', margin: '0.2rem 0' }}>
            <div style={{ width: totalPayablesPaise > 0n ? '100%' : '0%', background: '#f59e0b' }} />
          </div>
          <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Current: <strong className="mono">{formatInr(totalPayablesPaise)}</strong></span>
            <span>{pendingPoCount} pending PO(s)</span>
          </div>
        </div>
      </section>

      {/* Reference Bento Overview Card */}
      <section className="bento-overview-card" aria-label="Overview">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600, color: 'var(--ink-1)' }}>
            Overview
          </h2>
          <span style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>Live FY 2026–27</span>
        </div>

        <div className="bento-overview-grid">
          <div className="bento-metric">
            <span className="bento-icon-circle">
              <Wallet size={18} strokeWidth={1.75} />
            </span>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
                Stock Valuation
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div className="bento-big-num">
                  {dashboard ? formatInr(dashboard.totalStockValuationPaise) : '—'}
                </div>
                <svg width="78" height="36" viewBox="0 0 78 36" aria-hidden="true">
                  <path
                    d="M2 26 C 14 26, 20 32, 28 24 C 36 16, 40 6, 52 8 C 64 10, 68 22, 76 18"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="trend-pill trend-up">
                <ArrowUpRight size={12} />
                +{dashboard ? formatInr(dashboard.totalLandedChargesCapitalizedPaise) : '₹0'} freight
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>incl. landed cost</span>
            </div>
          </div>

          <div className="bento-metric">
            <span className="bento-icon-circle">
              <ClipboardList size={18} strokeWidth={1.75} />
            </span>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
                Open Payables
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div className="bento-big-num">
                  {dashboard ? formatInr(dashboard.openPayablesPaise) : '—'}
                </div>
                <svg width="78" height="36" viewBox="0 0 78 36" aria-hidden="true">
                  <path
                    d="M2 12 C 16 14, 24 22, 36 20 C 48 18, 56 28, 76 26"
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="trend-pill trend-up">
                {pendingPoCount} Pending POs
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>
                {dashboard?.matchedInvoicesCount ?? 0} matched bills
              </span>
            </div>
          </div>

          <div className="bento-metric">
            <span className="bento-icon-circle">
              <TrendingUp size={18} strokeWidth={1.75} />
            </span>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--ink-2)', marginBottom: '0.25rem' }}>
                Gross Margin
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div className="bento-big-num">
                  {dashboard ? `${(dashboard.estimatedGrossMarginBps / 100).toFixed(1)}%` : '—'}
                </div>
                <svg width="78" height="36" viewBox="0 0 78 36" aria-hidden="true">
                  <path
                    d="M2 28 C 18 28, 28 20, 42 18 C 56 16, 62 6, 76 4"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="trend-pill trend-up">Healthy</span>
              <span style={{ fontSize: '0.74rem', color: 'var(--ink-3)' }}>net of landed cost</span>
            </div>
          </div>
        </div>
      </section>

      {/* Today's Action Queue */}
      {(pendingPos.length > 0 || unpaidSales.length > 0 || expiringBatches.length > 0) && (
        <section className="bento-overview-card" aria-label="Today's Action Queue">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600, color: 'var(--ink-1)' }}>
              Today&apos;s Action Queue
            </h2>
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>
              Take action directly without switching screens
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
            {pendingPos.slice(0, 3).map((po) => (
              <div key={po.id} style={{ padding: '0.75rem 0.9rem', border: '1px solid var(--border-silver)', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Pending PO Approval</div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>{po.poNumber} · {formatInr(po.totalPaise)}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>{po.supplierName}</div>
                </div>
                {allowedTabs.includes('cockpit') && (
                  <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => void onApprovePo(po.id)}>
                    Approve
                  </button>
                )}
              </div>
            ))}
            {unpaidSales.slice(0, 3).map((inv) => {
              const bal = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
              return (
                <div key={inv.id} style={{ padding: '0.75rem 0.9rem', border: '1px solid var(--border-silver)', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Customer Payment Due</div>
                    <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>{inv.invoiceNumber} · {formatInr(bal)}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>{inv.customerName}</div>
                  </div>
                  <button
                    type="button"
                    className="erp-btn erp-btn-primary erp-btn-sm"
                    onClick={() => void onCollectPayment(inv.id, bal.toString(), `RCPT-${Date.now().toString().slice(-5)}`)}
                  >
                    Collect
                  </button>
                </div>
              );
            })}
            {expiringBatches.slice(0, 2).map((b) => (
              <div key={b.id} style={{ padding: '0.75rem 0.9rem', border: '1px solid var(--border-silver)', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>Batch Expiring in {b.daysToExpiry}d</div>
                  <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem' }}>{b.batchNumber} · {b.qtyRemaining} left</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)' }}>{b.itemName}</div>
                </div>
                <StatusStamp status="EXPIRING SOON" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sales Figures & Top Products */}
      {salesInvoices.length > 0 && (() => {
        const active = salesInvoices.filter((s) => s.status !== 'CANCELLED');
        const totalSales = active.reduce((a, s) => a + Number(s.totalPaise) / 100, 0);
        const byStatus = {
          PAID: active.filter((s) => s.paymentStatus === 'PAID').reduce((a, s) => a + Number(s.totalPaise) / 100, 0),
          PARTIAL: active.filter((s) => s.paymentStatus === 'PARTIAL').reduce((a, s) => a + Number(s.totalPaise) / 100, 0),
          UNPAID: active.filter((s) => s.paymentStatus === 'UNPAID').reduce((a, s) => a + Number(s.totalPaise) / 100, 0),
        };
        const skuTotals = new Map<string, { name: string; qty: number; rev: number }>();
        for (const inv of active) {
          for (const ln of inv.lines) {
            const cur = skuTotals.get(ln.itemId) ?? { name: ln.itemName, qty: 0, rev: 0 };
            cur.qty += ln.qty;
            cur.rev += Number(ln.lineTotalPaise) / 100;
            skuTotals.set(ln.itemId, cur);
          }
        }
        const topSkus = Array.from(skuTotals.values()).sort((a, b) => b.rev - a.rev).slice(0, 4);
        const maxSkuRev = Math.max(1, ...topSkus.map((s) => s.rev));
        return (
          <section className="bento-overview-card" aria-label="Sales Summary">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--ink-1)' }}>
                  Sales Summary — ₹{totalSales.toLocaleString('en-IN', { maximumFractionDigits: 0 })} across {active.length} Bills
                </div>
                <div className="muted" style={{ fontSize: '0.76rem' }}>
                  Top selling products and how much payment has been collected vs pending credit
                </div>
              </div>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('analytics')}>
                Full Forecast & Targets
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.35rem', alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Top Selling Products
                </div>
                {topSkus.map((s) => (
                  <div key={s.name} style={{ fontSize: '0.8rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{s.name} <span className="muted">({s.qty} sold)</span></span>
                      <strong className="mono">₹{s.rev.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
                    </div>
                    <div style={{ height: 7, background: '#f4f4f5', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.round((s.rev / maxSkuRev) * 100)}%`, height: '100%', background: '#2563eb' }} />
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--ink-2)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Payment Collection Status
                </div>
                {([
                  ['Collected (Paid)', byStatus.PAID, '#10b981'],
                  ['Partially Paid', byStatus.PARTIAL, '#f59e0b'],
                  ['Pending Credit', byStatus.UNPAID, '#2563eb'],
                ] as const).map(([label, amt, color]) => {
                  const pct = totalSales > 0 ? Math.round((amt / totalSales) * 100) : 0;
                  return (
                    <div key={label} style={{ fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span>{label} <span className="muted">({pct}%)</span></span>
                        <strong className="mono">₹{amt.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong>
                      </div>
                      <div style={{ height: 7, background: '#f4f4f5', borderRadius: 99, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Quick Services Bento Card */}
      <section className="bento-overview-card" aria-label="Quick Services">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 600, color: 'var(--ink-1)' }}>
            Quick services
          </h2>
          <span style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>
            Use Arrow keys + Enter to navigate, or Ctrl+K to search
          </span>
        </div>
        <div
          className="icon-wall"
          role="grid"
          aria-label="Quick Services Grid"
          onKeyDown={(e) => {
            const buttons = Array.from(
              e.currentTarget.querySelectorAll<HTMLButtonElement>('button.icon-tile'),
            );
            const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (idx === -1) return;
            const cols = Math.max(1, Math.floor(e.currentTarget.clientWidth / 170));
            let nextIdx = -1;
            if (e.key === 'ArrowRight') nextIdx = Math.min(buttons.length - 1, idx + 1);
            else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, idx - 1);
            else if (e.key === 'ArrowDown') nextIdx = Math.min(buttons.length - 1, idx + cols);
            else if (e.key === 'ArrowUp') nextIdx = Math.max(0, idx - cols);
            if (nextIdx !== -1 && nextIdx !== idx) {
              e.preventDefault();
              buttons[nextIdx]?.focus();
            }
          }}
        >
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                className="icon-tile"
                title={tile.shortcut ? `${tile.label} (${tile.shortcut})` : tile.label}
                onClick={() => onNavigate(tile.tab)}
              >
                <span
                  className="icon-tile-box"
                  style={{ background: tile.iconBg, color: tile.iconColor, borderColor: 'transparent' }}
                >
                  <Icon size={16} strokeWidth={1.9} />
                </span>
                <div>
                  <div className="icon-tile-label">{tile.label}</div>
                  <div className="icon-tile-sub">{tile.sub}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
