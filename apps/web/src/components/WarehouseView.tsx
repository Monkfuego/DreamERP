import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Boxes,
  Edit2,
  PackageCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  BatchLotDto,
  BranchDto,
  CreateGrnRequest,
  GoodsReceiptDto,
  ItemDto,
  PurchaseOrderDto,
  QuickStockMovementRequest,
  StockMovementDto,
  StockValuationRowDto,
  TransferStockRequest,
  UpdateItemRequest,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface WarehouseViewProps {
  mode: 'grn' | 'stock';
  initialInvTab?: 'overview' | 'products' | 'transfers' | 'ledger';
  branches: BranchDto[];
  items: ItemDto[];
  purchaseOrders: PurchaseOrderDto[];
  grns: GoodsReceiptDto[];
  movements: StockMovementDto[];
  valuation: StockValuationRowDto[];
  batches: BatchLotDto[];
  onCreateGrn: (req: CreateGrnRequest, offlineQueue: boolean) => Promise<void>;
  onTransferStock: (req: TransferStockRequest) => Promise<void>;
  onQuickStock: (req: QuickStockMovementRequest) => Promise<void>;
  onCreateItem: (data: Omit<ItemDto, 'id'>) => Promise<void>;
  onUpdateItem: (itemId: string, data: UpdateItemRequest) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onGoToLandedCost: () => void;
  onGoToQuotes: () => void;
}

