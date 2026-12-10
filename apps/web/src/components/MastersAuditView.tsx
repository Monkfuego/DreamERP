import { useState } from 'react';
import { Edit2, Plus } from 'lucide-react';
import type {
  AuditLogDto,
  ItemDto,
  SupplierDto,
  UpdateItemRequest,
  UpdateSupplierRequest,
} from '@dream-erp/api-contracts';
import { StatusStamp } from './StatusStamp';

interface MastersAuditViewProps {
  mode: 'masters' | 'audit';
  items: ItemDto[];
  suppliers: SupplierDto[];
  auditLogs: AuditLogDto[];
  onCreateItem: (data: Omit<ItemDto, 'id'>) => Promise<void>;
  onUpdateItem: (itemId: string, data: UpdateItemRequest) => Promise<void>;
  onCreateSupplier: (data: Omit<SupplierDto, 'id'>) => Promise<void>;
  onUpdateSupplier: (supplierId: string, data: UpdateSupplierRequest) => Promise<void>;
}

export function MastersAuditView({
  mode,
  items,
  suppliers,
  auditLogs,
  onCreateItem,
  onUpdateItem,
  onCreateSupplier,
  onUpdateSupplier,
}: MastersAuditViewProps) {
  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('ALL');

  const [itemSearch, setItemSearch] = useState('');
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [hsnCode, setHsnCode] = useState('90189099');

  const [editingItem, setEditingItem] = useState<ItemDto | null>(null);
  const [eiName, setEiName] = useState('');
  const [eiHsn, setEiHsn] = useState('');
  const [eiGstBps, setEiGstBps] = useState('1200');

  const [supSearch, setSupSearch] = useState('');
  const [showAddSupModal, setShowAddSupModal] = useState(false);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supDays, setSupDays] = useState('30');

  const [editingSup, setEditingSup] = useState<SupplierDto | null>(null);
  const [esName, setEsName] = useState('');
  const [esGstin, setEsGstin] = useState('');
  const [esPhone, setEsPhone] = useState('');
  const [esEmail, setEsEmail] = useState('');
  const [esDays, setEsDays] = useState('30');
  const [esTally, setEsTally] = useState('');

  if (mode === 'audit') {
    const filteredLogs = auditLogs.filter((log) => {
      const entityOk = auditEntityFilter === 'ALL' || log.entityType === auditEntityFilter;
      const q = auditSearch.trim().toLowerCase();
      const qOk =
        !q ||
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q) ||
        (log.reason?.toLowerCase().includes(q) ?? false);
      return entityOk && qOk;
    });

    return (
      <section className="erp-panel" aria-labelledby="audit-heading">
        <div className="erp-panel-header">
          <h2 id="audit-heading" className="erp-panel-title">
            Activity Log ({filteredLogs.length})
          </h2>
          <input
            type="search"
            aria-label="Search activity log"
            className="erp-input"
            style={{ minWidth: '240px' }}
            placeholder="Search action, entity, or notes..."
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
          />
        </div>
        <div className="table-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter activity by entity">
            {['ALL', 'SalesInvoice', 'PurchaseOrder', 'Item', 'Customer', 'Supplier', 'JournalEntry'].map((ent) => (
              <button
                key={ent}
                type="button"
                className="filter-tab"
                aria-pressed={auditEntityFilter === ent}
                onClick={() => setAuditEntityFilter(ent)}
              >
                {ent}
              </button>
            ))}
          </div>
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
              {filteredLogs.map((log) => (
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
      <section className="erp-panel" aria-labelledby="sup-heading">
        <div className="erp-panel-header">
          <h2 id="sup-heading" className="erp-panel-title">
            Supplier Master ({suppliers.length})
          </h2>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="search"
              aria-label="Search suppliers"
              className="erp-input"
              style={{ minWidth: '230px' }}
              placeholder="Search code, name, or GSTIN..."
              value={supSearch}
              onChange={(e) => setSupSearch(e.target.value)}
            />
            <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => setShowAddSupModal(true)}>
              <Plus size={14} />
              Add Supplier
            </button>
          </div>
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
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {suppliers
                .filter((s) => {
                  const q = supSearch.trim().toLowerCase();
                  return (
                    !q ||
                    s.code.toLowerCase().includes(q) ||
                    s.name.toLowerCase().includes(q) ||
                    (s.gstin?.toLowerCase().includes(q) ?? false)
                  );
                })
                .map((s) => {
                  const openEditSup = () => {
                    setEditingSup(s);
                    setEsName(s.name);
                    setEsGstin(s.gstin ?? '');
                    setEsPhone(s.phone ?? '');
                    setEsEmail(s.email ?? '');
                    setEsDays(String(s.paymentDays));
                    setEsTally(s.tallyName ?? s.name);
                  };
                  return (
                    <tr key={s.id} className="clickable" onClick={openEditSup}>
                      <td className="mono">{s.code}</td>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td className="mono">{s.gstin ?? '—'}</td>
                      <td className="num">{s.paymentDays} d</td>
                      <td>{s.tallyName ?? s.name}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="erp-btn erp-btn-sm" onClick={openEditSup}>
                          <Edit2 size={12} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="erp-panel" aria-labelledby="items-heading">
        <div className="erp-panel-header">
          <h2 id="items-heading" className="erp-panel-title">
            Item Catalogue ({items.length})
          </h2>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="search"
              aria-label="Search items"
              className="erp-input"
              style={{ minWidth: '230px' }}
              placeholder="Search SKU, name, or HSN..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
            />
            <button type="button" className="erp-btn erp-btn-primary erp-btn-sm" onClick={() => setShowAddItemModal(true)}>
              <Plus size={14} />
              Add Item
            </button>
          </div>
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
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((it) => {
                  const q = itemSearch.trim().toLowerCase();
                  return (
                    !q ||
                    it.sku.toLowerCase().includes(q) ||
                    it.name.toLowerCase().includes(q) ||
                    (it.hsnCode?.toLowerCase().includes(q) ?? false)
                  );
                })
                .map((it) => {
                  const openEditIt = () => {
                    setEditingItem(it);
                    setEiName(it.name);
                    setEiHsn(it.hsnCode ?? '');
                    setEiGstBps(String(it.gstRateBps));
                  };
                  return (
                    <tr key={it.id} className="clickable" onClick={openEditIt}>
                      <td className="mono">{it.sku}</td>
                      <td style={{ fontWeight: 600 }}>{it.name}</td>
                      <td className="mono">{it.hsnCode ?? '—'}</td>
                      <td className="mono">{it.baseUnit}</td>
                      <td className="num">{(it.gstRateBps / 100).toFixed(2)}%</td>
                      <td>{it.trackBatch ? 'Yes' : 'No'}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="erp-btn erp-btn-sm" onClick={openEditIt}>
                          <Edit2 size={12} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      {showAddSupModal && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setShowAddSupModal(false)}>
          <div className="erp-modal" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Add New Supplier</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowAddSupModal(false)}>Close</button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!supCode || !supName) return;
                await onCreateSupplier({
                  code: supCode.trim(),
                  name: supName.trim(),
                  gstin: supGstin.trim() || undefined,
                  phone: supPhone.trim() || undefined,
                  email: supEmail.trim() || undefined,
                  paymentDays: Number(supDays) || 30,
                });
                setSupCode('');
                setSupName('');
                setSupGstin('');
                setSupPhone('');
                setSupEmail('');
                setShowAddSupModal(false);
              }}
            >
              <div className="erp-modal-body form-grid">
                <div className="field">
                  <label htmlFor="ms-code">Supplier Code</label>
                  <input id="ms-code" className="erp-input mono" value={supCode} onChange={(e) => setSupCode(e.target.value)} placeholder="SUP-003" required autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="ms-name">Legal Name</label>
                  <input id="ms-name" className="erp-input" value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="CareWell Medicals" required />
                </div>
                <div className="field">
                  <label htmlFor="ms-gstin">GSTIN</label>
                  <input id="ms-gstin" className="erp-input mono" value={supGstin} onChange={(e) => setSupGstin(e.target.value)} placeholder="27AABCC1234D1Z1" />
                </div>
                <div className="field">
                  <label htmlFor="ms-phone">Phone</label>
                  <input id="ms-phone" className="erp-input mono" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="ms-email">Email</label>
                  <input id="ms-email" type="email" className="erp-input" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="ms-days">Credit Days</label>
                  <input id="ms-days" type="number" className="erp-input mono" value={supDays} onChange={(e) => setSupDays(e.target.value)} />
                </div>
              </div>
              <div className="erp-modal-footer">
                <button type="button" className="erp-btn" onClick={() => setShowAddSupModal(false)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn-primary">Save Supplier</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingSup && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setEditingSup(null)}>
          <div className="erp-modal" style={{ maxWidth: '600px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <div>
                <h3 className="erp-panel-title">Edit Supplier</h3>
                <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>{editingSup.code}</div>
              </div>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingSup(null)}>Close</button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateSupplier(editingSup.id, {
                  name: esName.trim(),
                  gstin: esGstin.trim() || undefined,
                  phone: esPhone.trim() || undefined,
                  email: esEmail.trim() || undefined,
                  paymentDays: Number(esDays) || 30,
                  tallyName: esTally.trim() || undefined,
                });
                setEditingSup(null);
              }}
            >
              <div className="erp-modal-body form-grid">
                <div className="field">
                  <label htmlFor="es-name">Supplier Name</label>
                  <input id="es-name" className="erp-input" value={esName} onChange={(e) => setEsName(e.target.value)} required autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="es-gstin">GSTIN</label>
                  <input id="es-gstin" className="erp-input mono" value={esGstin} onChange={(e) => setEsGstin(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="es-phone">Phone</label>
                  <input id="es-phone" className="erp-input mono" value={esPhone} onChange={(e) => setEsPhone(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="es-email">Email</label>
                  <input id="es-email" type="email" className="erp-input" value={esEmail} onChange={(e) => setEsEmail(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="es-days">Credit Days</label>
                  <input id="es-days" type="number" className="erp-input mono" value={esDays} onChange={(e) => setEsDays(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="es-tally">Tally Ledger Name</label>
                  <input id="es-tally" className="erp-input" value={esTally} onChange={(e) => setEsTally(e.target.value)} />
                </div>
              </div>
              <div className="erp-modal-footer">
                <button type="button" className="erp-btn" onClick={() => setEditingSup(null)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn-primary">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddItemModal && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setShowAddItemModal(false)}>
          <div className="erp-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <h3 className="erp-panel-title">Add New Item</h3>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setShowAddItemModal(false)}>Close</button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!sku || !itemName) return;
                await onCreateItem({
                  sku: sku.trim(),
                  name: itemName.trim(),
                  hsnCode: hsnCode.trim() || undefined,
                  baseUnit: 'PCS',
                  gstRateBps: 1200,
                  trackBatch: true,
                });
                setSku('');
                setItemName('');
                setShowAddItemModal(false);
              }}
            >
              <div className="erp-modal-body form-grid">
                <div className="field">
                  <label htmlFor="mi-sku">SKU Code</label>
                  <input id="mi-sku" className="erp-input mono" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SURG-SYR-5ML" required autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="mi-name">Item Name</label>
                  <input id="mi-name" className="erp-input" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Disposable Syringe 5ml" required />
                </div>
                <div className="field">
                  <label htmlFor="mi-hsn">HSN Code</label>
                  <input id="mi-hsn" className="erp-input mono" value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
                </div>
              </div>
              <div className="erp-modal-footer">
                <button type="button" className="erp-btn" onClick={() => setShowAddItemModal(false)}>Cancel</button>
                <button type="submit" className="erp-btn erp-btn-primary">Save Item</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingItem && (
        <div className="erp-modal-backdrop" role="dialog" aria-modal="true" onClick={() => setEditingItem(null)}>
          <div className="erp-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="erp-modal-header">
              <div>
                <h3 className="erp-panel-title">Edit Item</h3>
                <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--ink-3)' }}>{editingItem.sku}</div>
              </div>
              <button type="button" className="erp-btn erp-btn-sm" onClick={() => setEditingItem(null)}>Close</button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onUpdateItem(editingItem.id, {
                  name: eiName.trim(),
                  hsnCode: eiHsn.trim() || undefined,
                  gstRateBps: Number(eiGstBps) || 1200,
                });
                setEditingItem(null);
              }}
            >
              <div className="erp-modal-body form-grid">
                <div className="field">
                  <label htmlFor="ei-name">Item Name</label>
                  <input id="ei-name" className="erp-input" value={eiName} onChange={(e) => setEiName(e.target.value)} required autoFocus />
                </div>
                <div className="field">
                  <label htmlFor="ei-hsn">HSN Code</label>
                  <input id="ei-hsn" className="erp-input mono" value={eiHsn} onChange={(e) => setEiHsn(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="ei-gst">GST Rate</label>
                  <select id="ei-gst" className="erp-select" value={eiGstBps} onChange={(e) => setEiGstBps(e.target.value)}>
                    <option value="500">5%</option>
                    <option value="1200">12%</option>
                    <option value="1800">18%</option>
                    <option value="2800">28%</option>
                  </select>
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
    </>
  );
}
