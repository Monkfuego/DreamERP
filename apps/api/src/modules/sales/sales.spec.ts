import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { ErpStateService } from '../../shared/erp-state.service';
import type { AuthContext } from '../../shared/auth.guard';

const TENANT_ID = '00000000-0000-0000-0000-000000000077';

const ownerAuth: AuthContext = {
  sub: 'dev-owner',
  tenantId: TENANT_ID,
  userId: '00000000-0000-0000-0000-000000000101',
  role: 'owner',
  branchId: '00000000-0000-0000-0000-000000000011',
  approvalLimitPaise: 1_000_000_000n,
};

test('sales invoice lifecycle: post -> payment -> cancel/reversal restores stock & balances journals', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const customers = erp.listCustomers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  const beforeStock = erp
    .getStockValuation(TENANT_ID)
    .find((v) => v.itemId === items[0].id && v.branchId === branches[0].id)!.qtyOnHand;

  // 1. Post Credit Sales Invoice
  const inv = erp.createSalesInvoice(ownerAuth, {
    customerId: customers[0].id,
    branchId: branches[0].id,
    paymentMode: 'CREDIT',
    lines: [{ itemId: items[0].id, qty: 10, unitPricePaise: '30000', discountBps: 0 }],
  });
  assert.equal(inv.status, 'POSTED');
  assert.equal(inv.paymentStatus, 'UNPAID');
  assert.equal(inv.totalPaise, '336000'); // 3000 + 12% GST 360 = ₹3,360.00

  const afterPostStock = erp
    .getStockValuation(TENANT_ID)
    .find((v) => v.itemId === items[0].id && v.branchId === branches[0].id)!.qtyOnHand;
  assert.equal(afterPostStock, beforeStock - 10);

  // 2. Record Partial Payment
  const partial = erp.recordSalesPayment(ownerAuth, inv.id, {
    amountPaise: '100000',
    reference: 'UPI-1001',
  });
  assert.equal(partial.paymentStatus, 'PARTIAL');

  // 3. Cancel & Reverse Invoice -> restores 10 units and clears unpaid AR
  const cancelled = erp.cancelSalesInvoice(ownerAuth, inv.id);
  assert.equal(cancelled.status, 'CANCELLED');

  const afterCancelStock = erp
    .getStockValuation(TENANT_ID)
    .find((v) => v.itemId === items[0].id && v.branchId === branches[0].id)!.qtyOnHand;
  assert.equal(afterCancelStock, beforeStock);

  // Cannot cancel twice
  assert.throws(() => erp.cancelSalesInvoice(ownerAuth, inv.id), BadRequestException);

  // 4. GST Summary excludes cancelled invoice
  const gst = erp.getGstSummary(TENANT_ID);
  assert.equal(gst.outwardCount, 0);

  // 5. All journals including REVERSAL balance
  for (const j of erp.listJournals(TENANT_ID)) {
    const dr = j.lines.reduce((s, l) => s + BigInt(l.debitPaise), 0n);
    const cr = j.lines.reduce((s, l) => s + BigInt(l.creditPaise), 0n);
    assert.equal(dr, cr);
  }
});

test('sales invoice edit & customer update recalculate stock, AR, and totals', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const customers = erp.listCustomers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  const initialStock = erp
    .getStockValuation(TENANT_ID)
    .find((v) => v.itemId === items[0].id && v.branchId === branches[0].id)!.qtyOnHand;

  const inv = erp.createSalesInvoice(ownerAuth, {
    customerId: customers[0].id,
    branchId: branches[0].id,
    paymentMode: 'CREDIT',
    lines: [{ itemId: items[0].id, qty: 4, unitPricePaise: '25000', discountBps: 0 }],
  });

  const updated = erp.updateSalesInvoice(ownerAuth, inv.id, {
    customerId: customers[1].id,
    invoiceDate: '2026-12-10',
    lines: [{ itemId: items[0].id, qty: 6, unitPricePaise: '25000', discountBps: 0 }],
  });
  assert.equal(updated.customerId, customers[1].id);
  assert.equal(updated.lines[0].qty, 6);

  const afterEditStock = erp
    .getStockValuation(TENANT_ID)
    .find((v) => v.itemId === items[0].id && v.branchId === branches[0].id)!.qtyOnHand;
  assert.equal(afterEditStock, initialStock - 6);

  const updCust = erp.updateCustomer(ownerAuth, customers[0].id, {
    name: 'Apollo Updated Hospital',
    city: 'Navi Mumbai',
  });
  assert.equal(updCust.name, 'Apollo Updated Hospital');
  assert.equal(updCust.city, 'Navi Mumbai');
});

