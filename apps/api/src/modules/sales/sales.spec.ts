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

test('Unified Ops Desk, Operating Expenses, Purchase Returns, Dispatch POD, and Profitability work end-to-end', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const suppliers = erp.listSuppliers(TENANT_ID);
  const customers = erp.listCustomers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  // 1. Operating Expense
  const exp = erp.createOperatingExpense(ownerAuth, {
    category: 'ELECTRICITY',
    branchId: branches[0].id,
    costCentre: 'MUM-HQ',
    vendorOrPayee: 'Adani Electricity Mumbai',
    amountPaise: '450000',
    gstPaise: '0',
    paymentMode: 'BANK',
  });
  assert.equal(exp.voucherNumber, 'EXP-26-0002');

  // 2. Purchase Return (Debit Note)
  const pr = erp.createPurchaseReturn(ownerAuth, {
    supplierId: suppliers[0].id,
    branchId: branches[0].id,
    itemId: items[0].id,
    qty: 2,
    unitCostPaise: '24000',
    reason: 'BREAKAGE',
  });
  assert.equal(pr.debitNoteNumber, 'DN-26-0001');

  // 3. Sales Invoice -> Dispatch Challan -> POD Delivered
  const inv = erp.createSalesInvoice(ownerAuth, {
    customerId: customers[0].id,
    branchId: branches[0].id,
    paymentMode: 'CREDIT',
    lines: [{ itemId: items[0].id, qty: 5, unitPricePaise: '32000', discountBps: 0 }],
  });
  const dc = erp.createDispatchChallan(ownerAuth, {
    salesInvoiceId: inv.id,
    carrierName: 'BlueDart Surface',
    trackingNumber: 'BD-994120',
    ewayBillNumber: 'EWB-27119044',
  });
  assert.equal(dc.status, 'DISPATCHED');
  const delivered = erp.markChallanDelivered(ownerAuth, dc.id, 'Received by Stores');
  assert.equal(delivered.status, 'DELIVERED');

  // 4. Unified Ops Desk & Profitability
  const desk = erp.getUnifiedOperationsDesk(TENANT_ID);
  assert.ok(desk.length > 0);
  const prof = erp.getProfitabilityReport(TENANT_ID);
  assert.ok(prof.skuProfitability.length > 0);
  assert.ok(prof.customerProfitability.length > 0);
});

test('Forecast Analytics, EOQ/ABC models, Business Targets, and Human-Editable AI Agent Runs work end-to-end', () => {
  const erp = new ErpStateService();

  // 1. Update Business Targets
  const targets = erp.updateBusinessTargets(ownerAuth, {
    monthlyRevenueTargetPaise: '40000000',
    grossMarginTargetPct: 24,
  });
  assert.equal(targets.monthlyRevenueTargetPaise, '40000000');

  // 2. Predictive Forecast + EOQ + ABC
  const forecast = erp.getForecastAnalytics(TENANT_ID);
  assert.equal(forecast.series.length, 7);
  assert.ok(forecast.inventoryForecast.length > 0);
  assert.ok(forecast.inventoryForecast[0].recommendedEoqQty >= 10);
  assert.ok(forecast.recommendations.length > 0);

  // 3. Stateful, Counted, Human-Editable AI Agent Run
  const run = erp.proposeAiAction(ownerAuth, 'Add lead Apollo Navi Mumbai 150000', false);
  assert.equal(run.status, 'PROPOSED');
  assert.equal(run.actorType, 'DREAM_AI');

  const edited = erp.updateAiRunPayload(ownerAuth, run.id, {
    companyName: 'Apollo Navi Mumbai Super Specialty',
    expectedInr: 175000,
  });
  assert.equal(edited.actorType, 'HUMAN_EDITED');

  const executed = erp.executeAiRun(ownerAuth, run.id);
  assert.equal(executed.status, 'EXECUTED');
  assert.ok(executed.resultRef && executed.resultRef.startsWith('DEAL-'));

  const stats = erp.getAiRunStats(TENANT_ID);
  assert.equal(stats.totalRuns, 1);
  assert.equal(stats.executedCount, 1);
  assert.equal(stats.humanEditedCount, 1);

  // 4. AI Reorder PO execution (quote auto-approved -> PO created)
  const reorderRun = erp.proposeAiAction(ownerAuth, 'Reorder 40 Nitrile Gloves', true);
  assert.equal(reorderRun.status, 'EXECUTED');
  assert.ok(reorderRun.resultRef && reorderRun.resultRef.startsWith('PO-'));
});

test('Product Images (max 3), Customer Price History, Pinboard Notes, and Notifications work end-to-end', () => {
  const erp = new ErpStateService();
  const branches = erp.listBranches(TENANT_ID);
  const customers = erp.listCustomers(TENANT_ID);
  const items = erp.listItems(TENANT_ID);

  // 1. Product multi-image (capped at 3)
  const updatedItem = erp.updateItem(ownerAuth, items[0].id, {
    imageUrls: ['https://img/1.png', 'https://img/2.png', 'https://img/3.png', 'https://img/4.png'],
  });
  assert.equal(updatedItem.imageUrls?.length, 3);

  // 2. Customer historical price lookup
  const inv = erp.createSalesInvoice(ownerAuth, {
    customerId: customers[0].id,
    branchId: branches[0].id,
    paymentMode: 'CREDIT',
    lines: [{ itemId: items[0].id, qty: 2, unitPricePaise: '31500', discountBps: 0 }],
  });
  const ph = erp.getCustomerItemPriceHistory(TENANT_ID, customers[0].id, items[0].id);
  assert.equal(ph.lastRatePaise, '31500');
  assert.equal(ph.lastInvoiceNumber, inv.invoiceNumber);

  // 3. Business Pinboard CRUD + AI awareness
  const note = erp.createPinboardNote(ownerAuth, {
    title: 'Call Apollo Procurement',
    body: 'Offer 3% scheme on 100 boxes',
    tag: 'DEAL',
    color: 'purple',
  });
  assert.equal(note.tag, 'DEAL');
  const moved = erp.updatePinboardNote(ownerAuth, note.id, { x: 180, y: 220 });
  assert.equal(moved.x, 180);

  const aiPin = erp.answerAiQuery(TENANT_ID, 'Summarize my pinboard notes');
  assert.ok(aiPin.answer.includes('Call Apollo Procurement'));

  // 4. Smart Notifications
  const notifs = erp.listNotifications(TENANT_ID);
  assert.ok(notifs.length > 0);
});
