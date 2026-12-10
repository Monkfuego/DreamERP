import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Boxes,
  PackageCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  BranchDto,
  CreateGrnRequest,
  GoodsReceiptDto,
  ItemDto,
  PurchaseOrderDto,
  QuickStockMovementRequest,
  StockMovementDto,
  StockValuationRowDto,
  TransferStockRequest,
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
  onCreateGrn: (req: CreateGrnRequest, offlineQueue: boolean) => Promise<void>;
  onTransferStock: (req: TransferStockRequest) => Promise<void>;
  onQuickStock: (req: QuickStockMovementRequest) => Promise<void>;
  onCreateItem: (data: Omit<ItemDto, 'id'>) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onGoToLandedCost: () => void;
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
  onCreateGrn,
  onTransferStock,
  onQuickStock,
  onCreateItem,
  onDeleteItem,
  onGoToLandedCost,
}: WarehouseViewProps) {
  const [invTab, setInvTab] = useState<'overview' | 'products' | 'transfers' | 'ledger'>(
    initialInvTab ?? 'overview',
  );
  useEffect(() => {
    if (initialInvTab) setInvTab(initialInvTab);
  }, [initialInvTab]);

  // Quick Incoming / Outgoing state
  const [qBranchId, setQBranchId] = useState(branches[0]?.id ?? '');
  const [qItemId, setQItemId] = useState(items[0]?.id ?? '');
  const [qDirection, setQDirection] = useState<'INCOMING' | 'OUTGOING'>('INCOMING');
  const [qQty, setQQty] = useState('25');
  const [qCostRs, setQCostRs] = useState('240');
  const [qBatch, setQBatch] = useState('B-2026-IN');
  const [qReason, setQReason] = useState('Opening / Direct Stock Entry');

  // Product Add state
  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [hsnCode, setHsnCode] = useState('90189099');
  const [baseUnit, setBaseUnit] = useState('PCS');
  const [gstRateBps, setGstRateBps] = useState('1200');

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
      <div className="table-toolbar" style={{ border: '1px solid var(--border-silver)', borderRadius: '8px', background: '#ffffff' }}>
        <div className="filter-tabs" role="tablist">
          <button type="button" className="filter-tab" aria-pressed={invTab === 'overview'} onClick={() => setInvTab('overview')}>
            Stock & Incoming / Outgoing
          </button>
          <button type="button" className="filter-tab" aria-pressed={invTab === 'products'} onClick={() => setInvTab('products')}>
            Products Add / Delete ({items.length})
          </button>
          <button type="button" className="filter-tab" aria-pressed={invTab === 'transfers'} onClick={() => setInvTab('transfers')}>
            Godown Transfers
          </button>
          <button type="button" className="filter-tab" aria-pressed={invTab === 'ledger'} onClick={() => setInvTab('ledger')}>
            Movement Ledger ({movements.length})
          </button>
        </div>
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
                  {valuation.map((row) => (
                    <tr key={`${row.itemId}-${row.branchId}`}>
                      <td className="mono">{row.sku}</td>
                      <td style={{ fontWeight: 600 }}>{row.name}</td>
                      <td>{row.branchName}</td>
                      <td className="mono">{row.baseUnit}</td>
                      <td className="num">{row.qtyOnHand}</td>
                      <td className="num">{formatInr(row.avgUnitCostPaise)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{formatInr(row.totalValuePaise)}</td>
                      <td>
                        <StatusStamp status={row.qtyOnHand <= 15 ? 'REORDER LOW' : 'HEALTHY'} />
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
        <section className="erp-panel" aria-labelledby="prod-mgmt-heading">
          <div className="erp-panel-header">
            <h2 id="prod-mgmt-heading" className="erp-panel-title">
              <Plus size={16} />
              Product Master — Add or Delete Products ({items.length})
            </h2>
          </div>
          <div className="erp-panel-body" style={{ borderBottom: '1px solid var(--border-silver)' }}>
            <form
              className="form-grid"
              style={{ alignItems: 'end' }}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sku || !itemName) return;
                await onCreateItem({
                  sku,
                  name: itemName,
                  hsnCode,
                  baseUnit,
                  gstRateBps: Number(gstRateBps) || 1200,
                  trackBatch: true,
                });
                setSku('');
                setItemName('');
              }}
            >
              <div className="field">
                <label htmlFor="p-sku">SKU Code</label>
                <input id="p-sku" className="erp-input mono" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SURG-SYR-5ML" required />
              </div>
              <div className="field">
                <label htmlFor="p-name">Product Name</label>
                <input id="p-name" className="erp-input" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Disposable Syringe 5ml (Box/100)" required />
              </div>
              <div className="field">
                <label htmlFor="p-hsn">HSN Code</label>
                <input id="p-hsn" className="erp-input mono" value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="p-unit">Unit</label>
                <select id="p-unit" className="erp-select" value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)}>
                  <option value="PCS">PCS</option>
                  <option value="BOX">BOX</option>
                  <option value="PACK">PACK</option>
                  <option value="KG">KG</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="p-gst">GST Rate</label>
                <select id="p-gst" className="erp-select" value={gstRateBps} onChange={(e) => setGstRateBps(e.target.value)}>
                  <option value="500">5%</option>
                  <option value="1200">12%</option>
                  <option value="1800">18%</option>
                  <option value="2800">28%</option>
                </select>
              </div>
              <div>
                <button type="submit" className="erp-btn erp-btn-primary">
                  <Plus size={14} />
                  Add Product
                </button>
              </div>
            </form>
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
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="mono">{it.sku}</td>
                    <td style={{ fontWeight: 600 }}>{it.name}</td>
                    <td className="mono">{it.hsnCode ?? '—'}</td>
                    <td className="mono">{it.baseUnit}</td>
                    <td className="num">{(it.gstRateBps / 100).toFixed(0)}%</td>
                    <td>
                      <button
                        type="button"
                        className="erp-btn erp-btn-sm"
                        style={{ color: 'var(--err-tx)' }}
                        onClick={() => void onDeleteItem(it.id)}
                      >
                        <Trash2 size={13} />
                        Delete
                      </button>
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
