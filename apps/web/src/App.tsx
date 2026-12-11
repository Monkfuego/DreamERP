import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Boxes,
  ChevronRight,
  ClipboardList,
  Cpu,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingReportsDto,
  AllocateLandedCostRequest,
  AuditLogDto,
  BatchLotDto,
  BranchDto,
  CreateGrnRequest,
  CreateIamUserRequest,
  CreateInvoiceRequest,
  CreateManualJournalRequest,
  CreateQuoteRequest,
  CreateSalesInvoiceRequest,
  CreditNoteDto,
  CreditNoteRequest,
  CustomerDto,
  DocumentExtractionRequest,
  GoodsReceiptDto,
  GstSummaryDto,
  IamUserDto,
  ItemDto,
  JournalEntryDto,
  LandedCostAllocationDto,
  NotificationItemDto,
  OwnerDashboardDto,
  ProfitabilityReportDto,
  PurchaseOrderDto,
  QuickStockMovementRequest,
  RecordPaymentRequest,
  SalesInvoiceDto,
  StockMovementDto,
  StockValuationRowDto,
  SupplierDto,
  SupplierInvoiceDto,
  SupplierQuoteDto,
  TransferStockRequest,
  UpdateCustomerRequest,
  UpdateIamUserRequest,
  UpdateItemRequest,
  UpdateSalesInvoiceRequest,
  UpdateSupplierRequest,
  UserRole,
} from '@dream-erp/api-contracts';
import { createSyncEngine, ErpApiClient } from './api/erpClient';
import { AccountingView } from './components/AccountingView';
import { AnalyticsForecastView } from './components/AnalyticsForecastView';
import { BusinessPinboardModal } from './components/BusinessPinboardModal';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { CrmPipelineView } from './components/CrmPipelineView';
import { DreamAiDrawer } from './components/DreamAiDrawer';
import { ExpensesView } from './components/ExpensesView';
import { HomeServicesView } from './components/HomeServicesView';
import { IamView } from './components/IamView';
import { LandedCostView } from './components/LandedCostView';
import { LoginView, type SessionUser } from './components/LoginView';
import { MastersAuditView } from './components/MastersAuditView';
import { OwnerCockpitView } from './components/OwnerCockpitView';
import { ProcurementView } from './components/ProcurementView';
import { SalesBillingView } from './components/SalesBillingView';
import { UnifiedOpsView } from './components/UnifiedOpsView';
import { WarehouseView } from './components/WarehouseView';

type NavTab =
  | 'home'
  | 'cockpit'
  | 'analytics'
  | 'ops-desk'
  | 'crm'
  | 'sales'
  | 'quotes'
  | 'purchase-orders'
  | 'grn'
  | 'stock'
  | 'landed-cost'
  | 'invoices'
  | 'expenses'
  | 'journals'
  | 'tally'
  | 'masters'
  | 'iam'
  | 'audit';

interface RoleConfig {
  label: string;
  defaultTab: NavTab;
  allowedTabs: NavTab[];
}

const ROLE_CONFIG: Record<UserRole, RoleConfig> = {
  owner: {
    label: 'Owner / Director',
    defaultTab: 'home',
    allowedTabs: [
      'home',
      'cockpit',
      'analytics',
      'ops-desk',
      'crm',
      'sales',
      'quotes',
      'purchase-orders',
      'grn',
      'stock',
      'landed-cost',
      'invoices',
      'expenses',
      'journals',
      'tally',
      'masters',
      'iam',
      'audit',
    ],
  },
  procurement_manager: {
    label: 'Procurement Manager',
    defaultTab: 'home',
    allowedTabs: ['home', 'ops-desk', 'quotes', 'purchase-orders', 'stock', 'landed-cost', 'masters', 'iam'],
  },
  warehouse_manager: {
    label: 'Warehouse / Storekeeper',
    defaultTab: 'home',
    allowedTabs: ['home', 'ops-desk', 'grn', 'stock', 'purchase-orders'],
  },
  accounts_manager: {
    label: 'Accounts / Biller',
    defaultTab: 'home',
    allowedTabs: ['home', 'ops-desk', 'crm', 'sales', 'invoices', 'expenses', 'landed-cost', 'journals', 'tally', 'audit'],
  },
  salesperson: {
    label: 'Salesperson / Biller',
    defaultTab: 'home',
    allowedTabs: ['home', 'ops-desk', 'crm', 'sales', 'stock', 'masters'],
  },
  external_ca: {
    label: 'External CA (Read-Only)',
    defaultTab: 'home',
    allowedTabs: ['home', 'journals', 'invoices', 'tally', 'audit'],
  },
};

const TAB_LABELS: Record<NavTab, string> = {
  home: 'Quick Services',
  cockpit: 'Owner Cockpit',
  analytics: 'Analytics & Forecast',
  'ops-desk': 'Operations Desk',
  crm: 'CRM & Sales Orders',
  sales: 'GST Billing & Layout',
  quotes: 'Supplier Quotes',
  'purchase-orders': 'Purchase Orders',
  grn: 'Goods Receipts (GRN)',
  stock: 'Inventory & Products',
  'landed-cost': 'Landed Cost Engine',
  invoices: 'Purchase Bills & GST',
  expenses: 'Expenses & Debit Notes',
  journals: 'Daybook & Ledger',
  tally: 'Tally Export',
  masters: 'Suppliers & Catalogue',
  iam: 'Staff & Access',
  audit: 'Activity Log',
};

const SHORTCUT_TABS: NavTab[] = [
  'cockpit',
  'quotes',
  'purchase-orders',
  'grn',
  'stock',
  'landed-cost',
  'invoices',
  'iam',
];

const FONT_SCALES = [
  { label: 'A-', title: 'Compact (13px)', size: '13px' },
  { label: 'A', title: 'Standard (14px)', size: '14px' },
  { label: 'A+', title: 'Comfortable (16px)', size: '16px' },
  { label: 'A++', title: 'Large (18px)', size: '18px' },
];