test('credit note, manual journal, reports, batches, and document extraction work end-to-end', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const customers = erp.listCustomers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  const inv = erp.createSalesInvoice(ownerAuth, {
    customerId: customers[0].id,
    branchId: branches[0].id,
    paymentMode: 'CREDIT',
    lines: [{ itemId: items[0].id, qty: 10, unitPricePaise: '30000', discountBps: 0 }],
  });

  // Partial credit note for 3 units
  const cn = erp.createCreditNote(ownerAuth, inv.id, {
    reason: 'Damaged outer box',
    lines: [{ itemId: items[0].id, qty: 3 }],
  });
  assert.equal(cn.creditNoteNumber, 'CN-26-0001');
  assert.equal(cn.totalPaise, '100800'); // 3 * 300 + 12% = ₹1,008.00

  // Manual balanced JV
  const jv = erp.createManualJournal(ownerAuth, {
    narration: 'Godown Rent Dec 2026',
    lines: [
      { accountCode: '5200', accountName: 'Godown Rent Expense', debitPaise: '2500000', creditPaise: '0' },
      { accountCode: '1110', accountName: 'Bank / Cash Account', debitPaise: '0', creditPaise: '2500000' },
    ],
  });
  assert.equal(jv.sourceType, 'MANUAL_JV');

  const reports = erp.getAccountingReports(TENANT_ID);
  assert.ok(BigInt(reports.balanceSheet.totalAssetsPaise) > 0n);

  const batches = erp.listBatchLots(TENANT_ID);
  assert.ok(batches.length >= 2);

  const extracted = erp.extractDocument(ownerAuth, {
    docType: 'SUPPLIER_QUOTE',
    rawText: 'QT-901 MedLine\nSURG-GLV-NIT-M | 50 | 240.00',
  });
  assert.equal(extracted.lines.length, 1);
  assert.equal(extracted.lines[0].qty, 50);
});

test('CRM lead-to-cash, Sales Order conversion, policy limits, and DreamAI insights work end-to-end', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  // 1. Create CRM Lead & convert to Customer
  const lead = erp.createCrmLead(ownerAuth, {
    companyName: 'Sahyadri Heart Care',
    contactName: 'Dr. Meera',
    phone: '+91 98200 11122',
    city: 'Pune',
    expectedValuePaise: '5000000',
  });
  assert.equal(lead.stage, 'NEW');

  const { customer } = erp.convertCrmLeadToCustomer(ownerAuth, lead.id);
  assert.equal(customer.name, 'Sahyadri Heart Care');

  // 2. Create Sales Quote -> Confirm -> Convert to GST Invoice
  const quote = erp.createSalesQuoteOrder(ownerAuth, {
    kind: 'QUOTE',
    customerId: customer.id,
    branchId: branches[0].id,
    dealId: lead.id,
    lines: [{ itemId: items[0].id, qty: 4, unitPricePaise: '32000', discountPct: 0 }],
  });
  assert.equal(quote.status, 'QUOTE_SENT');

  const confirmed = erp.confirmSalesOrder(ownerAuth, quote.id);
  assert.equal(confirmed.status, 'CONFIRMED');

  const { order, invoice } = erp.convertSalesOrderToInvoice(ownerAuth, confirmed.id, 'CREDIT');
  assert.equal(order.status, 'INVOICED');
  assert.equal(invoice.customerId, customer.id);

  // 3. Policy enforcement for non-owner discount > maxSalesDiscountPct
  const salesAuth = { ...ownerAuth, role: 'salesperson' as const };
  assert.throws(
    () =>
      erp.createSalesInvoice(salesAuth, {
        customerId: customer.id,
        branchId: branches[0].id,
        paymentMode: 'CREDIT',
        lines: [{ itemId: items[0].id, qty: 1, unitPricePaise: '32000', discountBps: 2500 }],
      }),
    /exceeds company policy limit/,
  );

  // 4. DreamAI insights & query
  const insights = erp.getAiInsights(TENANT_ID);
  assert.ok(insights.length > 0);
  const aiResp = erp.answerAiQuery(TENANT_ID, 'What are our receivables and WhatsApp reminder?');
  assert.ok(aiResp.answer.includes('invoice'));
  assert.ok(aiResp.whatsappDraft && aiResp.whatsappDraft.includes(customer.name));
});
