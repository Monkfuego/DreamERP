import { useState } from 'react';
import type { AuditLogDto, ItemDto, SupplierDto } from '@dream-erp/api-contracts';
import { StatusStamp } from './StatusStamp';

interface MastersAuditViewProps {
  mode: 'masters' | 'audit';
  items: ItemDto[];
  suppliers: SupplierDto[];
  auditLogs: AuditLogDto[];
  onCreateItem: (data: Omit<ItemDto, 'id'>) => Promise<void>;
  onCreateSupplier: (data: Omit<SupplierDto, 'id'>) => Promise<void>;
}

export function MastersAuditView({
  mode,
  items,
  suppliers,
  auditLogs,
  onCreateItem,
  onCreateSupplier,
}: MastersAuditViewProps) {
  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [hsnCode, setHsnCode] = useState('90189099');

  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supGstin, setSupGstin] = useState('');

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!sku || !itemName) return;
    await onCreateItem({
      sku,
      name: itemName,
      hsnCode,
      baseUnit: 'PCS',
      gstRateBps: 1200,
      trackBatch: true,
    });
    setSku('');
    setItemName('');
  }

  async function handleAddSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (!supCode || !supName) return;
    await onCreateSupplier({
      code: supCode,
      name: supName,
      gstin: supGstin || undefined,
      paymentDays: 30,
    });
    setSupCode('');
    setSupName('');
    setSupGstin('');
  }

  if (mode === 'audit') {
    return (
      <section className="erp-panel" aria-labelledby="audit-heading">
        <div className="erp-panel-header">
          <h2 id="audit-heading" className="erp-panel-title">
            Immutable Append-Only Audit Trail ({auditLogs.length})
          </h2>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Entity ID</th>
                <th>Actor ID</th>
                <th>Reason / Notes</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="mono" style={{ fontSize: '0.75rem' }}>
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td>
                    <StatusStamp status={log.action} />
                  </td>
                  <td className="mono">{log.entityType}</td>
                  <td className="mono" style={{ fontSize: '0.73rem' }}>
                    {log.entityId.slice(0, 8)}…
                  </td>
                  <td className="mono" style={{ fontSize: '0.73rem' }}>
                    {log.actorId.slice(0, 12)}…
                  </td>
                  <td>{log.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="erp-panel" aria-labelledby="items-heading">
        <div className="erp-panel-header">
          <h2 id="items-heading" className="erp-panel-title">
            Item Master ({items.length})
          </h2>
        </div>
        <div className="erp-panel-body" style={{ borderBottom: '1px solid var(--silver-border-light)' }}>
          <form onSubmit={(e) => void handleAddItem(e)} className="form-grid" style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="m-sku">SKU Code</label>
              <input id="m-sku" className="erp-input mono" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SURG-SYR-5ML" required />
            </div>
            <div className="field">
              <label htmlFor="m-iname">Item Name</label>
              <input id="m-iname" className="erp-input" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Disposable Syringe 5ml" required />
            </div>
            <div className="field">
              <label htmlFor="m-hsn">HSN Code</label>
              <input id="m-hsn" className="erp-input mono" value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
            </div>
            <div>
              <button type="submit" className="erp-btn erp-btn-primary">
                + Add Item
              </button>
            </div>
          </form>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Name</th>
                <th>HSN</th>
                <th>Unit</th>
                <th className="num">GST %</th>
                <th>Batch Track</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id}>
                  <td className="mono">{it.sku}</td>
                  <td>{it.name}</td>
                  <td className="mono">{it.hsnCode ?? '—'}</td>
                  <td className="mono">{it.baseUnit}</td>
                  <td className="num">{(it.gstRateBps / 100).toFixed(2)}%</td>
                  <td>{it.trackBatch ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="erp-panel" aria-labelledby="sup-heading">
        <div className="erp-panel-header">
          <h2 id="sup-heading" className="erp-panel-title">
            Supplier Master ({suppliers.length})
          </h2>
        </div>
        <div className="erp-panel-body" style={{ borderBottom: '1px solid var(--silver-border-light)' }}>
          <form onSubmit={(e) => void handleAddSupplier(e)} className="form-grid" style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="m-scode">Supplier Code</label>
              <input id="m-scode" className="erp-input mono" value={supCode} onChange={(e) => setSupCode(e.target.value)} placeholder="SUP-003" required />
            </div>
            <div className="field">
              <label htmlFor="m-sname">Legal Name</label>
              <input id="m-sname" className="erp-input" value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="CareWell Medicals" required />
            </div>
            <div className="field">
              <label htmlFor="m-sgstin">GSTIN</label>
              <input id="m-sgstin" className="erp-input mono" value={supGstin} onChange={(e) => setSupGstin(e.target.value)} placeholder="27AABCC1234D1Z1" />
            </div>
            <div>
              <button type="submit" className="erp-btn erp-btn-primary">
                + Add Supplier
              </button>
            </div>
          </form>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Supplier Name</th>
                <th>GSTIN</th>
                <th className="num">Credit Days</th>
                <th>Tally Ledger Name</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="mono">{s.code}</td>
                  <td>{s.name}</td>
                  <td className="mono">{s.gstin ?? '—'}</td>
                  <td className="num">{s.paymentDays} d</td>
                  <td>{s.tallyName ?? s.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
