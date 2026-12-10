import { useState } from 'react';
import type {
  AllocateLandedCostRequest,
  AllocationMethod,
  ChargeType,
  GoodsReceiptDto,
  LandedCostAllocationDto,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface LandedCostViewProps {
  grns: GoodsReceiptDto[];
  allocations: LandedCostAllocationDto[];
  onAllocate: (req: AllocateLandedCostRequest) => Promise<void>;
}

export function LandedCostView({ grns, allocations, onAllocate }: LandedCostViewProps) {
  const postedGrns = grns.filter((g) => g.status === 'POSTED');
  const [grnId, setGrnId] = useState(postedGrns[0]?.id ?? '');
  const [method, setMethod] = useState<AllocationMethod>('VALUE');
  const [chargeType, setChargeType] = useState<ChargeType>('FREIGHT');
  const [amountRs, setAmountRs] = useState('1500');
  const [isItcEligible, setIsItcEligible] = useState(false);
  const [description, setDescription] = useState('Inbound transport & unloading');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetGrnId = grnId || postedGrns[0]?.id;
    if (!targetGrnId) return;
    setSubmitting(true);
    try {
      await onAllocate({
        grnId: targetGrnId,
        allocationMethod: method,
        charges: [
          {
            chargeType,
            amountPaise: paiseFromRupeesInput(amountRs),
            isItcEligible,
            description,
          },
        ],
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <section className="erp-panel" aria-labelledby="lc-form-heading">
        <div className="erp-panel-header">
          <h2 id="lc-form-heading" className="erp-panel-title">
            Allocate Consignment Landed Costs (Freight, Duty, Insurance, Handling)
          </h2>
        </div>
        <form className="erp-panel-body" onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="lc-grn">Posted Goods Receipt (GRN)</label>
              <select
                id="lc-grn"
                className="erp-select"
                value={grnId || postedGrns[0]?.id || ''}
                onChange={(e) => setGrnId(e.target.value)}
              >
                {postedGrns.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.grnNumber} ({g.poNumber}) — Base {formatInr(g.totalBasePaise)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="lc-method">Allocation Basis</label>
              <select
                id="lc-method"
                className="erp-select"
                value={method}
                onChange={(e) => setMethod(e.target.value as AllocationMethod)}
              >
                <option value="VALUE">By Line Value</option>
                <option value="QUANTITY">By Quantity</option>
                <option value="WEIGHT">By Weight (grams)</option>
                <option value="VOLUME">By Volume (cm³)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="lc-type">Charge Type</label>
              <select
                id="lc-type"
                className="erp-select"
                value={chargeType}
                onChange={(e) => setChargeType(e.target.value as ChargeType)}
              >
                <option value="FREIGHT">Inbound Freight</option>
                <option value="INSURANCE">Transit Insurance</option>
                <option value="LOADING_HANDLING">Loading & Handling</option>
                <option value="DUTY">Customs / Non-Creditable Duty</option>
                <option value="OTHER_NON_CREDITABLE">Other Charges</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="lc-amount">Charge Amount (₹)</label>
              <input
                id="lc-amount"
                type="number"
                step="0.01"
                min={0.01}
                className="erp-input mono"
                value={amountRs}
                onChange={(e) => setAmountRs(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="lc-desc">Narration / Transporter</label>
              <input
                id="lc-desc"
                className="erp-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isItcEligible}
                  onChange={(e) => setIsItcEligible(e.target.checked)}
                />
                <span>Recoverable GST ITC (Exclude from Stock Cost)</span>
              </label>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="erp-btn erp-btn-primary"
              disabled={submitting || postedGrns.length === 0}
            >
              {submitting ? 'Allocating...' : 'Post Landed Cost & Update Stock Valuation'}
            </button>
          </div>
        </form>
      </section>

      <section className="erp-panel" aria-labelledby="lc-history-heading">
        <div className="erp-panel-header">
          <h2 id="lc-history-heading" className="erp-panel-title">
            Posted Landed-Cost Allocations ({allocations.length})
          </h2>
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table">
            <thead>
              <tr>
                <th>GRN #</th>
                <th>Method</th>
                <th className="num">Total Charges</th>
                <th className="num">Capitalized to Stock</th>
                <th className="num">Recoverable ITC</th>
                <th>Line Breakdown</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((a) => (
                <tr key={a.id}>
                  <td className="mono">{a.grnNumber}</td>
                  <td className="mono">{a.allocationMethod}</td>
                  <td className="num">{formatInr(a.totalChargesPaise)}</td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {formatInr(a.stockCapitalizedPaise)}
                  </td>
                  <td className="num">{formatInr(a.itcEligiblePaise)}</td>
                  <td style={{ fontSize: '0.75rem' }}>
                    {a.lineAllocations
                      .map(
                        (la) =>
                          `${la.itemName}: +${formatInr(la.allocatedChargePaise)} → ${formatInr(la.newUnitCostPaise)}/unit`,
                      )
                      .join(' · ')}
                  </td>
                  <td>
                    <StatusStamp status={a.status} />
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
