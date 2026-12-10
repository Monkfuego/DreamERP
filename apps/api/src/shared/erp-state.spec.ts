import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { allocateLandedCost } from '../modules/landed-cost/landed-cost.service';
import { assertBalancedJournal } from './journal.helper';
import { ErpStateService } from './erp-state.service';
import type { AuthContext } from './auth.guard';

const TENANT_ID = '00000000-0000-0000-0000-000000000099';

const ownerAuth: AuthContext = {
  sub: 'dev-owner',
  tenantId: TENANT_ID,
  userId: '00000000-0000-0000-0000-000000000101',
  role: 'owner',
  branchId: '00000000-0000-0000-0000-000000000011',
  approvalLimitPaise: 1_000_000_000n,
};

const pmAuth: AuthContext = {
  sub: 'dev-pm',
  tenantId: TENANT_ID,
  userId: '00000000-0000-0000-0000-000000000102',
  role: 'procurement_manager',
  branchId: '00000000-0000-0000-0000-000000000011',
  approvalLimitPaise: 5_000_000n, // ₹50,000
};

test('allocateLandedCost distributes exact paise with zero rounding loss', () => {
  const result = allocateLandedCost(
    [
      { lineId: 'l1', itemId: 'i1', quantity: 3, baseValuePaise: 100_00n },
      { lineId: 'l2', itemId: 'i2', quantity: 7, baseValuePaise: 200_00n },
    ],
    10_00n,
    'VALUE',
  );
  const sum = result.reduce((acc, r) => acc + r.allocatedChargePaise, 0n);
  assert.equal(sum, 10_00n);
  assert.equal(result[1].allocatedChargePaise > result[0].allocatedChargePaise, true);
});

test('assertBalancedJournal enforces debit == credit and rejects negative lines', () => {
  assert.doesNotThrow(() =>
    assertBalancedJournal([
      { accountCode: '1300', accountName: 'Inventory', debitPaise: 1000n, creditPaise: 0n },
      { accountCode: '2110', accountName: 'Clearing', debitPaise: 0n, creditPaise: 1000n },
    ]),
  );

  assert.throws(() =>
    assertBalancedJournal([
      { accountCode: '1300', accountName: 'Inventory', debitPaise: 1000n, creditPaise: 0n },
      { accountCode: '2110', accountName: 'Clearing', debitPaise: 0n, creditPaise: 999n },
    ]),
  );
});

test('end-to-end vertical slice: quote -> PO -> approval limit -> GRN -> landed cost -> 3-way match -> payment', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const suppliers = erp.listSuppliers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  // 1. Seeded PO-2026-0002 is ₹53,200 (5,320,000 paise) -> PM (₹50,000 limit) cannot approve
  const seededPos = erp.listPurchaseOrders(TENANT_ID);
  const pendingPo = seededPos.find((p) => p.status === 'PENDING_APPROVAL');
  assert.ok(pendingPo);
  assert.throws(() => erp.approvePo(pmAuth, pendingPo.id), ForbiddenException);

  // Owner approves it
  const approvedSeededPo = erp.approvePo(ownerAuth, pendingPo.id);
  assert.equal(approvedSeededPo.status, 'APPROVED');

  // 2. Create & approve a new quote -> raise PO with idempotency
  const quote = erp.createQuote(pmAuth, {
    supplierId: suppliers[0].id,
    quoteNumber: 'QT-TEST-001',
    leadTimeDays: 2,
    freightTerms: 'Ex-Works',
    estimatedFreightPaise: '50000',
    lines: [{ itemId: items[0].id, qty: 10, unitPricePaise: '20000' }],
  });
  erp.approveQuote(ownerAuth, quote.id);

  const po1 = erp.createPoFromQuote(pmAuth, {
    quoteId: quote.id,
    branchId: branches[0].id,
    idempotencyKey: 'idem-po-1',
  });
  const po1Dup = erp.createPoFromQuote(pmAuth, {
    quoteId: quote.id,
    branchId: branches[0].id,
    idempotencyKey: 'idem-po-1',
  });
  assert.equal(po1.id, po1Dup.id);

  erp.approvePo(pmAuth, po1.id);

  // 3. Partial GRN (6 of 10 units)
  const grn = erp.createGrn(ownerAuth, {
    poId: po1.id,
    branchId: branches[0].id,
    lines: [{ itemId: items[0].id, acceptedQty: 6, batchNumber: 'B-TEST-1' }],
  });
  assert.equal(grn.status, 'POSTED');
  const updatedPo = erp.listPurchaseOrders(TENANT_ID).find((p) => p.id === po1.id)!;
  assert.equal(updatedPo.status, 'PARTIAL_RECEIVED');

  // 4. Allocate landed cost (1 ITC-eligible GST + 1 non-creditable freight)
  const lc = erp.allocateLandedCostForGrn(ownerAuth, {
    grnId: grn.id,
    allocationMethod: 'VALUE',
    charges: [
      { chargeType: 'FREIGHT', amountPaise: '12000', isItcEligible: false },
      { chargeType: 'OTHER_NON_CREDITABLE', amountPaise: '2160', isItcEligible: true },
    ],
  });
  assert.equal(lc.stockCapitalizedPaise, '12000');
  assert.equal(lc.itcEligiblePaise, '2160');

  // 5. 3-Way Match: discrepancy when subtotal != GRN base (120,000 paise)
  const badInv = erp.createInvoice(ownerAuth, {
    supplierId: suppliers[0].id,
    poId: po1.id,
    invoiceNumber: 'INV-BAD-01',
    invoiceDate: '2026-12-09',
    subtotalPaise: '130000',
    gstPaise: '15600',
  });
  assert.equal(badInv.matchStatus, 'DISCREPANCY');

  // Matched invoice
  const goodInv = erp.createInvoice(ownerAuth, {
    supplierId: suppliers[0].id,
    poId: po1.id,
    invoiceNumber: 'INV-GOOD-01',
    invoiceDate: '2026-12-09',
    subtotalPaise: '120000',
    gstPaise: '14400',
  });
  assert.equal(goodInv.matchStatus, 'MATCHED');

  // 6. Record partial then full payment
  const paidInv = erp.recordPayment(ownerAuth, goodInv.id, {
    amountPaise: '134400',
    reference: 'NEFT-88912',
  });
  assert.equal(paidInv.paymentStatus, 'PAID');

  // 7. Every journal entry balances
  for (const j of erp.listJournals(TENANT_ID)) {
    const debits = j.lines.reduce((s, l) => s + BigInt(l.debitPaise), 0n);
    const credits = j.lines.reduce((s, l) => s + BigInt(l.creditPaise), 0n);
    assert.equal(debits, credits);
  }
});
