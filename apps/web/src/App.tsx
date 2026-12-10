import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  ChevronRight,
  Home,
  LayoutDashboard,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AllocateLandedCostRequest,
  AuditLogDto,
  BranchDto,
  CreateGrnRequest,
  CreateIamUserRequest,
  CreateInvoiceRequest,
  CreateQuoteRequest,
  CreateSalesInvoiceRequest,
  CustomerDto,
  GoodsReceiptDto,
  IamUserDto,
  ItemDto,
  JournalEntryDto,
  LandedCostAllocationDto,
  OwnerDashboardDto,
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
  UpdateIamUserRequest,
  UserRole,
} from '@dream-erp/api-contracts';
import { createSyncEngine, ErpApiClient } from './api/erpClient';
import { AccountingView } from './components/AccountingView';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { HomeServicesView } from './components/HomeServicesView';
import { IamView } from './components/IamView';
import { LandedCostView } from './components/LandedCostView';
import { MastersAuditView } from './components/MastersAuditView';
import { OwnerCockpitView } from './components/OwnerCockpitView';
import { ProcurementView } from './components/ProcurementView';
import { SalesBillingView } from './components/SalesBillingView';
import { StatusStamp } from './components/StatusStamp';
import { WarehouseView } from './components/WarehouseView';