export function WarehouseView({
  mode,
  initialInvTab,
  branches,
  items,
  purchaseOrders,
  grns,
  movements,
  valuation,
  batches,
  onCreateGrn,
  onTransferStock,
  onQuickStock,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onGoToLandedCost,
  onGoToQuotes,
}: WarehouseViewProps) {
  const [invTab, setInvTab] = useState<'overview' | 'products' | 'batches' | 'transfers' | 'ledger'>(
    initialInvTab ?? 'overview',
  );
  useEffect(() => {
    if (initialInvTab) setInvTab(initialInvTab);
  }, [initialInvTab]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (editingItem) { e.preventDefault(); setEditingItem(null); }
        else if (showAddProductModal) { e.preventDefault(); setShowAddProductModal(false); }
        else if (deletingItem) { e.preventDefault(); setDeletingItem(null); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Quick Incoming / Outgoing state
  const [qBranchId, setQBranchId] = useState(branches[0]?.id ?? '');
  const [qItemId, setQItemId] = useState(items[0]?.id ?? '');
  const [qDirection, setQDirection] = useState<'INCOMING' | 'OUTGOING'>('INCOMING');
  const [qQty, setQQty] = useState('25');
  const [qCostRs, setQCostRs] = useState('240');
  const [qBatch, setQBatch] = useState('B-2026-IN');
  const [qReason, setQReason] = useState('Opening / Direct Stock Entry');

  // Product Add / Edit / Delete modal & search state
  const [productSearch, setProductSearch] = useState('');
  const [productGstFilter, setProductGstFilter] = useState<'ALL' | '500' | '1200' | '1800' | '2800'>('ALL');
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [hsnCode, setHsnCode] = useState('90189099');
  const [baseUnit, setBaseUnit] = useState('PCS');
  const [gstRateBps, setGstRateBps] = useState('1200');
  const [sellPriceRs, setSellPriceRs] = useState('250');
  const [mrpRs, setMrpRs] = useState('310');
  const [trackBatch, setTrackBatch] = useState(true);

  const [editingItem, setEditingItem] = useState<ItemDto | null>(null);
  const [eiSku, setEiSku] = useState('');
  const [eiName, setEiName] = useState('');
  const [eiHsn, setEiHsn] = useState('');
  const [eiUnit, setEiUnit] = useState('PCS');
  const [eiGstBps, setEiGstBps] = useState('1200');
  const [eiSellRs, setEiSellRs] = useState('0');
  const [eiMrpRs, setEiMrpRs] = useState('0');
  const [eiTally, setEiTally] = useState('');
  const [eiTrackBatch, setEiTrackBatch] = useState(true);
  const [eiImages, setEiImages] = useState<string[]>([]);
  const [eiNewImageUrl, setEiNewImageUrl] = useState('');
  const [deletingItem, setDeletingItem] = useState<ItemDto | null>(null);
  const [stockSearch, setStockSearch] = useState('');

  // Inter-branch transfer state
  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id ?? '');
  const [toBranchId, setToBranchId] = useState(branches[1]?.id ?? branches[0]?.id ?? '');
  const [transferItemId, setTransferItemId] = useState(items[0]?.id ?? '');
  const [transferQty, setTransferQty] = useState('10');

  // GRN state
  const receivablePos = purchaseOrders.filter(
    (p) => p.status === 'APPROVED' || p.status === 'PARTIAL_RECEIVED',
  );
  const [selectedPoId, setSelectedPoId] = useState(receivablePos[0]?.id ?? '');
  const [batchNumber, setBatchNumber] = useState('B-2026-NEW');
  const [offlineCapture, setOfflineCapture] = useState(false);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);

  const selectedPo = receivablePos.find((p) => p.id === (selectedPoId || receivablePos[0]?.id));

  async function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPo) return;
    setSubmitting(true);
    try {
      const lines = selectedPo.lines
        .map((l) => {
          const remaining = Math.max(0, l.orderedQty - l.receivedQty);
          const accepted = qtyMap[l.itemId] ?? remaining;
          return {
            itemId: l.itemId,
            acceptedQty: accepted,
            batchNumber: batchNumber || undefined,
          };
        })
        .filter((l) => l.acceptedQty > 0);
      if (lines.length === 0) return;

      await onCreateGrn(
        {
          poId: selectedPo.id,
          branchId: selectedPo.branchId,
          provisional: offlineCapture,
          idempotencyKey: `grn-${selectedPo.id}-${Date.now()}`,
          lines,
        },
        offlineCapture,
      );
      setQtyMap({});
    } finally {
      setSubmitting(false);
    }
  }

  if (mode === 'grn') {
    return (
      <>
        <section className="erp-panel" aria-labelledby="grn-entry-heading">
          <div className="erp-panel-header">
            <h2 id="grn-entry-heading" className="erp-panel-title">
              <PackageCheck size={16} />
              Receive Goods Against Approved PO
            </h2>
          </div>
          <div className="erp-panel-body">
            {receivablePos.length === 0 ? (
              <div style={{ color: 'var(--ink-3)', fontSize: '0.85rem' }}>
                No approved or partially received Purchase Orders available to receive. Approve a PO first.
              </div>
            ) : (
              <form onSubmit={(e) => void handleReceiveSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="grn-po">Purchase Order</label>
                    <select
                      id="grn-po"
                      className="erp-select"
                      value={selectedPo?.id ?? ''}
                      onChange={(e) => setSelectedPoId(e.target.value)}
                    >
                      {receivablePos.map((po) => (
                        <option key={po.id} value={po.id}>
                          {po.poNumber} — {po.supplierName} ({po.branchName})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="grn-batch">Batch / Lot Number</label>
                    <input
                      id="grn-batch"
                      className="erp-input mono"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                    />
                  </div>
                  <div className="field" style={{ justifyContent: 'flex-end' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={offlineCapture}
                        onChange={(e) => setOfflineCapture(e.target.checked)}
                      />
                      <span>Offline Provisional Capture (Queue in Outbox)</span>
                    </label>
                  </div>
                </div>

                {selectedPo && (
                  <div className="erp-table-wrap">
                    <table className="erp-table">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Item</th>
                          <th className="num">Ordered</th>
                          <th className="num">Already Recv</th>
                          <th className="num">Accept Now</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPo.lines.map((l) => {
                          const remaining = Math.max(0, l.orderedQty - l.receivedQty);
                          const val = qtyMap[l.itemId] ?? remaining;
                          return (
                            <tr key={l.id}>
                              <td className="mono">{l.itemSku}</td>
                              <td>{l.itemName}</td>
                              <td className="num">{l.orderedQty}</td>
                              <td className="num">{l.receivedQty}</td>
                              <td className="num">
                                <input
                                  type="number"
                                  min={0}
                                  max={remaining}
                                  aria-label={`Accepted quantity for ${l.itemName}`}
                                  className="erp-input mono"
                                  style={{ width: '6rem', textAlign: 'right' }}
                                  value={val}
                                  onChange={(e) =>
                                    setQtyMap((prev) => ({
                                      ...prev,
                                      [l.itemId]: Number(e.target.value),
                                    }))
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                    {offlineCapture ? 'Queue Provisional GRN' : 'Post Goods Receipt'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="erp-panel" aria-labelledby="grn-list-heading">
          <div className="erp-panel-header">
            <h2 id="grn-list-heading" className="erp-panel-title">
              Goods Receipt Register ({grns.length})
            </h2>
            <button type="button" className="erp-btn erp-btn-sm" onClick={onGoToLandedCost}>
              Allocate Landed Cost →
            </button>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>GRN #</th>
                  <th>PO #</th>
                  <th>Branch</th>
                  <th>Items & Batches</th>
                  <th className="num">Base Value</th>
                  <th className="num">Landed Cost</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {grns.map((g) => (
                  <tr key={g.id}>
                    <td className="mono">{g.grnNumber}</td>
                    <td className="mono">{g.poNumber}</td>
                    <td>{g.branchName}</td>
                    <td style={{ fontSize: '0.78rem' }}>
                      {g.lines
                        .map(
                          (l) =>
                            `${l.itemSku} (${l.acceptedQty})${l.batchNumber ? ` [${l.batchNumber}]` : ''}`,
                        )
                        .join(' · ')}
                    </td>
                    <td className="num">{formatInr(g.totalBasePaise)}</td>
                    <td className="num">{formatInr(g.landedCostAllocatedPaise)}</td>
                    <td>
                      <StatusStamp status={g.provisional ? 'PROVISIONAL (PENDING SYNC)' : g.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <div
        className="subcat-grid no-print"
        role="tablist"
        aria-label="Inventory Sections"
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button.subcat-card'));
          const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
          if (idx === -1) return;
          e.preventDefault();
          const next = e.key === 'ArrowRight' ? Math.min(btns.length - 1, idx + 1) : Math.max(0, idx - 1);
          btns[next]?.focus();
        }}
      >
        <button type="button" className="subcat-card" aria-current={invTab === 'overview' ? 'page' : undefined} onClick={() => setInvTab('overview')}>
          <span className="cat-icon-pill" style={{ background: '#d1fae5', color: '#047857' }}>
            <Boxes size={15} />
          </span>
          <span>Stock &amp; In/Out</span>
        </button>
        <button type="button" className="subcat-card" aria-current={invTab === 'products' ? 'page' : undefined} onClick={() => setInvTab('products')}>
          <span className="cat-icon-pill" style={{ background: '#ccfbf1', color: '#0f766e' }}>
            <Plus size={15} />
          </span>
          <span>Products ({items.length})</span>
        </button>
        <button type="button" className="subcat-card" aria-current={invTab === 'batches' ? 'page' : undefined} onClick={() => setInvTab('batches')}>
          <span className="cat-icon-pill" style={{ background: '#fef3c7', color: '#b45309' }}>
            <PackageCheck size={15} />
          </span>
          <span>Batch &amp; Expiry ({batches.length})</span>
        </button>
        <button type="button" className="subcat-card" aria-current={invTab === 'transfers' ? 'page' : undefined} onClick={() => setInvTab('transfers')}>
          <span className="cat-icon-pill" style={{ background: '#dbeafe', color: '#1d4ed8' }}>
            <ArrowRightLeft size={15} />
          </span>
          <span>Godown Transfers</span>
        </button>
        <button type="button" className="subcat-card" aria-current={invTab === 'ledger' ? 'page' : undefined} onClick={() => setInvTab('ledger')}>
          <span className="cat-icon-pill" style={{ background: '#f1f5f9', color: '#334155' }}>
            <ArrowUpRight size={15} />
          </span>
          <span>Stock History ({movements.length})</span>
        </button>
      </div>

      {invTab === 'overview' && (
        <>
          <section className="erp-panel" aria-labelledby="quick-stock-heading">
            <div className="erp-panel-header">
              <h2 id="quick-stock-heading" className="erp-panel-title">
                {qDirection === 'INCOMING' ? <ArrowDownLeft size={16} color="var(--ok-tx)" /> : <ArrowUpRight size={16} color="var(--err-tx)" />}
                Quick Stock Incoming / Outgoing Entry
              </h2>
              <div className="filter-tabs">
                <button
                  type="button"
                  className="filter-tab"
                  aria-pressed={qDirection === 'INCOMING'}
                  onClick={() => setQDirection('INCOMING')}
                >
                  + Incoming (Stock In)
                </button>
                <button
                  type="button"
                  className="filter-tab"
                  aria-pressed={qDirection === 'OUTGOING'}
                  onClick={() => setQDirection('OUTGOING')}
                >
                  - Outgoing (Stock Out)
                </button>
              </div>
            </div>
            <form
              className="erp-panel-body form-grid"
              style={{ alignItems: 'end' }}
              onSubmit={async (e) => {
                e.preventDefault();
                const bId = qBranchId || branches[0]?.id;
                const iId = qItemId || items[0]?.id;
                if (!bId || !iId) return;
                setSubmitting(true);
                try {
                  await onQuickStock({
                    branchId: bId,
                    itemId: iId,
                    direction: qDirection,
                    qty: Number(qQty) || 1,
                    unitCostPaise: paiseFromRupeesInput(qCostRs),
                    batchNumber: qBatch || undefined,
                    reason: qReason,
                  });
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <div className="field">
                <label htmlFor="qs-branch">Godown / Branch</label>
                <select id="qs-branch" className="erp-select" value={qBranchId || branches[0]?.id || ''} onChange={(e) => setQBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="qs-item">Product / SKU</label>
                <select id="qs-item" className="erp-select" value={qItemId || items[0]?.id || ''} onChange={(e) => setQItemId(e.target.value)}>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="qs-qty">Quantity</label>
                <input id="qs-qty" type="number" min={1} className="erp-input mono" value={qQty} onChange={(e) => setQQty(e.target.value)} required />
              </div>
              {qDirection === 'INCOMING' && (
                <div className="field">
                  <label htmlFor="qs-cost">Unit Cost (₹)</label>
                  <input id="qs-cost" type="number" step="0.01" min={0} className="erp-input mono" value={qCostRs} onChange={(e) => setQCostRs(e.target.value)} />
                </div>
              )}
              <div className="field">
                <label htmlFor="qs-batch">Batch / Ref</label>
                <input id="qs-batch" className="erp-input mono" value={qBatch} onChange={(e) => setQBatch(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="qs-reason">Reason / Notes</label>
                <input id="qs-reason" className="erp-input" value={qReason} onChange={(e) => setQReason(e.target.value)} />
              </div>
              <div>
                <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                  {qDirection === 'INCOMING' ? 'Post Incoming Stock' : 'Post Outgoing Stock'}
                </button>
              </div>
            </form>
          </section>

          <section className="erp-panel" aria-labelledby="stock-val-heading">
            <div className="erp-panel-header">
              <h2 id="stock-val-heading" className="erp-panel-title">
                <Boxes size={16} />
                Current Stock Valuation & Reorder Health
              </h2>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="text"
                  className="erp-input"
                  placeholder="Filter SKU or product..."
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                />
                <button
                  type="button"
                  className="erp-btn erp-btn-sm"
                  onClick={() => {
                    const csv = [
                      ['SKU', 'Product', 'Branch', 'Unit', 'Qty', 'Avg Cost (INR)', 'Total Value (INR)'],
                      ...valuation.map((v) => [
                        v.sku,
                        v.name,
                        v.branchName,
                        v.baseUnit,
                        String(v.qtyOnHand),
                        (Number(v.avgUnitCostPaise) / 100).toFixed(2),
                        (Number(v.totalValuePaise) / 100).toFixed(2),
                      ]),
                    ]
                      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
                      .join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'dreamerp-stock-valuation.csv';
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  Export CSV
                </button>
              </div>
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product Name</th>
                    <th>Branch</th>
                    <th>Unit</th>
                    <th className="num">Qty On Hand</th>
                    <th className="num">Avg Landed Cost</th>
                    <th className="num">Total Value</th>
                    <th>Health</th>
                  </tr>
                </thead>
                <tbody>
                  {valuation
                    .filter((row) => {
                      const q = stockSearch.trim().toLowerCase();
                      return !q || row.sku.toLowerCase().includes(q) || row.name.toLowerCase().includes(q);
                    })
                    .map((row) => (
                      <tr key={`${row.itemId}-${row.branchId}`}>
                        <td className="mono">{row.sku}</td>
                        <td style={{ fontWeight: 600 }}>{row.name}</td>
                        <td>{row.branchName}</td>
                        <td className="mono">{row.baseUnit}</td>
                        <td className="num">{row.qtyOnHand}</td>
                        <td className="num">{formatInr(row.avgUnitCostPaise)}</td>
                        <td className="num" style={{ fontWeight: 700 }}>{formatInr(row.totalValuePaise)}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <StatusStamp status={row.qtyOnHand <= 25 ? 'REORDER LOW' : 'HEALTHY'} />
                            {row.qtyOnHand <= 25 && (
                              <button type="button" className="erp-btn erp-btn-sm" onClick={onGoToQuotes}>
                                Reorder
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
        </>
      )}

      {invTab === 'products' && (
        <>
          <section className="erp-panel" aria-labelledby="prod-mgmt-heading">
            <div className="erp-panel-header">
              <h2 id="prod-mgmt-heading" className="erp-panel-title">
                Product Catalogue ({items.length})
              </h2>
              <button
                type="button"
                className="erp-btn erp-btn-primary erp-btn-sm"
                onClick={() => setShowAddProductModal(true)}
              >
                <Plus size={14} />
                Add New Product
              </button>
            </div>
            <div className="table-toolbar">
              <div className="filter-tabs" role="group" aria-label="Filter products by GST rate">
                {(
                  [
                    ['ALL', 'All GST'],
                    ['500', '5%'],
                    ['1200', '12%'],
                    ['1800', '18%'],
                    ['2800', '28%'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className="filter-tab"
                    aria-pressed={productGstFilter === val}
                    onClick={() => setProductGstFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                aria-label="Search products dynamically"
                className="erp-input"
                style={{ minWidth: '250px' }}
                placeholder="Search SKU, product name, or HSN..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </div>
            <div className="erp-table-wrap">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product Name</th>
                    <th>HSN</th>
                    <th>Unit</th>
                    <th className="num">GST %</th>
                    <th className="num">Selling Rate</th>
                    <th className="num">MRP</th>
                    <th className="num">Total Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items
                    .filter((it) => {
                      const gstOk = productGstFilter === 'ALL' || String(it.gstRateBps) === productGstFilter;
                      const q = productSearch.trim().toLowerCase();
                      const qOk =
                        !q ||
                        it.sku.toLowerCase().includes(q) ||
                        it.name.toLowerCase().includes(q) ||
                        (it.hsnCode?.toLowerCase().includes(q) ?? false);
                      return gstOk && qOk;
                    })
                    .map((it) => {
                      const totalQty = valuation
                        .filter((v) => v.itemId === it.id)
                        .reduce((s, v) => s + v.qtyOnHand, 0);
                      const openEdit = () => {
                        setEditingItem(it);
                        setEiSku(it.sku);
                        setEiName(it.name);
                        setEiHsn(it.hsnCode ?? '');
                        setEiUnit(it.baseUnit);
                        setEiGstBps(String(it.gstRateBps));
                        setEiSellRs(it.sellingPricePaise ? (Number(it.sellingPricePaise) / 100).toFixed(2) : '0.00');
                        setEiMrpRs(it.mrpPaise ? (Number(it.mrpPaise) / 100).toFixed(2) : '0.00');
                        setEiTally(it.tallyName ?? it.name);
                        setEiTrackBatch(it.trackBatch);
                        setEiImages(it.imageUrls ?? []);
                        setEiNewImageUrl('');
                      };
                      return (
                        <tr key={it.id} className="clickable" onClick={openEdit}>
                          <td className="mono">{it.sku}</td>
                          <td style={{ fontWeight: 600 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              {it.imageUrls && it.imageUrls[0] && (
                                <img
                                  src={it.imageUrls[0]}
                                  alt={it.name}
                                  style={{ width: 28, height: 28, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border-silver)' }}
                                />
                              )}
                              <span>{it.name}</span>
                              {it.imageUrls && it.imageUrls.length > 0 && (
                                <span className="badge" style={{ fontSize: '0.68rem' }}>{it.imageUrls.length} img</span>
                              )}
                            </div>
                          </td>
                          <td className="mono">{it.hsnCode ?? '—'}</td>
                          <td className="mono">{it.baseUnit}</td>
                          <td className="num">{(it.gstRateBps / 100).toFixed(0)}%</td>
                          <td className="num" style={{ fontWeight: 600 }}>
                            {it.sellingPricePaise ? formatInr(it.sellingPricePaise) : '—'}
                          </td>
                          <td className="num" style={{ color: 'var(--ink-3)' }}>
                            {it.mrpPaise ? formatInr(it.mrpPaise) : '—'}
                          </td>
                          <td className="num">{totalQty}</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: '0.35rem' }}>
                              <button type="button" className="erp-btn erp-btn-sm" onClick={openEdit}>
                                <Edit2 size={12} />
                                Edit
                              </button>
                              <button
                                type="button"
                                className="erp-btn erp-btn-sm"
                                style={{ color: 'var(--err-tx)' }}
                                onClick={() => setDeletingItem(it)}
                              >
                                <Trash2 size={13} />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>

          {showAddProductModal && (
            <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setShowAddProductModal(false)}>
              <div className="erp-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
                <div className="erp-modal-header">
                  <h3 className="erp-panel-title">Add New Product</h3>
                  <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowAddProductModal(false)}>Close</button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!sku || !itemName) return;
                    await onCreateItem({
                      sku: sku.trim(),
                      name: itemName.trim(),
                      hsnCode: hsnCode.trim() || undefined,
                      baseUnit,
                      gstRateBps: Number(gstRateBps) || 1200,
                      sellingPricePaise: paiseFromRupeesInput(sellPriceRs),
                      mrpPaise: paiseFromRupeesInput(mrpRs),
                      trackBatch,
                    });
                    setSku('');
                    setItemName('');
                    setShowAddProductModal(false);
                  }}
                >
                  <div className="erp-modal-body form-grid">
                    <div className="field">
                      <label htmlFor="add-p-sku">SKU Code</label>
                      <input id="add-p-sku" className="erp-input mono" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SURG-SYR-5ML" required autoFocus />
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-name">Product Name</label>
                      <input id="add-p-name" className="erp-input" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Disposable Syringe 5ml (Box/100)" required />
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-hsn">HSN Code</label>
                      <input id="add-p-hsn" className="erp-input mono" value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-unit">Base Unit</label>
                      <select id="add-p-unit" className="erp-select" value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)}>
                        <option value="PCS">PCS</option>
                        <option value="BOX">BOX</option>
                        <option value="PACK">PACK</option>
                        <option value="KG">KG</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-gst">GST Rate</label>
                      <select id="add-p-gst" className="erp-select" value={gstRateBps} onChange={(e) => setGstRateBps(e.target.value)}>
                        <option value="500">5%</option>
                        <option value="1200">12%</option>
                        <option value="1800">18%</option>
                        <option value="2800">28%</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-sell">Selling Rate (₹)</label>
                      <input id="add-p-sell" type="number" step="0.01" className="erp-input mono" value={sellPriceRs} onChange={(e) => setSellPriceRs(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="add-p-mrp">MRP (₹)</label>
                      <input id="add-p-mrp" type="number" step="0.01" className="erp-input mono" value={mrpRs} onChange={(e) => setMrpRs(e.target.value)} />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', paddingTop: '1.25rem' }}>
                      <input type="checkbox" checked={trackBatch} onChange={(e) => setTrackBatch(e.target.checked)} />
                      <span>Track Batch &amp; Expiry</span>
                    </label>
                  </div>
                  <div className="erp-modal-footer">
                    <button type="button" className="erp-btn" onClick={() => setShowAddProductModal(false)}>Cancel</button>
                    <button type="submit" className="erp-btn erp-btn-primary">Save Product</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {editingItem && (
            <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setEditingItem(null)}>
              <div className="erp-modal" style={{ maxWidth: '660px' }} onClick={(e) => e.stopPropagation()}>
                <div className="erp-modal-header">
                  <div>
                    <h3 className="erp-panel-title">Edit Product</h3>
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>{editingItem.sku}</div>
                  </div>
                  <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingItem(null)}>Close</button>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onUpdateItem(editingItem.id, {
                      sku: eiSku.trim(),
                      name: eiName.trim(),
                      hsnCode: eiHsn.trim() || undefined,
                      baseUnit: eiUnit,
                      gstRateBps: Number(eiGstBps) || 1200,
                      sellingPricePaise: paiseFromRupeesInput(eiSellRs),
                      mrpPaise: paiseFromRupeesInput(eiMrpRs),
                      tallyName: eiTally.trim() || undefined,
                      trackBatch: eiTrackBatch,
                      imageUrls: eiImages.slice(0, 3),
                    });
                    setEditingItem(null);
                  }}
                >
                  <div className="erp-modal-body form-grid">
                    <div className="field">
                      <label htmlFor="ed-p-sku">SKU Code</label>
                      <input id="ed-p-sku" className="erp-input mono" value={eiSku} onChange={(e) => setEiSku(e.target.value)} required />
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-name">Product Name</label>
                      <input id="ed-p-name" className="erp-input" value={eiName} onChange={(e) => setEiName(e.target.value)} required autoFocus />
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-hsn">HSN Code</label>
                      <input id="ed-p-hsn" className="erp-input mono" value={eiHsn} onChange={(e) => setEiHsn(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-unit">Base Unit</label>
                      <select id="ed-p-unit" className="erp-select" value={eiUnit} onChange={(e) => setEiUnit(e.target.value)}>
                        <option value="PCS">PCS</option>
                        <option value="BOX">BOX</option>
                        <option value="PACK">PACK</option>
                        <option value="KG">KG</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-gst">GST Rate</label>
                      <select id="ed-p-gst" className="erp-select" value={eiGstBps} onChange={(e) => setEiGstBps(e.target.value)}>
                        <option value="500">5%</option>
                        <option value="1200">12%</option>
                        <option value="1800">18%</option>
                        <option value="2800">28%</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-sell">Selling Rate (₹)</label>
                      <input id="ed-p-sell" type="number" step="0.01" className="erp-input mono" value={eiSellRs} onChange={(e) => setEiSellRs(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-mrp">MRP (₹)</label>
                      <input id="ed-p-mrp" type="number" step="0.01" className="erp-input mono" value={eiMrpRs} onChange={(e) => setEiMrpRs(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="ed-p-tally">Tally Item Name</label>
                      <input id="ed-p-tally" className="erp-input" value={eiTally} onChange={(e) => setEiTally(e.target.value)} />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
                      <input type="checkbox" checked={eiTrackBatch} onChange={(e) => setEiTrackBatch(e.target.checked)} />
                      <span>Track Batch &amp; Expiry</span>
                    </label>
                    <div className="field" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border-silver)', paddingTop: '0.65rem' }}>
                      <label>Product Images (up to 3)</label>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          className="erp-input"
                          style={{ flex: '1 1 200px' }}
                          placeholder="Paste image URL or upload file..."
                          value={eiNewImageUrl}
                          onChange={(e) => setEiNewImageUrl(e.target.value)}
                        />
                        <button
                          type="button"
                          className="erp-btn erp-btn-sm"
                          disabled={eiImages.length >= 3 || !eiNewImageUrl.trim()}
                          onClick={() => {
                            if (!eiNewImageUrl.trim()) return;
                            setEiImages((prev) => [...prev, eiNewImageUrl.trim()].slice(0, 3));
                            setEiNewImageUrl('');
                          }}
                        >
                          + Add URL
                        </button>
                        <label className="erp-btn erp-btn-sm" style={{ cursor: eiImages.length >= 3 ? 'not-allowed' : 'pointer' }}>
                          Upload File
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            disabled={eiImages.length >= 3}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result === 'string') {
                                  setEiImages((prev) => [...prev, reader.result as string].slice(0, 3));
                                }
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                        </label>
                      </div>
                      {eiImages.length > 0 && (
                        <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                          {eiImages.map((src, idx) => (
                            <div key={idx} style={{ position: 'relative' }}>
                              <img
                                src={src}
                                alt={`Product ${idx + 1}`}
                                style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-silver)' }}
                              />
                              <button
                                type="button"
                                className="erp-btn erp-btn-sm"
                                style={{ position: 'absolute', top: -6, right: -6, padding: '1px 5px', borderRadius: 99, fontSize: 10 }}
                                onClick={() => setEiImages((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="erp-modal-footer">
                    <button type="button" className="erp-btn" onClick={() => setEditingItem(null)}>Cancel</button>
                    <button type="submit" className="erp-btn erp-btn-primary">Save Changes</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {deletingItem && (
            <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setDeletingItem(null)}>
              <div className="erp-modal" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
                <div className="erp-modal-header">
                  <h3 className="erp-panel-title">Delete Product?</h3>
                </div>
                <div className="erp-modal-body" style={{ fontSize: '0.86rem' }}>
                  Are you sure you want to remove <strong>{deletingItem.name}</strong> (<span className="mono">{deletingItem.sku}</span>) from the Product Catalogue?
                </div>
                <div className="erp-modal-footer">
                  <button type="button" className="erp-btn" onClick={() => setDeletingItem(null)}>Cancel</button>
                  <button
                    type="button"
                    className="erp-btn erp-btn-primary"
                    style={{ background: '#dc2626', borderColor: '#dc2626' }}
                    onClick={async () => {
                      await onDeleteItem(deletingItem.id);
                      setDeletingItem(null);
                    }}
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {invTab === 'batches' && (
        <section className="erp-panel" aria-labelledby="batch-fefo-heading">
          <div className="erp-panel-header">
            <h2 id="batch-fefo-heading" className="erp-panel-title">
              Batch &amp; Expiry Register — FEFO Dispatch Order ({batches.length})
            </h2>
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-3)' }}>
              Sorted earliest expiry first (First-Expired, First-Out)
            </span>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Batch #</th>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Branch</th>
                  <th>Expiry Date</th>
                  <th className="num">Days Left</th>
                  <th className="num">Qty Remaining</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">{b.batchNumber}</td>
                    <td className="mono">{b.itemSku}</td>
                    <td style={{ fontWeight: 600 }}>{b.itemName}</td>
                    <td>{b.branchName}</td>
                    <td className="mono">{b.expiryDate}</td>
                    <td className="num">{b.daysToExpiry} d</td>
                    <td className="num" style={{ fontWeight: 700 }}>{b.qtyRemaining}</td>
                    <td>
                      <StatusStamp status={b.daysToExpiry <= 90 ? 'EXPIRING SOON' : 'OK'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {invTab === 'transfers' && (
        <section className="erp-panel" aria-labelledby="transfer-heading">
          <div className="erp-panel-header">
            <h2 id="transfer-heading" className="erp-panel-title">
              <ArrowRightLeft size={16} />
              Inter-Godown / Branch Stock Transfer
            </h2>
          </div>
          <form
            className="erp-panel-body form-grid"
            style={{ alignItems: 'end' }}
            onSubmit={async (e) => {
              e.preventDefault();
              const fId = fromBranchId || branches[0]?.id;
              const tId = toBranchId || branches[1]?.id;
              const iId = transferItemId || items[0]?.id;
              if (!fId || !tId || !iId) return;
              setSubmitting(true);
              try {
                await onTransferStock({
                  fromBranchId: fId,
                  toBranchId: tId,
                  itemId: iId,
                  qty: Number(transferQty) || 1,
                });
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <div className="field">
              <label htmlFor="tr-from">From Godown</label>
              <select id="tr-from" className="erp-select" value={fromBranchId || branches[0]?.id || ''} onChange={(e) => setFromBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tr-to">To Godown</label>
              <select id="tr-to" className="erp-select" value={toBranchId || branches[1]?.id || ''} onChange={(e) => setToBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tr-item">Product</label>
              <select id="tr-item" className="erp-select" value={transferItemId || items[0]?.id || ''} onChange={(e) => setTransferItemId(e.target.value)}>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>{it.sku} — {it.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tr-qty">Quantity</label>
              <input id="tr-qty" type="number" min={1} className="erp-input mono" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} />
            </div>
            <div>
              <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                Transfer Stock
              </button>
            </div>
          </form>
        </section>
      )}

      {invTab === 'ledger' && (
        <section className="erp-panel" aria-labelledby="stock-ledger-heading">
          <div className="erp-panel-header">
            <h2 id="stock-ledger-heading" className="erp-panel-title">
              Append-Only Stock Movement Ledger ({movements.length})
            </h2>
          </div>
          <div className="erp-table-wrap">
            <table className="erp-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>SKU</th>
                  <th>Item</th>
                  <th>Branch</th>
                  <th>Batch</th>
                  <th className="num">Qty Delta</th>
                  <th className="num">Unit Cost</th>
                  <th className="num">Value Impact</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td><StatusStamp status={m.movementType} /></td>
                    <td className="mono">{m.itemSku}</td>
                    <td>{m.itemName}</td>
                    <td>{m.branchName}</td>
                    <td className="mono">{m.batchNumber ?? '—'}</td>
                    <td className="num">{m.qtyDelta}</td>
                    <td className="num">{formatInr(m.unitCostPaise)}</td>
                    <td className="num">{formatInr(m.totalValuePaise)}</td>
                    <td className="mono" style={{ fontSize: '0.74rem' }}>{m.sourceType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
