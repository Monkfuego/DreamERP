import type { AllocationMethod } from '@dream-erp/api-contracts';

export interface GrnLineBasis {
  lineId: string;
  itemId: string;
  quantity: number;
  baseValuePaise: bigint;
  weightGrams?: number;
  volumeCm3?: number;
  manualSharePaise?: bigint;
}

export interface AllocatedLineCost {
  lineId: string;
  itemId: string;
  allocatedChargePaise: bigint;
  newUnitCostPaise: bigint;
}

/**
 * Deterministic consignment-level landed-cost allocator.
 * Remainder paise from integer division is assigned to the largest-basis line
 * so sum(allocatedChargePaise) === totalChargePaise exactly.
 */
export function allocateLandedCost(
  lines: GrnLineBasis[],
  totalChargePaise: bigint,
  method: AllocationMethod,
): AllocatedLineCost[] {
  if (lines.length === 0) {
    throw new Error('Cannot allocate landed cost across zero lines.');
  }

  if (method === 'MANUAL') {
    const manualTotal = lines.reduce((sum, l) => sum + (l.manualSharePaise ?? 0n), 0n);
    if (manualTotal !== totalChargePaise) {
      throw new Error('Manual allocation shares must sum to total charge.');
    }
    return lines.map((l) => {
      const charge = l.manualSharePaise ?? 0n;
      const qty = BigInt(Math.max(1, Math.round(l.quantity)));
      return {
        lineId: l.lineId,
        itemId: l.itemId,
        allocatedChargePaise: charge,
        newUnitCostPaise: (l.baseValuePaise + charge) / qty,
      };
    });
  }

  const weights = lines.map((l) => {
    switch (method) {
      case 'VALUE':
        return l.baseValuePaise;
      case 'QUANTITY':
        return BigInt(Math.max(0, Math.round(l.quantity * 1000)));
      case 'WEIGHT':
        return BigInt(Math.max(0, Math.round((l.weightGrams ?? 0) * l.quantity)));
      case 'VOLUME':
        return BigInt(Math.max(0, Math.round((l.volumeCm3 ?? 0) * l.quantity)));
    }
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0n);
  if (totalWeight === 0n) {
    throw new Error(`Total allocation basis for method ${method} is zero.`);
  }

  const shares = weights.map((w) => (totalChargePaise * w) / totalWeight);
  const allocatedSum = shares.reduce((a, b) => a + b, 0n);
  const remainder = totalChargePaise - allocatedSum;

  if (remainder !== 0n) {
    let maxIdx = 0;
    for (let i = 1; i < weights.length; i++) {
      if (weights[i] > weights[maxIdx]) maxIdx = i;
    }
    shares[maxIdx] += remainder;
  }

  return lines.map((l, idx) => {
    const charge = shares[idx];
    const qty = BigInt(Math.max(1, Math.round(l.quantity)));
    return {
      lineId: l.lineId,
      itemId: l.itemId,
      allocatedChargePaise: charge,
      newUnitCostPaise: (l.baseValuePaise + charge) / qty,
    };
  });
}