type NavTab =
  | 'home'
  | 'cockpit'
  | 'sales'
  | 'quotes'
  | 'purchase-orders'
  | 'grn'
  | 'stock'
  | 'landed-cost'
  | 'invoices'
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
      'sales',
      'quotes',
      'purchase-orders',
      'grn',
      'stock',
      'landed-cost',
      'invoices',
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
    allowedTabs: ['home', 'quotes', 'purchase-orders', 'stock', 'landed-cost', 'masters', 'iam'],
  },
  warehouse_manager: {
    label: 'Warehouse / Storekeeper',
    defaultTab: 'home',
    allowedTabs: ['home', 'grn', 'stock', 'purchase-orders'],
  },
  accounts_manager: {
    label: 'Accounts / Biller',
    defaultTab: 'home',
    allowedTabs: ['home', 'sales', 'invoices', 'landed-cost', 'journals', 'tally', 'audit'],
  },
  salesperson: {
    label: 'Salesperson / Biller',
    defaultTab: 'home',
    allowedTabs: ['home', 'sales', 'stock', 'masters'],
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
  sales: 'GST Billing & Layout',
  quotes: 'Supplier Quotes',
  'purchase-orders': 'Purchase Orders',
  grn: 'Goods Receipts (GRN)',
  stock: 'Inventory & Products',
  'landed-cost': 'Landed Cost Engine',
  invoices: '3-Way Bill Match',
  journals: 'General Ledger',
  tally: 'TallyPrime Bridge',
  masters: 'Suppliers & Catalogue',
  iam: 'IAM & Operator Powers',
  audit: 'Audit Trail',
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
  const [role, setRole] = useState<UserRole>('owner');
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [salesSubTab, setSalesSubTab] = useState<'new-bill' | 'register' | 'customers' | 'print-layout'>('new-bill');
  const [stockSubTab, setStockSubTab] = useState<'overview' | 'products' | 'transfers' | 'ledger'>('overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fontSize, setFontSize] = useState<string>(
    () => localStorage.getItem('dreamerp_font_size') ?? '14px',
  );

  const [apiConnected, setApiConnected] = useState<boolean>(true);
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
  const [journals, setJournals] = useState<JournalEntryDto[]>([]);
  const [dashboard, setDashboard] = useState<OwnerDashboardDto | null>(null);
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        if (allowedTabs.includes('sales')) {
          e.preventDefault();
          setActiveTab('sales');
        }
      } else if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setActiveTab('home');
      } else if (e.altKey && e.key >= '1' && e.key <= '8') {
        const target = SHORTCUT_TABS[Number(e.key) - 1];
        if (target && allowedTabs.includes(target)) {
          e.preventDefault();
          setActiveTab(target);
        }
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
        jv,
        dash,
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
        api.listJournals(),
        api.getOwnerDashboard(),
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
      setJournals(jv);
      setDashboard(dash);
      setAuditLogs(aud);
      setApiConnected(true);
    } catch {
      setApiConnected(false);
    }
    await refreshOutboxCount();
  }, [api, activeBranchId, refreshOutboxCount]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function handleRoleChange(newRole: UserRole) {
    setRole(newRole);
    const cfg = ROLE_CONFIG[newRole];
    if (!cfg.allowedTabs.includes(activeTab)) {
      setActiveTab(cfg.defaultTab);
    }
    setBanner({ kind: 'ok', text: `Switched active operator role to ${cfg.label}` });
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

  const commandItems: CommandItem[] = allowedTabs.map((tab) => ({
    id: tab,
    label: TAB_LABELS[tab],
    category: 'Module',
    onSelect: () => setActiveTab(tab),
  }));

  const pendingPoCount = purchaseOrders.filter(
    (p) => p.status === 'PENDING_APPROVAL' || p.status === 'DRAFT',
  ).length;

  const navigateTo = (target: string) => {
    const [tab, sub] = target.split(':');
    if (tab === 'sales' && sub) {
      setSalesSubTab(sub as 'new-bill' | 'register' | 'customers' | 'print-layout');
    } else if (tab === 'sales') {
      setSalesSubTab('new-bill');
    }
    if (tab === 'stock' && sub) {
      setStockSubTab(sub as 'overview' | 'products' | 'transfers' | 'ledger');
    } else if (tab === 'stock') {
      setStockSubTab('overview');
    }
    setActiveTab(tab as NavTab);
  };

  return (
    <div className="erp-shell">
      <a className="skip-link" href="#main-workspace">
        Skip to main workspace
      </a>

      <div className="erp-content-col">
        {/* Top Navigation Bar (Image 4: Top nav + content) */}
        <header className="erp-taskbar" role="banner">
          <div className="taskbar-left">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer' }}
            >
              <div className="erp-logo">
                <span className="erp-logo-badge" aria-hidden="true">D</span>
                <span>DreamERP</span>
              </div>
            </button>
            <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>
              Apex MedSupply Pvt Ltd
            </span>
          </div>

          <div className="taskbar-search">
            <Search size={14} className="taskbar-search-icon" />
            <input
              type="text"
              readOnly
              aria-label="Open Command Palette"
              className="taskbar-search-input"
              placeholder="Jump to any service or shortcut..."
              onClick={() => setPaletteOpen(true)}
              onFocus={() => setPaletteOpen(true)}
            />
            <span className="taskbar-kbd">Ctrl+K</span>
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

            <button
              type="button"
              className="erp-btn erp-btn-sm"
              onClick={() => void handleFlushSync()}
              title="Flush offline outbox queue"
            >
              <RefreshCw size={13} />
              <span>{pendingOutboxCount > 0 ? `Sync (${pendingOutboxCount})` : syncState}</span>
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <ShieldCheck size={15} color="var(--ink-2)" />
              <select
                aria-label="Active Role Workspace"
                className="erp-select"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              >
                {Object.entries(ROLE_CONFIG).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main id="main-workspace" className="erp-main" tabIndex={-1}>
          <div className="workspace-header">
            <div>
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
              <h1 className="workspace-title">{TAB_LABELS[activeTab]}</h1>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <StatusStamp status={apiConnected ? 'API LIVE' : 'API OFFLINE'} />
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
                  Backend API at <code>http://localhost:3001</code> is not reachable. Start{' '}
                  <code>pnpm --filter @dream-erp/api dev</code> to connect live endpoints.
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

            {activeTab === 'home' && (
              <HomeServicesView
                allowedTabs={allowedTabs}
                dashboard={dashboard}
                pendingPoCount={pendingPoCount}
                onNavigate={navigateTo}
              />
            )}

            {activeTab === 'cockpit' && (
              <OwnerCockpitView
                dashboard={dashboard}
                purchaseOrders={purchaseOrders}
                valuation={valuation}
                invoices={invoices}
                onApprovePo={(id) =>
                  runAction('Purchase Order approved.', async () => {
                    await api.approvePo(id);
                  })
                }
                onNavigate={(tab) => setActiveTab(tab as NavTab)}
              />
            )}

            {activeTab === 'sales' && (
              <SalesBillingView
                initialSubTab={salesSubTab}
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
                onCreateCustomer={(data) =>
                  runAction(`Customer ${data.name} added.`, async () => {
                    await api.createCustomer(data);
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
                tallyExportData={tallyExport}
                onCreateInvoice={(req: CreateInvoiceRequest) =>
                  runAction(`Supplier invoice ${req.invoiceNumber} posted & 3-way matched.`, async () => {
                    await api.createInvoice(req);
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
              />
            )}

            {activeTab === 'iam' && (
              <IamView
                currentRole={role}
                users={iamUsers}
                branches={branches}
                onCreateUser={(req: CreateIamUserRequest) =>
                  runAction(`Operator ${req.fullName} added.`, async () => {
                    await api.createIamUser(req);
                  })
                }
                onUpdateUser={(userId, req: UpdateIamUserRequest) =>
                  runAction('Operator permissions updated.', async () => {
                    await api.updateIamUser(userId, req);
                  })
                }
                onSwitchRole={handleRoleChange}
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
                onCreateSupplier={(data) =>
                  runAction(`Supplier ${data.code} created.`, async () => {
                    await api.createSupplier(data);
                  })
                }
              />
            )}
          </div>
        </main>
      </div>

      {/* Bottom Quick Dock (Image 3) */}
      <nav className="erp-bottom-dock" aria-label="Quick Dock Navigation">
        <button
          type="button"
          className="dock-item"
          aria-current={activeTab === 'home' ? 'page' : undefined}
          onClick={() => setActiveTab('home')}
        >
          <Home size={16} />
          <span>Services</span>
        </button>
        {allowedTabs.includes('sales') && (
          <button
            type="button"
            className="dock-item"
            aria-current={activeTab === 'sales' ? 'page' : undefined}
            onClick={() => setActiveTab('sales')}
          >
            <Receipt size={16} />
            <span>Billing</span>
          </button>
        )}
        {allowedTabs.includes('stock') && (
          <button
            type="button"
            className="dock-item"
            aria-current={activeTab === 'stock' ? 'page' : undefined}
            onClick={() => setActiveTab('stock')}
          >
            <Boxes size={16} />
            <span>Inventory</span>
          </button>
        )}
        {allowedTabs.includes('cockpit') && (
          <button
            type="button"
            className="dock-item"
            aria-current={activeTab === 'cockpit' ? 'page' : undefined}
            onClick={() => setActiveTab('cockpit')}
          >
            <LayoutDashboard size={16} />
            <span>Cockpit</span>
          </button>
        )}
        {allowedTabs.includes('iam') && (
          <button
            type="button"
            className="dock-item"
            aria-current={activeTab === 'iam' ? 'page' : undefined}
            onClick={() => setActiveTab('iam')}
          >
            <Lock size={16} />
            <span>IAM</span>
          </button>
        )}
      </nav>

      <CommandPalette
        open={paletteOpen}
        items={commandItems}
        onClose={() => setPaletteOpen(false)}
      />
    </div>
  );
}
