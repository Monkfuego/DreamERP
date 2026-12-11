import React, { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Wallet, X } from 'lucide-react';
import type {
  BranchDto,
  ExpenseCategory,
  ItemDto,
  OperatingExpenseDto,
  PurchaseReturnDto,
  SupplierDto,
} from '@dream-erp/api-contracts';
import type { ErpApiClient } from '../api/erpClient';

interface Props {
  api: ErpApiClient;
  activeBranchId: string;
  branches: BranchDto[];
  suppliers: SupplierDto[];
  items: ItemDto[];
  isReadOnly?: boolean;
  onRefreshAll: () => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'RENT',
  'ELECTRICITY',
  'FREIGHT',
  'FUEL',
  'MAINTENANCE',
  'PAYROLL',
  'INSURANCE',
  'OTHER',
];

const fmtInr = (paise: string | number) =>
  `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const ExpensesView: React.FC<Props> = ({
  api,
  activeBranchId,
  branches,
  suppliers,
  items,
  isReadOnly = false,
  onRefreshAll,
}) => {
  const [subTab, setSubTab] = useState<'expenses' | 'returns'>('expenses');
  const [expenses, setExpenses] = useState<OperatingExpenseDto[]>([]);
  const [returns, setReturns] = useState<PurchaseReturnDto[]>([]);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [showExpModal, setShowExpModal] = useState(false);
  const [editingExp, setEditingExp] = useState<OperatingExpenseDto | null>(null);
  const [expForm, setExpForm] = useState({
    category: 'ELECTRICITY' as ExpenseCategory,
    branchId: activeBranchId || branches[0]?.id || '',
    costCentre: 'MUM-HQ',
    vendorOrPayee: '',
    billRef: '',
    amountInr: '',
    gstInr: '0',
    paymentMode: 'BANK' as 'BANK' | 'CASH' | 'UPI' | 'PAYABLE',
  });

  const [showReturnModal, setShowReturnModal] = useState(false);
  const [retForm, setRetForm] = useState({
    supplierId: suppliers[0]?.id ?? '',
    branchId: activeBranchId || branches[0]?.id || '',
    itemId: items[0]?.id ?? '',
    qty: 1,
    unitCostInr: '240',
    reason: 'BREAKAGE' as 'BREAKAGE' | 'EXPIRY' | 'QUALITY_REJECT' | 'RATE_DIFF',
  });

  const load = async () => {
    try {
      const [e, r] = await Promise.all([api.listOperatingExpenses(), api.listPurchaseReturns()]);
      setExpenses(e);
      setReturns(r);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load expenses' });
    }
  };

  useEffect(() => {
    void load();
  }, [api]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowExpModal(false);
        setShowReturnModal(false);
        setEditingExp(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const totalOpExPaise = useMemo(
    () => expenses.reduce((acc, e) => acc + BigInt(e.amountPaise || '0'), 0n).toString(),
    [expenses],
  );
  const totalReturnsPaise = useMemo(
    () => returns.reduce((acc, r) => acc + BigInt(r.totalPaise || '0'), 0n).toString(),
    [returns],
  );

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        category: expForm.category,
        branchId: expForm.branchId || activeBranchId || branches[0]?.id,
        costCentre: expForm.costCentre,
        vendorOrPayee: expForm.vendorOrPayee,
        billRef: expForm.billRef || undefined,
        amountPaise: String(Math.round(Number(expForm.amountInr || 0) * 100)),
        gstPaise: String(Math.round(Number(expForm.gstInr || 0) * 100)),
        paymentMode: expForm.paymentMode,
      };
      if (editingExp) {
        const updated = await api.updateOperatingExpense(editingExp.id, payload);
        setMsg({ kind: 'ok', text: `Expense ${updated.voucherNumber} updated.` });
      } else {
        const created = await api.createOperatingExpense(payload);
        setMsg({ kind: 'ok', text: `Expense ${created.voucherNumber} posted to P&L.` });
      }
      setShowExpModal(false);
      setEditingExp(null);
      setExpForm({ ...expForm, vendorOrPayee: '', billRef: '', amountInr: '', gstInr: '0' });
      onRefreshAll();
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to record expense' });
    }
  };

  const handleSaveReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createPurchaseReturn({
        supplierId: retForm.supplierId,
        branchId: retForm.branchId || activeBranchId || branches[0]?.id,
        itemId: retForm.itemId,
        qty: Number(retForm.qty),
        unitCostPaise: String(Math.round(Number(retForm.unitCostInr || 0) * 100)),
        reason: retForm.reason,
      });
      setShowReturnModal(false);
      setMsg({ kind: 'ok', text: `Debit Note ${created.debitNoteNumber} posted.` });
      onRefreshAll();
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to post debit note' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div className="erp-panel">
        <div className="erp-panel-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h1 className="erp-panel-title" style={{ fontSize: '1.05rem' }}>
              Operating Expenses, Cost Centres & Purchase Returns
            </h1>
            <p className="muted" style={{ fontSize: '0.82rem', margin: '0.2rem 0 0' }}>
              Track branch overheads (Rent, Power, Freight, Fuel, Staff) and Supplier Debit Notes for breakage or expiry.
            </p>
          </div>
          {!isReadOnly && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" className="erp-btn" onClick={() => setShowReturnModal(true)}>
                <RotateCcw size={14} /> + Debit Note (Return)
              </button>
              <button
                type="button"
                className="erp-btn erp-btn-primary"
                onClick={() => {
                  setEditingExp(null);
                  setExpForm({
                    category: 'ELECTRICITY',
                    branchId: activeBranchId || branches[0]?.id || '',
                    costCentre: 'MUM-HQ',
                    vendorOrPayee: '',
                    billRef: '',
                    amountInr: '',
                    gstInr: '0',
                    paymentMode: 'BANK',
                  });
                  setShowExpModal(true);
                }}
              >
                <Plus size={14} /> Record Expense
              </button>
            </div>
          )}
        </div>
      </div>

      {msg && (
        <div className={`erp-banner ${msg.kind === 'ok' ? 'erp-banner-ok' : 'erp-banner-err'}`}>
          <span>{msg.text}</span>
          <button type="button" className="erp-btn erp-btn-sm" onClick={() => setMsg(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Operating Expenses (Excl. GST)</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{fmtInr(totalOpExPaise)}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>{expenses.length} vouchers posted to P&L</div>
        </div>
        <div className="erp-panel" style={{ padding: '0.9rem 1.1rem' }}>
          <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>Supplier Debit Notes</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', margin: '0.2rem 0' }}>{fmtInr(totalReturnsPaise)}</div>
          <div className="muted" style={{ fontSize: '0.72rem' }}>{returns.length} purchase return(s)</div>
        </div>
      </div>

      <div className="erp-panel" style={{ padding: '0.75rem 1rem', display: 'flex', gap: 8 }}>
        <button
          type="button"
          className={subTab === 'expenses' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
          onClick={() => setSubTab('expenses')}
        >
          <Wallet size={14} /> Operating Expenses ({expenses.length})
        </button>
        <button
          type="button"
          className={subTab === 'returns' ? 'erp-btn erp-btn-primary' : 'erp-btn'}
          onClick={() => setSubTab('returns')}
        >
          <RotateCcw size={14} /> Supplier Debit Notes ({returns.length})
        </button>
      </div>

      {subTab === 'expenses' ? (
        <div className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>Voucher #</th>
                <th>Category</th>
                <th>Cost Centre</th>
                <th>Vendor / Payee</th>
                <th>Date</th>
                <th>Mode</th>
                <th className="num">Amount</th>
                <th className="num">GST</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((ex) => (
                <tr
                  key={ex.id}
                  className="clickable"
                  onClick={() => {
                    setEditingExp(ex);
                    setExpForm({
                      category: ex.category,
                      branchId: ex.branchId,
                      costCentre: ex.costCentre,
                      vendorOrPayee: ex.vendorOrPayee,
                      billRef: ex.billRef ?? '',
                      amountInr: String(Math.round(Number(ex.amountPaise) / 100)),
                      gstInr: String(Math.round(Number(ex.gstPaise) / 100)),
                      paymentMode: ex.paymentMode,
                    });
                    setShowExpModal(true);
                  }}
                >
                  <td className="mono">{ex.voucherNumber}</td>
                  <td><span className="badge">{ex.category}</span></td>
                  <td className="mono">{ex.costCentre}</td>
                  <td style={{ fontWeight: 600 }}>{ex.vendorOrPayee}</td>
                  <td className="mono">{ex.expenseDate}</td>
                  <td>{ex.paymentMode}</td>
                  <td className="num mono">{fmtInr(ex.amountPaise)}</td>
                  <td className="num mono">{fmtInr(ex.gstPaise)}</td>
                  <td className="num mono"><strong>{fmtInr(ex.totalPaise)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="erp-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="erp-table">
            <thead>
              <tr>
                <th>Debit Note #</th>
                <th>Supplier</th>
                <th>Item</th>
                <th className="num">Qty</th>
                <th>Reason</th>
                <th className="num">Total Credit</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.debitNoteNumber}</td>
                  <td style={{ fontWeight: 600 }}>{r.supplierName}</td>
                  <td>{r.itemName}</td>
                  <td className="num mono">{r.qty}</td>
                  <td><span className="badge">{r.reason}</span></td>
                  <td className="num mono"><strong>{fmtInr(r.totalPaise)}</strong></td>
                </tr>
              ))}
              {returns.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24 }} className="muted">
                    No purchase returns / debit notes recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showExpModal && (
        <div className="erp-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) { setShowExpModal(false); setEditingExp(null); } }}>
          <div className="erp-modal" style={{ maxWidth: 520 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">{editingExp ? `Edit Expense — ${editingExp.voucherNumber}` : 'Record Operating Expense'}</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => { setShowExpModal(false); setEditingExp(null); }}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="erp-modal-body" style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Category *</label>
                  <select
                    className="erp-select"
                    value={expForm.category}
                    onChange={(e) => setExpForm({ ...expForm, category: e.target.value as ExpenseCategory })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Cost Centre / Branch</label>
                  <input
                    className="erp-input mono"
                    value={expForm.costCentre}
                    onChange={(e) => setExpForm({ ...expForm, costCentre: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label>Vendor / Payee *</label>
                <input
                  className="erp-input"
                  required
                  autoFocus
                  placeholder="e.g. Adani Electricity, BlueDart Freight"
                  value={expForm.vendorOrPayee}
                  onChange={(e) => setExpForm({ ...expForm, vendorOrPayee: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Base Amount (₹) *</label>
                  <input
                    className="erp-input mono"
                    type="number"
                    min="1"
                    required
                    value={expForm.amountInr}
                    onChange={(e) => setExpForm({ ...expForm, amountInr: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>GST (₹)</label>
                  <input
                    className="erp-input mono"
                    type="number"
                    min="0"
                    value={expForm.gstInr}
                    onChange={(e) => setExpForm({ ...expForm, gstInr: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Paid Via</label>
                  <select
                    className="erp-select"
                    value={expForm.paymentMode}
                    onChange={(e) => setExpForm({ ...expForm, paymentMode: e.target.value as typeof expForm.paymentMode })}
                  >
                    <option value="BANK">Bank / NEFT</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Petty Cash</option>
                    <option value="PAYABLE">Unpaid Payable</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setShowExpModal(false)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn-primary">Post Expense Voucher</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReturnModal && (
        <div className="erp-modal-backdrop" onClick={(e) => e.target === e.currentTarget && setShowReturnModal(false)}>
          <div className="erp-modal" style={{ maxWidth: 520 }}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Create Purchase Return / Debit Note</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowReturnModal(false)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={handleSaveReturn} className="erp-modal-body" style={{ display: 'grid', gap: 12 }}>
              <div className="field">
                <label>Supplier *</label>
                <select
                  className="erp-select"
                  value={retForm.supplierId}
                  onChange={(e) => setRetForm({ ...retForm, supplierId: e.target.value })}
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Item to Return *</label>
                <select
                  className="erp-select"
                  value={retForm.itemId}
                  onChange={(e) => setRetForm({ ...retForm, itemId: e.target.value })}
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>{it.name} ({it.sku})</option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label>Qty *</label>
                  <input
                    className="erp-input mono"
                    type="number"
                    min="1"
                    required
                    value={retForm.qty}
                    onChange={(e) => setRetForm({ ...retForm, qty: Number(e.target.value) })}
                  />
                </div>
                <div className="field">
                  <label>Unit Cost (₹) *</label>
                  <input
                    className="erp-input mono"
                    type="number"
                    min="1"
                    required
                    value={retForm.unitCostInr}
                    onChange={(e) => setRetForm({ ...retForm, unitCostInr: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Reason</label>
                  <select
                    className="erp-select"
                    value={retForm.reason}
                    onChange={(e) => setRetForm({ ...retForm, reason: e.target.value as typeof retForm.reason })}
                  >
                    <option value="BREAKAGE">Breakage</option>
                    <option value="EXPIRY">Expiry Return</option>
                    <option value="QUALITY_REJECT">Quality Reject</option>
                    <option value="RATE_DIFF">Rate Difference</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="erp-btn" onClick={() => setShowReturnModal(false)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn-primary">Post Debit Note</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