export function App() {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(() => {
    try {
      const raw = localStorage.getItem('dreamerp_session_v1');
      return raw ? (JSON.parse(raw) as SessionUser) : null;
    } catch {
      return null;
    }
  });
  const role: UserRole = sessionUser?.role ?? 'owner';
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [salesSubTab, setSalesSubTab] = useState<'new-bill' | 'register' | 'customers' | 'print-layout'>('new-bill');
  const [crmSubTab, setCrmSubTab] = useState<'pipeline' | 'orders'>('pipeline');
  const [stockSubTab, setStockSubTab] = useState<'overview' | 'products' | 'transfers' | 'ledger'>('overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiInitialCommand, setAiInitialCommand] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pinboardOpen, setPinboardOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItemDto[]>([]);
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [focusInvoiceId, setFocusInvoiceId] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<string>(
    () => localStorage.getItem('dreamerp_font_size') ?? '14px',
  );

  const [apiConnected, setApiConnected] = useState<boolean>(true);
  const [booting, setBooting] = useState<boolean>(true);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);
  const [syncState, setSyncState] = useState<'SYNCED' | 'PENDING' | 'CONFLICT'>('SYNCED');

  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [activeBranchId, setActiveBranchId] = useState('');
  const [iamUsers, setIamUsers] = useState<IamUserDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [items, setItems] = useState<ItemDto[]>([]);
  const [quotes, setQuotes] = useState<SupplierQuoteDto[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderDto[]>([]);
  const [grns, setGrns] = useState<GoodsReceiptDto[]>([]);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [valuation, setValuation] = useState<StockValuationRowDto[]>([]);
  const [landedCosts, setLandedCosts] = useState<LandedCostAllocationDto[]>([]);
  const [invoices, setInvoices] = useState<SupplierInvoiceDto[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoiceDto[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditNoteDto[]>([]);
  const [batches, setBatches] = useState<BatchLotDto[]>([]);
  const [journals, setJournals] = useState<JournalEntryDto[]>([]);
  const [dashboard, setDashboard] = useState<OwnerDashboardDto | null>(null);
  const [profitability, setProfitability] = useState<ProfitabilityReportDto | null>(null);
  const [gstSummary, setGstSummary] = useState<GstSummaryDto | null>(null);
  const [accountingReports, setAccountingReports] = useState<AccountingReportsDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [tallyExport, setTallyExport] = useState<Record<string, unknown> | null>(null);

  const roleRef = useRef(role);
  roleRef.current = role;
  const api = useMemo(() => new ErpApiClient(() => roleRef.current), []);
  const { storage: outboxStorage, engine: syncEngine } = useMemo(
    () => createSyncEngine(api),
    [api],
  );

  useEffect(() => {
    document.documentElement.style.setProperty('--erp-font-size', fontSize);
    localStorage.setItem('dreamerp_font_size', fontSize);
  }, [fontSize]);

  const allowedTabs = ROLE_CONFIG[role].allowedTabs;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.altKey && e.key.toLowerCase() === 'g')) {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      } else if (!isTyping && e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (!isTyping && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((s) => !s);
      } else if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setQuickCreateOpen(false);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        if (allowedTabs.includes('sales')) {
          e.preventDefault();
          setSalesSubTab('new-bill');
          setActiveTab('sales');
        }
      } else if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setActiveTab('home');
      } else if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAiDrawerOpen((prev) => !prev);
      } else if (e.altKey && e.key >= '1' && e.key <= '8') {
        const target = SHORTCUT_TABS[Number(e.key) - 1];
        if (target && allowedTabs.includes(target)) {
          e.preventDefault();
          setActiveTab(target);
        }
      } else if (
        !isTyping &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        const activeEl = document.activeElement as HTMLElement | null;
        if (e.defaultPrevented) return;
        e.preventDefault();
        const modal = document.querySelector<HTMLElement>('.erp-modal');
        const scope: HTMLElement =
          modal ??
          (activeEl?.closest('.erp-tree-sidebar') as HTMLElement | null) ??
          document.getElementById('main-workspace') ??
          document.body;
        const focusables = Array.from(
          scope.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), [tabindex="0"], tr.clickable',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const idx = activeEl ? focusables.indexOf(activeEl) : -1;
        const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
        const nextIdx =
          idx === -1
            ? delta > 0
              ? 0
              : focusables.length - 1
            : (idx + delta + focusables.length) % focusables.length;
        const nextEl = focusables[nextIdx];
        nextEl?.focus();
        nextEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allowedTabs]);

  const refreshOutboxCount = useCallback(async () => {
    const pending = await outboxStorage.listPending();
    setPendingOutboxCount(pending.length);
    if (pending.length > 0 && syncState !== 'CONFLICT') {
      setSyncState('PENDING');
    } else if (pending.length === 0 && syncState === 'PENDING') {
      setSyncState('SYNCED');
    }
  }, [outboxStorage, syncState]);

  const loadAll = useCallback(async () => {
    try {
      const [
        br,
        usr,
        sup,
        cust,
        it,
        qt,
        po,
        gr,
        mv,
        val,
        lc,
        inv,
        sInv,
        cnList,
        batchList,
        jv,
        dash,
        prof,
        notifs,
        gstSum,
        rep,
        aud,
      ] = await Promise.all([
        api.listBranches(),
        api.listIamUsers(),
        api.listSuppliers(),
        api.listCustomers(),
        api.listItems(),
        api.listQuotes(),
        api.listPurchaseOrders(),
        api.listGrns(),
        api.listStockMovements(),
        api.getStockValuation(),
        api.listLandedCosts(),
        api.listInvoices(),
        api.listSalesInvoices(),
        api.listCreditNotes(),
        api.listBatches(),
        api.listJournals(),
        api.getOwnerDashboard(),
        api.getProfitabilityReport(),
        api.listNotifications(),
        api.getGstSummary(),
        api.getAccountingReports(),
        api.listAuditLogs(),
      ]);
      setBranches(br);
      if (!activeBranchId && br[0]) setActiveBranchId(br[0].id);
      setIamUsers(usr);
      setSuppliers(sup);
      setCustomers(cust);
      setItems(it);
      setQuotes(qt);
      setPurchaseOrders(po);
      setGrns(gr);
      setMovements(mv);
      setValuation(val);
      setLandedCosts(lc);
      setInvoices(inv);
      setSalesInvoices(sInv);
      setCreditNotes(cnList);
      setBatches(batchList);
      setJournals(jv);
      setDashboard(dash);
      setProfitability(prof);
      setNotifications(notifs);
      setGstSummary(gstSum);
      setAccountingReports(rep);
      setAuditLogs(aud);
      setApiConnected(true);
    } catch {
      setApiConnected(false);
    }
    await refreshOutboxCount();
  }, [api, activeBranchId, refreshOutboxCount]);

  useEffect(() => {
    const minDelay = new Promise((r) => setTimeout(r, 450));
    Promise.all([loadAll(), minDelay]).finally(() => setBooting(false));
  }, [loadAll]);

  function handleLogin(user: SessionUser) {
    localStorage.setItem('dreamerp_session_v1', JSON.stringify(user));
    setSessionUser(user);
    setActiveTab(ROLE_CONFIG[user.role].defaultTab);
    if (user.branchId) setActiveBranchId(user.branchId);
    setBanner({ kind: 'ok', text: `Signed in as ${user.fullName} (${ROLE_CONFIG[user.role].label}).` });
  }

  function handleLogout() {
    localStorage.removeItem('dreamerp_session_v1');
    setSessionUser(null);
    setActiveTab('home');
    setBanner(null);
  }

  async function runAction(label: string, fn: () => Promise<void>) {
    try {
      await fn();
      setBanner({ kind: 'ok', text: label });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Operation failed',
      });
    }
  }

  async function handleFlushSync() {
    try {
      const res = await syncEngine.flush();
      if (res.conflicts.length > 0) {
        setSyncState('CONFLICT');
        setBanner({
          kind: 'err',
          text: `Sync conflict: ${res.conflicts.map((c) => c.reason).join('; ')}`,
        });
      } else {
        setSyncState('SYNCED');
        setBanner({
          kind: 'ok',
          text:
            res.acceptedIds.length > 0
              ? `Synced ${res.acceptedIds.length} queued offline transaction(s).`
              : 'Outbox is up to date.',
        });
      }
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Sync failed',
      });
    }
  }

  const commandItems: CommandItem[] = [
    ...allowedTabs.map((tab) => ({
      id: `mod-${tab}`,
      label: TAB_LABELS[tab],
      sub: 'Open screen',
      category: 'Screen',
      onSelect: () => setActiveTab(tab),
    })),
    ...(allowedTabs.includes('sales')
      ? [
          ...salesInvoices.map((inv) => ({
            id: `sinv-${inv.id}`,
            label: `${inv.invoiceNumber} — ${inv.customerName}`,
            sub: `${inv.invoiceDate} · ${inv.paymentStatus}`,
            category: 'Sales Bill',
            onSelect: () => {
              setSalesSubTab('register');
              setFocusInvoiceId(inv.id);
              setActiveTab('sales');
            },
          })),
          ...customers.map((c) => ({
            id: `cust-${c.id}`,
            label: `${c.name} (${c.code})`,
            sub: `${c.city ?? 'India'} · GSTIN ${c.gstin ?? 'Unregistered'}`,
            category: 'Customer',
            onSelect: () => {
              setSalesSubTab('customers');
              setActiveTab('sales');
            },
          })),
        ]
      : []),
    ...(allowedTabs.includes('stock')
      ? items.map((it) => ({
          id: `item-${it.id}`,
          label: `${it.sku} — ${it.name}`,
          sub: `HSN ${it.hsnCode ?? '—'} · GST ${(it.gstRateBps / 100).toFixed(0)}%`,
          category: 'Product',
          onSelect: () => {
            setStockSubTab('products');
            setActiveTab('stock');
          },
        }))
      : []),
    ...(allowedTabs.includes('purchase-orders')
      ? purchaseOrders.map((po) => ({
          id: `po-${po.id}`,
          label: `${po.poNumber} — ${po.supplierName}`,
          sub: `Status: ${po.status}`,
          category: 'PO',
          onSelect: () => setActiveTab('purchase-orders'),
        }))
      : []),
  ];

  const pendingPoCount = purchaseOrders.filter(
    (p) => p.status === 'PENDING_APPROVAL' || p.status === 'DRAFT',
  ).length;
  const unpaidSalesCount = salesInvoices.filter(
    (s) => s.status !== 'CANCELLED' && s.paymentStatus !== 'PAID',
  ).length;
  const lowStockCount = valuation.filter((v) => v.qtyOnHand <= 25).length;

  const navigateTo = (target: string) => {
    const [tab, sub] = target.split(':');
    if (tab === 'sales' && sub) {
      setSalesSubTab(sub as 'new-bill' | 'register' | 'customers' | 'print-layout');
    } else if (tab === 'sales') {
      setSalesSubTab('new-bill');
    }
    if (tab === 'crm' && sub) {
      setCrmSubTab(sub as 'pipeline' | 'orders');
    } else if (tab === 'crm') {
      setCrmSubTab('pipeline');
    }
    if (tab === 'stock' && sub) {
      setStockSubTab(sub as 'overview' | 'products' | 'transfers' | 'ledger');
    } else if (tab === 'stock') {
      setStockSubTab('overview');
    }
    setActiveTab(tab as NavTab);
  };

  if (booting) {
    return (
      <div
        role="status"
        aria-label="Loading DreamERP"
        style={{
          minHeight: '100vh',
          width: '100vw',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f8fafc',
          padding: '2rem',
          gap: '1.1rem',
        }}
      >
        <img
          src="/dreamerp-logo.jpg"
          alt="DreamERP"
          style={{
            width: 84,
            height: 84,
            borderRadius: 16,
            objectFit: 'cover',
            border: '1px solid #e4e4e7',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
          }}
        />
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#18181b', letterSpacing: '-0.02em' }}>
            DreamERP
          </div>
          <div style={{ fontSize: '0.84rem', color: '#52525b', marginTop: 2 }}>
            Apex MedSupply Distributors Pvt Ltd · FY 2026–27
          </div>
        </div>
        <div style={{ width: 220, height: 4, background: '#e4e4e7', borderRadius: 99, overflow: 'hidden' }}>
          <div className="erp-boot-progress" />
        </div>
        <div style={{ fontSize: '0.76rem', color: '#71717a' }}>
          Loading ledger, inventory &amp; billing workspace...
        </div>
      </div>
    );
  }

  if (!sessionUser) {
    return <LoginView users={iamUsers} apiConnected={apiConnected} onLogin={handleLogin} />;
  }

  return (
    <div className="erp-shell">
      <a className="skip-link" href="#main-workspace">
        Skip to main workspace
      </a>

      {/* Left Collapsible Tree Sidebar (Reference Match) */}
      <aside className="erp-tree-sidebar no-print" aria-label="Workspace Navigation">
        <div>
          <button type="button" className="tree-brand" onClick={() => setActiveTab('home')}>
            <img
              src="/dreamerp-logo.jpg"
              alt="DreamERP"
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                objectFit: 'cover',
                border: '1px solid #e4e4e7',
                flexShrink: 0,
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--ink-1)', lineHeight: 1.15 }}>
                DreamERP
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--ink-3)' }}>
                Apex MedSupply
              </div>
            </div>
          </button>

          <nav
            className="tree-nav"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
              const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button.tree-group-btn'));
              const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
              if (idx === -1) return;
              e.preventDefault();
              const next = e.key === 'ArrowDown' ? Math.min(btns.length - 1, idx + 1) : Math.max(0, idx - 1);
              btns[next]?.focus();
            }}
          >
            <button
              type="button"
              className={`tree-group-btn ${activeTab === 'home' ? 'standalone-active' : ''}`}
              onClick={() => setActiveTab('home')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                <span className="cat-icon-pill" style={{ background: '#ccfbf1', color: '#0f766e' }}>
                  <LayoutDashboard size={15} strokeWidth={1.9} />
                </span>
                <span>Dashboard</span>
              </span>
            </button>

            {allowedTabs.includes('cockpit') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'cockpit' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('cockpit')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
                    <ShieldCheck size={15} strokeWidth={1.9} />
                  </span>
                  <span>Owner Cockpit</span>
                </span>
              </button>
            )}

            {allowedTabs.includes('analytics') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'analytics' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('analytics')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#ede9fe', color: '#6d28d9' }}>
                    <Cpu size={15} strokeWidth={1.9} />
                  </span>
                  <span>Analytics & Forecast</span>
                </span>
              </button>
            )}

            {allowedTabs.includes('ops-desk') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'ops-desk' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('ops-desk')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                    <Layers size={15} strokeWidth={1.9} />
                  </span>
                  <span>Operations Desk</span>
                </span>
              </button>
            )}

            {allowedTabs.includes('crm') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'crm' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('crm')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#f3e8ff', color: '#7e22ce' }}>
                    <TrendingUp size={15} strokeWidth={1.9} />
                  </span>
                  <span>CRM & Quotes</span>
                </span>
              </button>
            )}

            {allowedTabs.includes('sales') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'sales' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('sales')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#e0e7ff', color: '#3730a3' }}>
                    <Receipt size={15} strokeWidth={1.9} />
                  </span>
                  <span>Sales & Billing</span>
                </span>
                {unpaidSalesCount > 0 && <span className="tree-badge tree-badge-amber">{unpaidSalesCount}</span>}
              </button>
            )}

            {allowedTabs.includes('stock') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'stock' || activeTab === 'landed-cost' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('stock')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#d1fae5', color: '#047857' }}>
                    <Boxes size={15} strokeWidth={1.9} />
                  </span>
                  <span>Inventory</span>
                </span>
                {lowStockCount > 0 && <span className="tree-badge tree-badge-amber">{lowStockCount}</span>}
              </button>
            )}

            {(allowedTabs.includes('quotes') || allowedTabs.includes('purchase-orders') || allowedTabs.includes('grn')) && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'quotes' || activeTab === 'purchase-orders' || activeTab === 'grn' ? 'standalone-active' : ''}`}
                onClick={() =>
                  setActiveTab(
                    allowedTabs.includes('purchase-orders')
                      ? 'purchase-orders'
                      : allowedTabs.includes('quotes')
                        ? 'quotes'
                        : 'grn',
                  )
                }
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#fef3c7', color: '#b45309' }}>
                    <ClipboardList size={15} strokeWidth={1.9} />
                  </span>
                  <span>Procurement</span>
                </span>
                {pendingPoCount > 0 && <span className="tree-badge tree-badge-mint">{pendingPoCount}</span>}
              </button>
            )}

            {allowedTabs.includes('expenses') && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'expenses' ? 'standalone-active' : ''}`}
                onClick={() => setActiveTab('expenses')}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#fee2e2', color: '#b91c1c' }}>
                    <Wallet size={15} strokeWidth={1.9} />
                  </span>
                  <span>Expenses & Returns</span>
                </span>
              </button>
            )}

            {(allowedTabs.includes('invoices') || allowedTabs.includes('journals') || allowedTabs.includes('tally')) && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'invoices' || activeTab === 'journals' || activeTab === 'tally' ? 'standalone-active' : ''}`}
                onClick={() =>
                  setActiveTab(
                    allowedTabs.includes('invoices')
                      ? 'invoices'
                      : allowedTabs.includes('journals')
                        ? 'journals'
                        : 'tally',
                  )
                }
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#ede9fe', color: '#6d28d9' }}>
                    <BookOpen size={15} strokeWidth={1.9} />
                  </span>
                  <span>Accounting</span>
                </span>
              </button>
            )}

            {(allowedTabs.includes('masters') || allowedTabs.includes('iam') || allowedTabs.includes('audit')) && (
              <button
                type="button"
                className={`tree-group-btn ${activeTab === 'masters' || activeTab === 'iam' || activeTab === 'audit' ? 'standalone-active' : ''}`}
                onClick={() =>
                  setActiveTab(
                    allowedTabs.includes('iam')
                      ? 'iam'
                      : allowedTabs.includes('masters')
                        ? 'masters'
                        : 'audit',
                  )
                }
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span className="cat-icon-pill" style={{ background: '#f1f5f9', color: '#334155' }}>
                    <Settings size={15} strokeWidth={1.9} />
                  </span>
                  <span>Settings & Access</span>
                </span>
              </button>
            )}
          </nav>
        </div>

        <div style={{ padding: '0.5rem 0.5rem 0', borderTop: '1px solid #e4e4e7', fontSize: '0.72rem', color: 'var(--ink-3)' }}>
          <div style={{ fontWeight: 600, color: 'var(--ink-2)' }}>FY 2026–27</div>
          <div>GSTIN 27AABCA1234F1Z5</div>
        </div>
      </aside>

      <div className="erp-content-col">
        {/* Minimal Utility Topbar */}
        <header className="erp-taskbar" role="banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
            <div className="taskbar-search">
              <Search size={14} className="taskbar-search-icon" />
              <input
                type="text"
                readOnly
                aria-label="Open Command Palette"
                className="taskbar-search-input"
                placeholder={`Search in ${TAB_LABELS[activeTab]} or jump anywhere (/)`}
                onClick={() => setPaletteOpen(true)}
                onFocus={() => setPaletteOpen(true)}
              />
              <span className="taskbar-kbd">Ctrl+K</span>
            </div>

            <button
              type="button"
              className="erp-btn erp-btn-primary erp-btn-sm"
              title="Quick Create (+)"
              aria-label="Quick Create"
              aria-expanded={quickCreateOpen}
              onClick={() => setQuickCreateOpen((v) => !v)}
              style={{ borderRadius: '8px', padding: '0.36rem 0.65rem' }}
            >
              <Plus size={14} />
              <span>Quick Create</span>
            </button>

            {quickCreateOpen && (
              <div
                className="erp-panel"
                role="menu"
                aria-label="Quick Create Menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  width: '540px',
                  maxWidth: '92vw',
                  zIndex: 80,
                  boxShadow: 'var(--shadow-lg)',
                  padding: '1rem',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: '0.85rem',
                }}
              >
                {allowedTabs.includes('sales') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-3)', textTransform: 'uppercase' }}>Sales & CRM</div>
                    {allowedTabs.includes('crm') && (
                      <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('crm:pipeline'); }}>
                        + Lead / Deal
                      </button>
                    )}
                    {allowedTabs.includes('crm') && (
                      <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('crm:orders'); }}>
                        + Sales Quote / Order
                      </button>
                    )}
                    <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('sales:new-bill'); }}>
                      + New GST Bill
                    </button>
                    <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('sales:customers'); }}>
                      + Customer
                    </button>
                  </div>
                )}
                {(allowedTabs.includes('quotes') || allowedTabs.includes('invoices')) && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-3)', textTransform: 'uppercase' }}>Purchases</div>
                    {allowedTabs.includes('quotes') && (
                      <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); setActiveTab('quotes'); }}>
                        + Supplier Quote
                      </button>
                    )}
                    {allowedTabs.includes('invoices') && (
                      <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); setActiveTab('invoices'); }}>
                        + Purchase Bill
                      </button>
                    )}
                  </div>
                )}
                {allowedTabs.includes('stock') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-3)', textTransform: 'uppercase' }}>Inventory</div>
                    <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('stock:products'); }}>
                      + Product / SKU
                    </button>
                    <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); navigateTo('stock:overview'); }}>
                      + Stock In / Out
                    </button>
                  </div>
                )}
                {allowedTabs.includes('journals') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-3)', textTransform: 'uppercase' }}>Accountant</div>
                    {allowedTabs.includes('expenses') && (
                      <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); setActiveTab('expenses'); }}>
                        + Expense / Debit Note
                      </button>
                    )}
                    <button type="button" className="erp-btn erp-btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => { setQuickCreateOpen(false); setActiveTab('journals'); }}>
                      + Manual Journal
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="taskbar-right">
            {branches.length > 0 && (
              <select
                aria-label="Active Branch"
                className="erp-select"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code}
                  </option>
                ))}
              </select>
            )}

            <div className="font-scale-group" role="group" aria-label="Font size accessibility control">
              {FONT_SCALES.map((fs) => (
                <button
                  key={fs.size}
                  type="button"
                  className="font-scale-btn"
                  title={fs.title}
                  aria-label={fs.title}
                  aria-pressed={fontSize === fs.size}
                  onClick={() => setFontSize(fs.size)}
                >
                  {fs.label}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="erp-btn erp-btn-sm"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((v) => !v)}
                title="Smart Business Notifications"
                style={{ position: 'relative' }}
              >
                <Bell size={14} />
                {notifications.filter((n) => !dismissedNotifs.includes(n.id)).length > 0 && (
                  <span
                    style={{
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      borderRadius: '99px',
                      padding: '0 5px',
                      lineHeight: '16px',
                    }}
                  >
                    {notifications.filter((n) => !dismissedNotifs.includes(n.id)).length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className="erp-panel"
                  role="dialog"
                  aria-label="Smart Notifications"
                  style={{
                    position: 'fixed',
                    top: '64px',
                    right: '20px',
                    width: '360px',
                    maxWidth: '92vw',
                    maxHeight: '420px',
                    overflowY: 'auto',
                    zIndex: 95,
                    boxShadow: 'var(--shadow-lg)',
                    padding: '0.85rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.6rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.86rem' }}>Smart Notifications</strong>
                    <button
                      type="button"
                      className="erp-btn erp-btn-sm"
                      style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                      onClick={() => setDismissedNotifs(notifications.map((n) => n.id))}
                    >
                      Clear All
                    </button>
                  </div>
                  {notifications
                    .filter((n) => !dismissedNotifs.includes(n.id))
                    .map((n) => (
                      <div
                        key={n.id}
                        style={{
                          border: '1px solid var(--border-silver)',
                          borderRadius: 10,
                          padding: '0.6rem 0.75rem',
                          background: n.severity === 'URGENT' ? '#fef2f2' : '#fafafa',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#18181b' }}>{n.title}</span>
                          <span className="badge">{n.category}</span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#52525b' }}>{n.detail}</div>
                        <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                            onClick={() => {
                              setNotifOpen(false);
                              navigateTo(n.targetTab);
                            }}
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                            onClick={() => setDismissedNotifs((prev) => [...prev, n.id])}
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                  {notifications.filter((n) => !dismissedNotifs.includes(n.id)).length === 0 && (
                    <div className="muted" style={{ fontSize: '0.8rem', textAlign: 'center', padding: '1rem 0' }}>
                      All caught up! No pending alerts.
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="erp-btn erp-btn-sm"
              onClick={() => setAiDrawerOpen(true)}
              title="Open DreamAI Business Assistant (Alt+A)"
              style={{ borderColor: '#d8b4fe', background: '#faf5ff', color: '#6b21a8', fontWeight: 600 }}
            >
              <Sparkles size={13} />
              <span>DreamAI</span>
            </button>

            <button
              type="button"
              className="erp-btn erp-btn-sm"
              onClick={() => void handleFlushSync()}
              title={pendingOutboxCount > 0 ? 'Save pending offline entries now' : 'All business records are saved'}
            >
              <RefreshCw size={13} />
              <span>{pendingOutboxCount > 0 ? `Save Pending (${pendingOutboxCount})` : syncState === 'CONFLICT' ? 'Needs Review' : 'All Saved'}</span>
            </button>

            <button
              type="button"
              className="erp-btn erp-btn-sm"
              title="Keyboard Shortcuts (?)"
              aria-label="Keyboard Shortcuts"
              onClick={() => setShortcutsOpen(true)}
            >
              <span className="mono">?</span>
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.24rem 0.55rem', border: '1px solid var(--border-silver)', borderRadius: '6px', background: 'var(--bg-app)' }}>
              <ShieldCheck size={14} color="var(--ink-2)" />
              <span style={{ fontSize: '0.77rem', fontWeight: 600, color: 'var(--ink-1)' }}>
                {sessionUser.fullName}
              </span>
              <span className="stamp">{ROLE_CONFIG[role].label}</span>
              <button
                type="button"
                className="erp-btn erp-btn-sm erp-btn-icon"
                title="Sign Out"
                aria-label="Sign Out"
                onClick={handleLogout}
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>
        </header>

        <main id="main-workspace" className="erp-main" tabIndex={-1}>
          <div className="workspace-header">
            <div>
              {activeTab !== 'home' && (
                <div className="breadcrumb">
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--ink-3)', cursor: 'pointer', fontSize: 'inherit' }}
                  >
                    Quick Services
                  </button>
                  <ChevronRight size={12} />
                  <span>{TAB_LABELS[activeTab]}</span>
                </div>
              )}
              <h1 className="workspace-title">{TAB_LABELS[activeTab]}</h1>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              {allowedTabs.includes('sales') && activeTab !== 'sales' && (
                <button
                  type="button"
                  className="erp-btn erp-btn-primary erp-btn-sm"
                  onClick={() => setActiveTab('sales')}
                >
                  <Plus size={14} />
                  New GST Bill (Alt+N)
                </button>
              )}
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => void loadAll()}>
                <RefreshCw size={13} />
                Refresh
              </button>
            </div>
          </div>

          <div className="workspace-content">
            {!apiConnected && (
              <div className="erp-banner erp-banner-err" role="alert">
                <span>
                  Cannot reach the business server right now. Please check that the server is running and click Refresh.
                </span>
              </div>
            )}

            {banner && (
              <div
                className={`erp-banner ${banner.kind === 'err' ? 'erp-banner-err' : 'erp-banner-ok'}`}
                role="status"
                aria-live="polite"
              >
                <span>{banner.text}</span>
                <button
                  type="button"
                  className="erp-btn erp-btn-sm erp-btn-icon"
                  aria-label="Dismiss notification"
                  onClick={() => setBanner(null)}
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {(activeTab === 'quotes' || activeTab === 'purchase-orders' || activeTab === 'grn') && (
              <div className="subcat-grid no-print" role="navigation" aria-label="Procurement Sub-Categories">
                {allowedTabs.includes('quotes') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'quotes' ? 'page' : undefined} onClick={() => setActiveTab('quotes')}>
                    Supplier Quotes
                  </button>
                )}
                {allowedTabs.includes('purchase-orders') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'purchase-orders' ? 'page' : undefined} onClick={() => setActiveTab('purchase-orders')}>
                    Purchase Orders {pendingPoCount > 0 ? `(${pendingPoCount})` : ''}
                  </button>
                )}
                {allowedTabs.includes('grn') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'grn' ? 'page' : undefined} onClick={() => setActiveTab('grn')}>
                    Receive Goods (GRN)
                  </button>
                )}
              </div>
            )}

            {(activeTab === 'invoices' || activeTab === 'journals' || activeTab === 'tally') && (
              <div className="subcat-grid no-print" role="navigation" aria-label="Accounting Sub-Categories">
                {allowedTabs.includes('invoices') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'invoices' ? 'page' : undefined} onClick={() => setActiveTab('invoices')}>
                    Purchase Bills &amp; GST
                  </button>
                )}
                {allowedTabs.includes('journals') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'journals' ? 'page' : undefined} onClick={() => setActiveTab('journals')}>
                    Daybook, P&amp;L &amp; Trial Balance
                  </button>
                )}
                {allowedTabs.includes('tally') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'tally' ? 'page' : undefined} onClick={() => setActiveTab('tally')}>
                    Tally Export (JSON / XML)
                  </button>
                )}
              </div>
            )}

            {(activeTab === 'masters' || activeTab === 'iam' || activeTab === 'audit') && (
              <div className="subcat-grid no-print" role="navigation" aria-label="Settings Sub-Categories">
                {allowedTabs.includes('masters') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'masters' ? 'page' : undefined} onClick={() => setActiveTab('masters')}>
                    Suppliers &amp; Catalogue
                  </button>
                )}
                {allowedTabs.includes('iam') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'iam' ? 'page' : undefined} onClick={() => setActiveTab('iam')}>
                    Staff &amp; Access
                  </button>
                )}
                {allowedTabs.includes('audit') && (
                  <button type="button" className="subcat-card" aria-current={activeTab === 'audit' ? 'page' : undefined} onClick={() => setActiveTab('audit')}>
                    Activity Log
                  </button>
                )}
              </div>
            )}

            {(activeTab === 'stock' || activeTab === 'landed-cost') && allowedTabs.includes('landed-cost') && (
              <div className="subcat-grid no-print" role="navigation" aria-label="Inventory & Costing Sub-Categories">
                <button type="button" className="subcat-card" aria-current={activeTab === 'stock' ? 'page' : undefined} onClick={() => setActiveTab('stock')}>
                  Stock, Products &amp; FEFO Batches
                </button>
                <button type="button" className="subcat-card" aria-current={activeTab === 'landed-cost' ? 'page' : undefined} onClick={() => setActiveTab('landed-cost')}>
                  Landed Cost Engine
                </button>
              </div>
            )}

            {activeTab === 'home' && (
              <HomeServicesView
                allowedTabs={allowedTabs}
                dashboard={dashboard}
                pendingPoCount={pendingPoCount}
                purchaseOrders={purchaseOrders}
                salesInvoices={salesInvoices}
                batches={batches}
                onApprovePo={(id) =>
                  runAction('Purchase Order approved.', async () => {
                    await api.approvePo(id);
                  })
                }
                onCollectPayment={(invoiceId, amountPaise, reference) =>
                  runAction(`Customer payment ${reference} recorded.`, async () => {
                    await api.recordSalesPayment(invoiceId, { amountPaise, reference });
                  })
                }
                onNavigate={navigateTo}
              />
            )}

            {activeTab === 'cockpit' && (
              <OwnerCockpitView
                dashboard={dashboard}
                profitability={profitability}
                purchaseOrders={purchaseOrders}
                valuation={valuation}
                invoices={invoices}
                onApprovePo={(id) =>
                  runAction('Purchase Order approved.', async () => {
                    await api.approvePo(id);
                  })
                }
                onNavigate={(tab) => navigateTo(tab)}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsForecastView
                api={api}
                isReadOnly={role === 'external_ca'}
                onSendToAi={(cmd) => {
                  setAiInitialCommand(cmd);
                  setAiDrawerOpen(true);
                }}
              />
            )}

            {activeTab === 'ops-desk' && (
              <UnifiedOpsView
                api={api}
                salesInvoices={salesInvoices}
                isReadOnly={role === 'external_ca'}
                onNavigate={(tab) => navigateTo(tab)}
              />
            )}

            {activeTab === 'expenses' && (
              <ExpensesView
                api={api}
                activeBranchId={activeBranchId}
                branches={branches}
                suppliers={suppliers}
                items={items}
                isReadOnly={role === 'external_ca'}
                onRefreshAll={() => void loadAll()}
              />
            )}

            {activeTab === 'crm' && (
              <CrmPipelineView
                api={api}
                activeBranchId={activeBranchId}
                branches={branches}
                customers={customers}
                items={items}
                isReadOnly={role === 'external_ca'}
                initialSubTab={crmSubTab}
                onRefreshAll={() => void loadAll()}
                onConvertedToInvoice={(invoiceNumber) => {
                  setBanner({ kind: 'ok', text: `Converted to GST Invoice ${invoiceNumber}.` });
                  setSalesSubTab('register');
                  setActiveTab('sales');
                }}
              />
            )}

            {activeTab === 'sales' && (
              <SalesBillingView
                api={api}
                initialSubTab={salesSubTab}
                focusInvoiceId={focusInvoiceId}
                onClearFocusInvoice={() => setFocusInvoiceId(null)}
                branches={branches}
                activeBranchId={activeBranchId}
                customers={customers}
                items={items}
                valuation={valuation}
                salesInvoices={salesInvoices}
                onCreateSalesInvoice={(req: CreateSalesInvoiceRequest) =>
                  runAction('GST Tax Invoice posted & stock updated.', async () => {
                    await api.createSalesInvoice(req);
                  })
                }
                onUpdateSalesInvoice={(invoiceId, req: UpdateSalesInvoiceRequest) =>
                  runAction('Sales invoice updated & stock/ledger adjusted.', async () => {
                    await api.updateSalesInvoice(invoiceId, req);
                  })
                }
                onRecordSalesPayment={(invoiceId, amountPaise, reference) =>
                  runAction(`Customer payment ${reference} recorded.`, async () => {
                    await api.recordSalesPayment(invoiceId, { amountPaise, reference });
                  })
                }
                onCancelSalesInvoice={(invoiceId) =>
                  runAction('Invoice cancelled, stock restored, and reversal journal posted.', async () => {
                    await api.cancelSalesInvoice(invoiceId);
                  })
                }
                creditNotes={creditNotes}
                onCreateCreditNote={(invoiceId, req: CreditNoteRequest) =>
                  runAction('Credit note issued, stock returned, and ledger adjusted.', async () => {
                    await api.createCreditNote(invoiceId, req);
                  })
                }
                onCreateCustomer={(data) =>
                  runAction(`Customer ${data.name} added.`, async () => {
                    await api.createCustomer(data);
                  })
                }
                onUpdateCustomer={(customerId, data: UpdateCustomerRequest) =>
                  runAction('Customer details updated.', async () => {
                    await api.updateCustomer(customerId, data);
                  })
                }
              />
            )}

            {(activeTab === 'quotes' || activeTab === 'purchase-orders') && (
              <ProcurementView
                mode={activeTab}
                quotes={quotes}
                purchaseOrders={purchaseOrders}
                suppliers={suppliers}
                items={items}
                branches={branches}
                activeBranchId={activeBranchId}
                onCreateQuote={(req: CreateQuoteRequest) =>
                  runAction(`Captured quotation ${req.quoteNumber}.`, async () => {
                    await api.createQuote(req);
                  })
                }
                onApproveQuote={(id) =>
                  runAction('Supplier quotation approved.', async () => {
                    await api.approveQuote(id);
                  })
                }
                onCreatePoFromQuote={(quoteId, branchId) =>
                  runAction('Purchase Order raised from approved quote.', async () => {
                    await api.createPoFromQuote({
                      quoteId,
                      branchId,
                      idempotencyKey: `po-${quoteId}-${Date.now()}`,
                    });
                    setActiveTab('purchase-orders');
                  })
                }
                onApprovePo={(id) =>
                  runAction('Purchase Order approved.', async () => {
                    await api.approvePo(id);
                  })
                }
                onQuickReceivePo={(req: CreateGrnRequest) =>
                  runAction('Goods received directly into branch stock.', async () => {
                    await api.createGrn(req);
                  })
                }
                onExtractDocument={(req: DocumentExtractionRequest) => api.extractDocument(req)}
                onGoToGrn={() => setActiveTab('grn')}
              />
            )}

            {(activeTab === 'grn' || activeTab === 'stock') && (
              <WarehouseView
                mode={activeTab}
                initialInvTab={stockSubTab}
                branches={branches}
                items={items}
                purchaseOrders={purchaseOrders}
                grns={grns}
                movements={movements}
                valuation={valuation}
                batches={batches}
                onGoToQuotes={() => setActiveTab('quotes')}
                onTransferStock={(req: TransferStockRequest) =>
                  runAction('Stock transferred between godowns.', async () => {
                    await api.transferStock(req);
                  })
                }
                onQuickStock={(req: QuickStockMovementRequest) =>
                  runAction(
                    `${req.direction === 'INCOMING' ? 'Incoming' : 'Outgoing'} stock movement posted.`,
                    async () => {
                      await api.quickStockMovement(req);
                    },
                  )
                }
                onCreateItem={(data) =>
                  runAction(`Product ${data.sku} added.`, async () => {
                    await api.createItem(data);
                  })
                }
                onUpdateItem={(itemId, data: UpdateItemRequest) =>
                  runAction('Product updated.', async () => {
                    await api.updateItem(itemId, data);
                  })
                }
                onDeleteItem={(itemId) =>
                  runAction('Product deleted.', async () => {
                    await api.deleteItem(itemId);
                  })
                }
                onCreateGrn={async (req: CreateGrnRequest, offlineQueue: boolean) => {
                  if (offlineQueue) {
                    await syncEngine.queueMutation({
                      id: crypto.randomUUID(),
                      entityType: 'GOODS_RECEIPT',
                      payload: req,
                      baseVersion: 1,
                      idempotencyKey: req.idempotencyKey ?? crypto.randomUUID(),
                      createdAt: new Date().toISOString(),
                    });
                    await refreshOutboxCount();
                    setBanner({
                      kind: 'ok',
                      text: 'Provisional GRN queued in local offline outbox. Click Sync in taskbar to reconcile.',
                    });
                  } else {
                    await runAction('Goods Receipt posted to Stock Ledger.', async () => {
                      await api.createGrn(req);
                    });
                  }
                }}
                onGoToLandedCost={() => setActiveTab('landed-cost')}
              />
            )}

            {activeTab === 'landed-cost' && (
              <LandedCostView
                grns={grns}
                allocations={landedCosts}
                onAllocate={(req: AllocateLandedCostRequest) =>
                  runAction(
                    `Landed cost allocated (${req.allocationMethod}) and stock valuation updated.`,
                    async () => {
                      await api.allocateLandedCost(req);
                    },
                  )
                }
              />
            )}

            {(activeTab === 'invoices' || activeTab === 'journals' || activeTab === 'tally') && (
              <AccountingView
                mode={activeTab}
                invoices={invoices}
                journals={journals}
                suppliers={suppliers}
                purchaseOrders={purchaseOrders}
                gstSummary={gstSummary}
                accountingReports={accountingReports}
                tallyExportData={tallyExport}
                onCreateInvoice={(req: CreateInvoiceRequest) =>
                  runAction(`Supplier invoice ${req.invoiceNumber} posted & 3-way matched.`, async () => {
                    await api.createInvoice(req);
                  })
                }
                onCreateManualJournal={(req: CreateManualJournalRequest) =>
                  runAction('Manual journal voucher posted to ledger.', async () => {
                    await api.createManualJournal(req);
                  })
                }
                onRecordPayment={(invoiceId, req: RecordPaymentRequest) =>
                  runAction(`Payment ${req.reference} recorded.`, async () => {
                    await api.recordPayment(invoiceId, req);
                  })
                }
                onLoadTallyExport={async () => {
                  const data = await api.exportTallyJson();
                  setTallyExport(data);
                }}
                onDownloadTallyXml={async () => {
                  const { xml } = await api.exportTallyXml();
                  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `dreamerp-tallyprime-${new Date().toISOString().slice(0, 10)}.xml`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              />
            )}

            {activeTab === 'iam' && (
              <IamView
                api={api}
                currentRole={role}
                users={iamUsers}
                branches={branches}
                onCreateUser={(req: CreateIamUserRequest) =>
                  runAction(`Operator ${req.fullName} added.`, async () => {
                    await api.createIamUser(req);
                  })
                }
                onUpdateUser={(userId, req: UpdateIamUserRequest) =>
                  runAction('Staff permissions updated.', async () => {
                    await api.updateIamUser(userId, req);
                  })
                }
              />
            )}

            {(activeTab === 'masters' || activeTab === 'audit') && (
              <MastersAuditView
                mode={activeTab}
                items={items}
                suppliers={suppliers}
                auditLogs={auditLogs}
                onCreateItem={(data) =>
                  runAction(`Item ${data.sku} created.`, async () => {
                    await api.createItem(data);
                  })
                }
                onUpdateItem={(itemId, data: UpdateItemRequest) =>
                  runAction('Item updated.', async () => {
                    await api.updateItem(itemId, data);
                  })
                }
                onCreateSupplier={(data) =>
                  runAction(`Supplier ${data.code} created.`, async () => {
                    await api.createSupplier(data);
                  })
                }
                onUpdateSupplier={(supplierId, data: UpdateSupplierRequest) =>
                  runAction('Supplier updated.', async () => {
                    await api.updateSupplier(supplierId, data);
                  })
                }
              />
            )}
          </div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        items={commandItems}
        onClose={() => setPaletteOpen(false)}
      />

      <DreamAiDrawer
        open={aiDrawerOpen}
        api={api}
        initialCommand={aiInitialCommand}
        onClearInitialCommand={() => setAiInitialCommand(null)}
        onRefreshAll={() => void loadAll()}
        onClose={() => setAiDrawerOpen(false)}
        onNavigate={(tab) => navigateTo(tab)}
      />

      <BusinessPinboardModal
        open={pinboardOpen}
        api={api}
        onClose={() => setPinboardOpen(false)}
        onSendToAi={(cmd) => {
          setAiInitialCommand(cmd);
          setAiDrawerOpen(true);
        }}
      />

      <button
        type="button"
        className="erp-btn erp-btn-primary no-print"
        aria-label="Open Business Pinboard"
        title="Business Pinboard & Idea Canvas"
        onClick={() => setPinboardOpen(true)}
        style={{
          position: 'fixed',
          bottom: '20px',
          right: '20px',
          zIndex: 60,
          borderRadius: '99px',
          padding: '0.62rem 1.05rem',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <StickyNote size={15} />
        <span>Pinboard</span>
      </button>

      {shortcutsOpen && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts" onClick={() => setShortcutsOpen(false)}>
          <div className="erp-modal" style={{ maxWidth: '560px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Keyboard Shortcuts (Minimal-Mouse Mode)</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShortcutsOpen(false)}>Esc</button>
            </div>
            <div className="erp-modal-body">
              <table className="erp-table">
                <tbody>
                  {[
                    ['Ctrl+K / Alt+G / /', 'Universal Search — jump to any bill, party, product, or screen'],
                    ['Alt+N', 'Open Create GST Bill directly'],
                    ['Alt+A', 'Open DreamAI Business Assistant (alerts, Q&A & WhatsApp drafts)'],
                    ['Alt+H', 'Return to Dashboard'],
                    ['Alt+C (in Billing)', 'Quick-Create Customer without leaving the bill'],
                    ['Enter (in Billing)', 'Advance Item -> Qty -> Rate -> Disc -> Add Line -> back to Item'],
                    ['Ctrl+S / Alt+P', 'Save GST Bill / Save & Print immediately'],
                    ['Arrow Keys + Enter', 'Navigate Sidebar, Quick Services, Sub-Categories & Sales Register'],
                    ['?', 'Open or close this Shortcuts Guide'],
                    ['Esc', 'Close any open dialog or search palette'],
                  ].map(([k, desc]) => (
                    <tr key={k}>
                      <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{k}</td>
                      <td>{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
