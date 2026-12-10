import {
  ArrowLeftRight,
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
} from 'lucide-react';
import type { OwnerDashboardDto } from '@dream-erp/api-contracts';
import { formatInr } from '../api/erpClient';

export interface ServiceTile {
  id: string;
  label: string;
  sub: string;
  shortcut?: string;
  icon: typeof Receipt;
  tab: string;
}

const SERVICE_TILES: ServiceTile[] = [
  { id: 'sales', label: 'GST Billing', sub: 'Fast invoice & POS', shortcut: 'Alt+N', icon: Receipt, tab: 'sales:new-bill' },
  { id: 'stock', label: 'Inventory & Stock', sub: 'In / Out & Transfers', shortcut: 'Alt+5', icon: Boxes, tab: 'stock:overview' },
  { id: 'products', label: 'Products (Add/Del)', sub: 'SKUs, HSN & GST', icon: Database, tab: 'stock:products' },
  { id: 'grn', label: 'Receive Goods', sub: 'GRN & batch log', shortcut: 'Alt+4', icon: PackageCheck, tab: 'grn' },
  { id: 'po', label: 'Purchase Orders', sub: 'Approve & order', shortcut: 'Alt+3', icon: ClipboardList, tab: 'purchase-orders' },
  { id: 'quotes', label: 'Supplier Quotes', sub: 'Compare rates', shortcut: 'Alt+2', icon: FileSpreadsheet, tab: 'quotes' },
  { id: 'landed', label: 'Landed Cost', sub: 'Freight & duty', shortcut: 'Alt+6', icon: Calculator, tab: 'landed-cost' },
  { id: 'match', label: '3-Way Bill Match', sub: 'PO ↔ GRN ↔ Bill', shortcut: 'Alt+7', icon: FileCheck2, tab: 'invoices' },
  { id: 'layout', label: 'Bill Print Layout', sub: 'Presets & design', icon: LayoutTemplate, tab: 'sales:print-layout' },
  { id: 'cockpit', label: 'Owner Cockpit', sub: 'Margins & approvals', shortcut: 'Alt+1', icon: LayoutDashboard, tab: 'cockpit' },
  { id: 'journals', label: 'General Ledger', sub: 'Double-entry JVs', icon: BookOpen, tab: 'journals' },
  { id: 'tally', label: 'TallyPrime Bridge', sub: 'JSON 7.0 export', icon: ArrowLeftRight, tab: 'tally' },
  { id: 'iam', label: 'IAM & Operators', sub: 'Roles & limits', shortcut: 'Alt+8', icon: Lock, tab: 'iam' },
  { id: 'audit', label: 'Audit Trail', sub: 'Immutable log', icon: History, tab: 'audit' },
];

interface HomeServicesViewProps {
  allowedTabs: string[];
  dashboard: OwnerDashboardDto | null;
  pendingPoCount: number;
  onNavigate: (tab: string) => void;
}

export function HomeServicesView({
  allowedTabs,
  dashboard,
  pendingPoCount,
  onNavigate,
}: HomeServicesViewProps) {
  const visibleTiles = SERVICE_TILES.filter((t) => allowedTabs.includes(t.tab.split(':')[0]));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Icon Wall: Quick Services */}
      <section aria-label="Quick Services">
        <div className="icon-wall">
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                className="icon-tile"
                onClick={() => onNavigate(tile.tab)}
              >
                <div className="icon-tile-top">
                  <span className="icon-tile-box">
                    <Icon size={18} strokeWidth={1.7} />
                  </span>
                  {tile.shortcut && <span className="quickrail-key">{tile.shortcut}</span>}
                </div>
                <div className="icon-tile-label">{tile.label}</div>
                <div className="icon-tile-sub">{tile.sub}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4 KPI Cards (Image 5) */}
      <section aria-label="Business Snapshot" className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Stock Valuation</span>
          </div>
          <div className="kpi-value">
            {dashboard ? formatInr(dashboard.totalStockValuationPaise) : '—'}
          </div>
          <div className="kpi-sub">
            Incl. {dashboard ? formatInr(dashboard.totalLandedChargesCapitalizedPaise) : '₹0.00'} freight
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Pending Approvals</span>
          </div>
          <div className="kpi-value">{pendingPoCount}</div>
          <div className="kpi-sub">
            Value: {dashboard ? formatInr(dashboard.pendingPoApprovalsPaise) : '₹0.00'}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Open Payables</span>
          </div>
          <div className="kpi-value">
            {dashboard ? formatInr(dashboard.openPayablesPaise) : '—'}
          </div>
          <div className="kpi-sub">
            Matched: {dashboard?.matchedInvoicesCount ?? 0} · Discrepancy: {dashboard?.discrepancyInvoicesCount ?? 0}
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-head">
            <span>Gross Margin</span>
          </div>
          <div className="kpi-value">
            {dashboard ? `${(dashboard.estimatedGrossMarginBps / 100).toFixed(2)}%` : '—'}
          </div>
          <div className="kpi-sub">Net of landed cost</div>
        </div>
      </section>

      {/* Clean Trend & Activity Card */}
      <section className="erp-panel" aria-labelledby="trend-heading">
        <div className="erp-panel-header">
          <h2 id="trend-heading" className="erp-panel-title">
            Operational Activity & Cashflow Trajectory
          </h2>
          <button type="button" className="erp-btn erp-btn-sm" onClick={() => onNavigate('cockpit')}>
            Open Full Cockpit
          </button>
        </div>
        <div className="erp-panel-body">
          <svg viewBox="0 0 800 130" style={{ width: '100%', height: '130px', display: 'block' }} aria-label="Operational trajectory chart">
            <line x1="0" y1="110" x2="800" y2="110" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="0" y1="65" x2="800" y2="65" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="0" y1="20" x2="800" y2="20" stroke="#f1f5f9" strokeWidth="1" strokeDasharray="4 4" />
            <polyline
              fill="none"
              stroke="#1e3a5f"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points="20,95 150,55 280,75 430,30 580,58 760,22"
            />
            {[
              [20, 95],
              [150, 55],
              [280, 75],
              [430, 30],
              [580, 58],
              [760, 22],
            ].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="4" fill="#ffffff" stroke="#1e3a5f" strokeWidth="2" />
            ))}
          </svg>
        </div>
      </section>
    </div>
  );
}
