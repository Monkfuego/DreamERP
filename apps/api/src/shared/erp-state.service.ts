import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type {
  AccountingReportsDto,
  AiActionRunDto,
  AiActionStatsDto,
  AiActionType,
  AiInsightDto,
  AiQueryResponseDto,
  AllocateLandedCostRequest,
  AuditLogDto,
  BatchLotDto,
  BranchDto,
  BusinessTargetDto,
  CreateCrmLeadDealRequest,
  CreateDispatchChallanRequest,
  CreateGrnRequest,
  CreateIamUserRequest,
  CreateInvoiceRequest,
  CreateManualJournalRequest,
  CreateOperatingExpenseRequest,
  CreatePinboardNoteRequest,
  CreatePoFromQuoteRequest,
  CreatePurchaseReturnRequest,
  CreateQuoteRequest,
  CreateSalesInvoiceRequest,
  CreateSalesQuoteOrderRequest,
  CreditNoteDto,
  CreditNoteRequest,
  CrmLeadDealDto,
  CustomerDto,
  CustomerItemPriceHistoryDto,
  DispatchChallanDto,
  DocumentExtractionRequest,
  DocumentExtractionResultDto,
  ErpPolicySettingsDto,
  ForecastAnalyticsDto,
  GoodsReceiptDto,
  GstSummaryDto,
  IamUserDto,
  InventoryForecastRowDto,
  ItemDto,
  JournalEntryDto,
  LandedCostAllocationDto,
  MlRecommendationDto,
  NotificationItemDto,
  OperatingExpenseDto,
  OwnerDashboardDto,
  PinboardNoteDto,
  ProfitabilityReportDto,
  PurchaseOrderDto,
  PurchaseReturnDto,
  QuickStockMovementRequest,
  RecordPaymentRequest,
  SalesInvoiceDto,
  SalesQuoteOrderDto,
  StockMovementDto,
  StockValuationRowDto,
  SupplierDto,
  SupplierInvoiceDto,
  SupplierQuoteDto,
  SyncBatchResponse,
  SyncMutation,
  TransactionTimelineItemDto,
  TransferStockRequest,
  UnifiedOpsItemDto,
  UpdateCrmLeadDealStageRequest,
  UpdateCustomerRequest,
  UpdateIamUserRequest,
  UpdateItemRequest,
  UpdatePinboardNoteRequest,
  UpdateSalesInvoiceRequest,
  UpdateSupplierRequest,
  UserRole,
} from '@dream-erp/api-contracts';
import { allocateLandedCost } from '../modules/landed-cost/landed-cost.service';
import { assertBalancedJournal, type JournalLineInput } from './journal.helper';
import type { AuthContext } from './auth.guard';

interface TenantStore {
  tenantName: string;
  branches: BranchDto[];
  users: IamUserDto[];
  suppliers: SupplierDto[];
  customers: CustomerDto[];
  items: ItemDto[];
  quotes: SupplierQuoteDto[];
  purchaseOrders: PurchaseOrderDto[];
  goodsReceipts: GoodsReceiptDto[];
  stockMovements: StockMovementDto[];
  landedCosts: LandedCostAllocationDto[];
  invoices: SupplierInvoiceDto[];
  salesInvoices: SalesInvoiceDto[];
  creditNotes: CreditNoteDto[];
  batchLots: BatchLotDto[];
  crmLeads: CrmLeadDealDto[];
  salesQuotesOrders: SalesQuoteOrderDto[];
  operatingExpenses: OperatingExpenseDto[];
  purchaseReturns: PurchaseReturnDto[];
  dispatchChallans: DispatchChallanDto[];
  policySettings: ErpPolicySettingsDto;
  businessTargets: BusinessTargetDto;
  aiRuns: AiActionRunDto[];
  pinboardNotes: PinboardNoteDto[];
  journals: JournalEntryDto[];
  auditLogs: AuditLogDto[];
  idempotencyCache: Map<string, unknown>;
  counters: { po: number; grn: number; jv: number; inv: number; crm: number; so: number; exp: number; pr: number; dc: number; ai: number };
}

@Injectable()
export class ErpStateService {
  private readonly stores = new Map<string, TenantStore>();
  private readonly snapshotPath: string | null;

  constructor() {
    const isTestRun =
      process.env.NODE_ENV === 'test' ||
      process.argv.some((a) => a.endsWith('.spec.js') || a.includes('--test'));
    this.snapshotPath = isTestRun
      ? null
      : join(process.cwd(), 'data', 'erp-state.json');
    this.hydrateFromDisk();
  }

  private hydrateFromDisk() {
    if (!this.snapshotPath || !existsSync(this.snapshotPath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.snapshotPath, 'utf8')) as Record<
        string,
        Omit<TenantStore, 'idempotencyCache'> & { idempotencyEntries?: Array<[string, unknown]> }
      >;
      const seed = this.createSeedStore();
      for (const [tenantId, data] of Object.entries(raw)) {
        const { idempotencyEntries, ...rest } = data;
        this.stores.set(tenantId, {
          ...seed,
          ...rest,
          crmLeads: rest.crmLeads ?? seed.crmLeads,
          salesQuotesOrders: rest.salesQuotesOrders ?? seed.salesQuotesOrders,
          operatingExpenses: rest.operatingExpenses ?? seed.operatingExpenses,
          purchaseReturns: rest.purchaseReturns ?? seed.purchaseReturns,
          dispatchChallans: rest.dispatchChallans ?? seed.dispatchChallans,
          policySettings: rest.policySettings ?? seed.policySettings,
          businessTargets: rest.businessTargets ?? seed.businessTargets,
          aiRuns: rest.aiRuns ?? seed.aiRuns,
          pinboardNotes: rest.pinboardNotes ?? seed.pinboardNotes,
          counters: { ...seed.counters, ...(rest.counters ?? {}) },
          idempotencyCache: new Map(idempotencyEntries ?? []),
        });
      }
    } catch {
      // Fall back to clean seed store if snapshot is corrupted
    }
  }

  private persistToDisk() {
    if (!this.snapshotPath) return;
    try {
      mkdirSync(dirname(this.snapshotPath), { recursive: true });
      const serializable: Record<string, unknown> = {};
      for (const [tenantId, store] of this.stores.entries()) {
        const { idempotencyCache, ...rest } = store;
        serializable[tenantId] = {
          ...rest,
          idempotencyEntries: Array.from(idempotencyCache.entries()),
        };
      }
      writeFileSync(this.snapshotPath, JSON.stringify(serializable, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private getStore(tenantId: string): TenantStore {
    let store = this.stores.get(tenantId);
    if (!store) {
      store = this.createSeedStore();
      this.stores.set(tenantId, store);
      this.persistToDisk();
    }
    return store;
  }

  private recordAudit(
    store: TenantStore,
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    reason?: string,
  ): void {
    store.auditLogs.unshift({
      id: randomUUID(),
      actorId,
      action,
      entityType,
      entityId,
      reason,
      createdAt: new Date().toISOString(),
    });
    this.persistToDisk();
  }

  private postJournal(
    store: TenantStore,
    sourceType: string,
    sourceId: string,
    narration: string,
    lines: JournalLineInput[],
  ): JournalEntryDto {
    assertBalancedJournal(lines);
    store.counters.jv += 1;
    const entry: JournalEntryDto = {
      id: randomUUID(),
      entryNumber: `JV-2026-${String(store.counters.jv).padStart(4, '0')}`,
      postingDate: new Date().toISOString().slice(0, 10),
      sourceType,
      sourceId,
      narration,
      lines: lines.map((l) => ({
        id: randomUUID(),
        accountCode: l.accountCode,
        accountName: l.accountName,
        debitPaise: l.debitPaise.toString(),
        creditPaise: l.creditPaise.toString(),
      })),
      createdAt: new Date().toISOString(),
    };
    store.journals.unshift(entry);
    return entry;
  }

  // =========================================================================
  // MASTERS
  // =========================================================================

  listBranches(tenantId: string): BranchDto[] {
    return this.getStore(tenantId).branches;
  }

  listSuppliers(tenantId: string): SupplierDto[] {
    return this.getStore(tenantId).suppliers;
  }

  createSupplier(auth: AuthContext, input: Omit<SupplierDto, 'id'>): SupplierDto {
    const store = this.getStore(auth.tenantId);
    const created: SupplierDto = { id: randomUUID(), ...input };
    store.suppliers.push(created);
    this.recordAudit(store, auth.userId, 'SUPPLIER_CREATED', 'Supplier', created.id);
    return created;
  }

  updateSupplier(
    auth: AuthContext,
    supplierId: string,
    input: UpdateSupplierRequest,
  ): SupplierDto {
    const store = this.getStore(auth.tenantId);
    const sup = store.suppliers.find((s) => s.id === supplierId);
    if (!sup) throw new NotFoundException('Supplier not found');
    if (input.name !== undefined) sup.name = input.name;
    if (input.gstin !== undefined) sup.gstin = input.gstin || undefined;
    if (input.phone !== undefined) sup.phone = input.phone || undefined;
    if (input.email !== undefined) sup.email = input.email || undefined;
    if (input.paymentDays !== undefined) sup.paymentDays = input.paymentDays;
    if (input.tallyName !== undefined) sup.tallyName = input.tallyName || undefined;
    this.recordAudit(store, auth.userId, 'SUPPLIER_UPDATED', 'Supplier', sup.id, sup.name);
    return sup;
  }

  listItems(tenantId: string): ItemDto[] {
    return this.getStore(tenantId).items;
  }

  createItem(auth: AuthContext, input: Omit<ItemDto, 'id'>): ItemDto {
    const store = this.getStore(auth.tenantId);
    const created: ItemDto = { id: randomUUID(), ...input };
    store.items.push(created);
    this.recordAudit(store, auth.userId, 'ITEM_CREATED', 'Item', created.id);
    return created;
  }

  updateItem(auth: AuthContext, itemId: string, input: UpdateItemRequest): ItemDto {
    const store = this.getStore(auth.tenantId);
    const item = store.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Item not found');
    if (input.sku !== undefined) item.sku = input.sku;
    if (input.name !== undefined) item.name = input.name;
    if (input.hsnCode !== undefined) item.hsnCode = input.hsnCode || undefined;
    if (input.baseUnit !== undefined) item.baseUnit = input.baseUnit;
    if (input.gstRateBps !== undefined) item.gstRateBps = input.gstRateBps;
    if (input.sellingPricePaise !== undefined) item.sellingPricePaise = input.sellingPricePaise;
    if (input.mrpPaise !== undefined) item.mrpPaise = input.mrpPaise;
    if (input.trackBatch !== undefined) item.trackBatch = input.trackBatch;
    if (input.tallyName !== undefined) item.tallyName = input.tallyName || undefined;
    if (input.imageUrls !== undefined) item.imageUrls = input.imageUrls.filter(Boolean).slice(0, 3);
    this.recordAudit(store, auth.userId, 'ITEM_UPDATED', 'Item', item.id, item.sku);
    this.persistToDisk();
    return item;
  }

  deleteItem(auth: AuthContext, itemId: string): { deleted: boolean; id: string } {
    const store = this.getStore(auth.tenantId);
    const idx = store.items.findIndex((i) => i.id === itemId);
    if (idx === -1) throw new NotFoundException('Item not found');
    const [removed] = store.items.splice(idx, 1);
    this.recordAudit(store, auth.userId, 'ITEM_DELETED', 'Item', itemId, removed.sku);
    return { deleted: true, id: itemId };
  }

  quickStockMovement(auth: AuthContext, input: QuickStockMovementRequest) {
    const store = this.getStore(auth.tenantId);
    const branch = store.branches.find((b) => b.id === input.branchId);
    const item = store.items.find((i) => i.id === input.itemId);
    if (!branch || !item) throw new NotFoundException('Branch or item not found');
    if (input.qty <= 0) throw new BadRequestException('Quantity must be positive');

    const valuation = this.getStockValuation(auth.tenantId);
    const existing = valuation.find((v) => v.itemId === item.id && v.branchId === branch.id);
    if (input.direction === 'OUTGOING' && (!existing || existing.qtyOnHand < input.qty)) {
      throw new BadRequestException(
        `Insufficient stock for ${item.name} at ${branch.code}: on-hand ${existing?.qtyOnHand ?? 0}`,
      );
    }

    const unitCost = BigInt(input.unitCostPaise ?? existing?.avgUnitCostPaise ?? '10000');
    const delta = input.direction === 'INCOMING' ? input.qty : -input.qty;
    const val = unitCost * BigInt(Math.round(delta));

    const mv: StockMovementDto = {
      id: randomUUID(),
      branchId: branch.id,
      branchName: branch.name,
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      batchNumber: input.batchNumber,
      movementType: input.direction === 'INCOMING' ? 'RECEIPT' : 'ISSUE',
      qtyDelta: delta,
      unitCostPaise: unitCost.toString(),
      totalValuePaise: val.toString(),
      sourceType: 'ADJUSTMENT',
      sourceId: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    store.stockMovements.unshift(mv);
    this.recordAudit(
      store,
      auth.userId,
      `STOCK_${input.direction}`,
      'StockMovement',
      mv.id,
      `${input.qty} ${item.baseUnit} ${item.sku} (${input.reason ?? 'Manual'})`,
    );
    return mv;
  }

  // =========================================================================
  // PROCUREMENT: QUOTES & PURCHASE ORDERS
  // =========================================================================

  listQuotes(tenantId: string): SupplierQuoteDto[] {
    return this.getStore(tenantId).quotes;
  }

  createQuote(auth: AuthContext, input: CreateQuoteRequest): SupplierQuoteDto {
    const store = this.getStore(auth.tenantId);
    const supplier = store.suppliers.find((s) => s.id === input.supplierId);
    if (!supplier) throw new NotFoundException('Supplier not found');

    let totalBase = 0n;
    const lines = input.lines.map((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      if (!item) throw new NotFoundException(`Item ${l.itemId} not found`);
      const unitPrice = BigInt(l.unitPricePaise);
      totalBase += unitPrice * BigInt(Math.round(l.qty));
      return {
        id: randomUUID(),
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        qty: l.qty,
        unitPricePaise: unitPrice.toString(),
        gstRateBps: l.gstRateBps ?? item.gstRateBps,
        notes: l.notes,
      };
    });

    const estFreight = BigInt(input.estimatedFreightPaise ?? '0');
    const existingVersions = store.quotes.filter(
      (q) => q.quoteNumber === input.quoteNumber,
    ).length;

    const quote: SupplierQuoteDto = {
      id: randomUUID(),
      supplierId: supplier.id,
      supplierName: supplier.name,
      quoteNumber: input.quoteNumber,
      version: existingVersions + 1,
      status: 'SUBMITTED',
      validUntil: input.validUntil,
      leadTimeDays: input.leadTimeDays,
      freightTerms: input.freightTerms,
      extractedByAi: false,
      lines,
      totalBasePaise: totalBase.toString(),
      estimatedFreightPaise: estFreight.toString(),
      totalLandedPaise: (totalBase + estFreight).toString(),
      createdAt: new Date().toISOString(),
    };
    store.quotes.unshift(quote);
    this.recordAudit(store, auth.userId, 'QUOTE_CAPTURED', 'SupplierQuote', quote.id);
    return quote;
  }

  approveQuote(auth: AuthContext, quoteId: string): SupplierQuoteDto {
    const store = this.getStore(auth.tenantId);
    const quote = store.quotes.find((q) => q.id === quoteId);
    if (!quote) throw new NotFoundException('Quote not found');
    quote.status = 'APPROVED';
    this.recordAudit(store, auth.userId, 'QUOTE_APPROVED', 'SupplierQuote', quote.id);
    return quote;
  }

  listPurchaseOrders(tenantId: string): PurchaseOrderDto[] {
    return this.getStore(tenantId).purchaseOrders;
  }

  createPoFromQuote(
    auth: AuthContext,
    input: CreatePoFromQuoteRequest,
  ): PurchaseOrderDto {
    const store = this.getStore(auth.tenantId);
    if (input.idempotencyKey && store.idempotencyCache.has(input.idempotencyKey)) {
      return store.idempotencyCache.get(input.idempotencyKey) as PurchaseOrderDto;
    }

    const quote = store.quotes.find((q) => q.id === input.quoteId);
    if (!quote) throw new NotFoundException('Supplier quote not found');
    if (quote.status !== 'APPROVED') {
      throw new BadRequestException('Quote must be APPROVED before raising a PO');
    }

    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');

    store.counters.po += 1;
    const total = BigInt(quote.totalBasePaise);
    const po: PurchaseOrderDto = {
      id: randomUUID(),
      branchId: branch.id,
      branchName: branch.name,
      supplierId: quote.supplierId,
      supplierName: quote.supplierName,
      poNumber: `PO-2026-${String(store.counters.po).padStart(4, '0')}`,
      quoteId: quote.id,
      quoteVersion: quote.version,
      status: 'PENDING_APPROVAL',
      totalPaise: total.toString(),
      createdById: auth.userId,
      version: 1,
      idempotencyKey: input.idempotencyKey,
      lines: quote.lines.map((l) => ({
        id: randomUUID(),
        itemId: l.itemId,
        itemSku: l.itemSku,
        itemName: l.itemName,
        orderedQty: l.qty,
        receivedQty: 0,
        unitPricePaise: l.unitPricePaise,
        gstRateBps: l.gstRateBps,
      })),
      createdAt: new Date().toISOString(),
    };
    store.purchaseOrders.unshift(po);
    if (input.idempotencyKey) {
      store.idempotencyCache.set(input.idempotencyKey, po);
    }
    this.recordAudit(store, auth.userId, 'PO_CREATED', 'PurchaseOrder', po.id);
    return po;
  }

  approvePo(auth: AuthContext, poId: string): PurchaseOrderDto {
    const store = this.getStore(auth.tenantId);
    const po = store.purchaseOrders.find((p) => p.id === poId);
    if (!po) throw new NotFoundException('Purchase order not found');
    if (po.status !== 'PENDING_APPROVAL' && po.status !== 'DRAFT') {
      throw new BadRequestException(`PO is already ${po.status}`);
    }
    const poTotal = BigInt(po.totalPaise);
    if (auth.approvalLimitPaise < poTotal) {
      throw new ForbiddenException(
        `PO amount (${poTotal.toString()} paise) exceeds your approval limit (${auth.approvalLimitPaise.toString()} paise). Escalate to Owner.`,
      );
    }
    po.status = 'APPROVED';
    po.approvedById = auth.userId;
    po.approvedAt = new Date().toISOString();
    po.version += 1;
    this.recordAudit(store, auth.userId, 'PO_APPROVED', 'PurchaseOrder', po.id);
    return po;
  }

  // =========================================================================
  // INVENTORY: GRN + TRACEABLE STOCK LEDGER
  // =========================================================================

  listGoodsReceipts(tenantId: string): GoodsReceiptDto[] {
    return this.getStore(tenantId).goodsReceipts;
  }

  createGrn(auth: AuthContext, input: CreateGrnRequest): GoodsReceiptDto {
    const store = this.getStore(auth.tenantId);
    if (input.idempotencyKey && store.idempotencyCache.has(input.idempotencyKey)) {
      return store.idempotencyCache.get(input.idempotencyKey) as GoodsReceiptDto;
    }

    const po = store.purchaseOrders.find((p) => p.id === input.poId);
    if (!po) throw new NotFoundException('Purchase order not found');
    if (po.status !== 'APPROVED' && po.status !== 'PARTIAL_RECEIVED') {
      throw new BadRequestException('PO must be APPROVED before receiving goods');
    }

    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');

    store.counters.grn += 1;
    const grnId = randomUUID();
    const grnNumber = `GRN-2026-${String(store.counters.grn).padStart(4, '0')}`;
    let totalBase = 0n;

    const lines = input.lines.map((lineInput) => {
      const poLine = po.lines.find((pl) => pl.itemId === lineInput.itemId);
      if (!poLine) {
        throw new BadRequestException(`Item ${lineInput.itemId} is not on PO ${po.poNumber}`);
      }
      if (lineInput.acceptedQty <= 0) {
        throw new BadRequestException('Accepted quantity must be positive');
      }
      poLine.receivedQty += lineInput.acceptedQty;
      const unitPrice = BigInt(poLine.unitPricePaise);
      const lineValue = unitPrice * BigInt(Math.round(lineInput.acceptedQty));
      totalBase += lineValue;

      return {
        id: randomUUID(),
        itemId: poLine.itemId,
        itemSku: poLine.itemSku,
        itemName: poLine.itemName,
        acceptedQty: lineInput.acceptedQty,
        rejectedQty: lineInput.rejectedQty ?? 0,
        unitPricePaise: poLine.unitPricePaise,
        batchNumber: lineInput.batchNumber,
        expiryDate: lineInput.expiryDate,
      };
    });

    const allReceived = po.lines.every((pl) => pl.receivedQty >= pl.orderedQty);
    po.status = allReceived ? 'RECEIVED' : 'PARTIAL_RECEIVED';
    po.version += 1;

    const grn: GoodsReceiptDto = {
      id: grnId,
      branchId: branch.id,
      branchName: branch.name,
      poId: po.id,
      poNumber: po.poNumber,
      grnNumber,
      status: input.provisional ? 'PROVISIONAL' : 'POSTED',
      provisional: Boolean(input.provisional),
      receivedAt: new Date().toISOString(),
      version: 1,
      lines,
      totalBasePaise: totalBase.toString(),
      landedCostAllocatedPaise: '0',
    };
    store.goodsReceipts.unshift(grn);

    if (!grn.provisional) {
      this.postGrnLedgerEntries(store, auth.userId, grn);
    }

    if (input.idempotencyKey) {
      store.idempotencyCache.set(input.idempotencyKey, grn);
    }
    this.recordAudit(
      store,
      auth.userId,
      grn.provisional ? 'GRN_PROVISIONAL_CAPTURED' : 'GRN_POSTED',
      'GoodsReceipt',
      grn.id,
    );
    return grn;
  }

  private postGrnLedgerEntries(
    store: TenantStore,
    actorId: string,
    grn: GoodsReceiptDto,
  ): void {
    let totalVal = 0n;
    for (const line of grn.lines) {
      const unitCost = BigInt(line.unitPricePaise);
      const val = unitCost * BigInt(Math.round(line.acceptedQty));
      totalVal += val;
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: grn.branchId,
        branchName: grn.branchName,
        itemId: line.itemId,
        itemSku: line.itemSku ?? '',
        itemName: line.itemName ?? '',
        batchNumber: line.batchNumber,
        movementType: 'RECEIPT',
        qtyDelta: line.acceptedQty,
        unitCostPaise: line.unitPricePaise,
        totalValuePaise: val.toString(),
        sourceType: 'GRN',
        sourceId: grn.id,
        createdAt: new Date().toISOString(),
      });
    }

    this.postJournal(store, 'GRN', grn.id, `Goods Receipt ${grn.grnNumber} (${grn.poNumber})`, [
      {
        accountCode: '1300',
        accountName: 'Inventory Asset (Stock-in-Hand)',
        debitPaise: totalVal,
        creditPaise: 0n,
      },
      {
        accountCode: '2110',
        accountName: 'GRN Clearing / Unbilled Payables',
        debitPaise: 0n,
        creditPaise: totalVal,
      },
    ]);
    void actorId;
  }

  listStockMovements(tenantId: string): StockMovementDto[] {
    return this.getStore(tenantId).stockMovements;
  }

  getStockValuation(tenantId: string): StockValuationRowDto[] {
    const store = this.getStore(tenantId);
    const map = new Map<string, { qty: number; value: bigint; item: ItemDto; branch: BranchDto }>();

    for (const mv of store.stockMovements) {
      const key = `${mv.itemId}::${mv.branchId}`;
      let entry = map.get(key);
      if (!entry) {
        const item = store.items.find((i) => i.id === mv.itemId);
        const branch = store.branches.find((b) => b.id === mv.branchId);
        if (!item || !branch) continue;
        entry = { qty: 0, value: 0n, item, branch };
        map.set(key, entry);
      }
      entry.qty += mv.qtyDelta;
      entry.value += BigInt(mv.totalValuePaise);
    }

    return Array.from(map.values()).map((e) => {
      const avgUnit = e.qty > 0 ? e.value / BigInt(Math.round(e.qty)) : 0n;
      return {
        itemId: e.item.id,
        sku: e.item.sku,
        name: e.item.name,
        baseUnit: e.item.baseUnit,
        branchId: e.branch.id,
        branchName: e.branch.name,
        qtyOnHand: e.qty,
        avgUnitCostPaise: avgUnit.toString(),
        totalValuePaise: e.value.toString(),
      };
    });
  }

  // =========================================================================
  // LANDED COST ENGINE
  // =========================================================================

  listLandedCosts(tenantId: string): LandedCostAllocationDto[] {
    return this.getStore(tenantId).landedCosts;
  }

  allocateLandedCostForGrn(
    auth: AuthContext,
    input: AllocateLandedCostRequest,
  ): LandedCostAllocationDto {
    const store = this.getStore(auth.tenantId);
    const grn = store.goodsReceipts.find((g) => g.id === input.grnId);
    if (!grn) throw new NotFoundException('Goods receipt not found');
    if (grn.status !== 'POSTED') {
      throw new BadRequestException('Cannot allocate landed cost on non-POSTED GRN');
    }

    let totalCharges = 0n;
    let itcEligible = 0n;
    let stockCapitalized = 0n;

    const charges = input.charges.map((c) => {
      const amt = BigInt(c.amountPaise);
      if (amt < 0n) throw new BadRequestException('Charge amount cannot be negative');
      totalCharges += amt;
      if (c.isItcEligible) {
        itcEligible += amt;
      } else {
        stockCapitalized += amt;
      }
      return { id: randomUUID(), ...c };
    });

    const basisLines = grn.lines.map((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      const baseValuePaise = BigInt(l.unitPricePaise) * BigInt(Math.round(l.acceptedQty));
      return {
        lineId: l.id,
        itemId: l.itemId,
        quantity: l.acceptedQty,
        baseValuePaise,
        weightGrams: item?.weightGrams,
        volumeCm3: item?.volumeCm3,
        manualSharePaise: input.manualSharesPaise?.[l.id]
          ? BigInt(input.manualSharesPaise[l.id])
          : 0n,
      };
    });

    const allocated =
      stockCapitalized > 0n
        ? allocateLandedCost(basisLines, stockCapitalized, input.allocationMethod)
        : basisLines.map((b) => ({
            lineId: b.lineId,
            itemId: b.itemId,
            allocatedChargePaise: 0n,
            newUnitCostPaise: b.baseValuePaise / BigInt(Math.max(1, Math.round(b.quantity))),
          }));

    const allocationId = randomUUID();
    const dto: LandedCostAllocationDto = {
      id: allocationId,
      grnId: grn.id,
      grnNumber: grn.grnNumber,
      allocationMethod: input.allocationMethod,
      totalChargesPaise: totalCharges.toString(),
      itcEligiblePaise: itcEligible.toString(),
      stockCapitalizedPaise: stockCapitalized.toString(),
      status: 'POSTED',
      charges,
      lineAllocations: allocated.map((a) => {
        const line = grn.lines.find((l) => l.id === a.lineId)!;
        return {
          lineId: a.lineId,
          itemId: a.itemId,
          itemName: line.itemName ?? '',
          allocatedChargePaise: a.allocatedChargePaise.toString(),
          newUnitCostPaise: a.newUnitCostPaise.toString(),
        };
      }),
      createdAt: new Date().toISOString(),
    };

    store.landedCosts.unshift(dto);
    grn.landedCostAllocatedPaise = (
      BigInt(grn.landedCostAllocatedPaise) + stockCapitalized
    ).toString();

    for (const a of allocated) {
      if (a.allocatedChargePaise === 0n) continue;
      const line = grn.lines.find((l) => l.id === a.lineId)!;
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: grn.branchId,
        branchName: grn.branchName,
        itemId: a.itemId,
        itemSku: line.itemSku ?? '',
        itemName: line.itemName ?? '',
        batchNumber: line.batchNumber,
        movementType: 'LANDED_COST_ADJUST',
        qtyDelta: 0,
        unitCostPaise: a.newUnitCostPaise.toString(),
        totalValuePaise: a.allocatedChargePaise.toString(),
        sourceType: 'LANDED_COST',
        sourceId: allocationId,
        createdAt: new Date().toISOString(),
      });
    }

    const journalLines: JournalLineInput[] = [];
    if (stockCapitalized > 0n) {
      journalLines.push({
        accountCode: '1300',
        accountName: 'Inventory Asset (Landed Cost Capitalized)',
        debitPaise: stockCapitalized,
        creditPaise: 0n,
      });
    }
    if (itcEligible > 0n) {
      journalLines.push({
        accountCode: '1410',
        accountName: 'Input Tax Credit Receivable (GST)',
        debitPaise: itcEligible,
        creditPaise: 0n,
      });
    }
    if (totalCharges > 0n) {
      journalLines.push({
        accountCode: '2120',
        accountName: 'Freight & Clearing Charges Payable',
        debitPaise: 0n,
        creditPaise: totalCharges,
      });
      this.postJournal(
        store,
        'LANDED_COST',
        allocationId,
        `Landed cost allocation (${input.allocationMethod}) on ${grn.grnNumber}`,
        journalLines,
      );
    }

    this.recordAudit(
      store,
      auth.userId,
      'LANDED_COST_POSTED',
      'LandedCostAllocation',
      allocationId,
    );
    return dto;
  }

  // =========================================================================
  // ACCOUNTING BRIDGE: 3-WAY INVOICE MATCH, PAYMENTS, JOURNALS, TALLY EXPORT
  // =========================================================================

  listInvoices(tenantId: string): SupplierInvoiceDto[] {
    return this.getStore(tenantId).invoices;
  }

  createInvoice(auth: AuthContext, input: CreateInvoiceRequest): SupplierInvoiceDto {
    const store = this.getStore(auth.tenantId);
    if (input.idempotencyKey && store.idempotencyCache.has(input.idempotencyKey)) {
      return store.idempotencyCache.get(input.idempotencyKey) as SupplierInvoiceDto;
    }

    const supplier = store.suppliers.find((s) => s.id === input.supplierId);
    if (!supplier) throw new NotFoundException('Supplier not found');

    const subtotal = BigInt(input.subtotalPaise);
    const gst = BigInt(input.gstPaise);
    const total = subtotal + gst;

    let matchStatus: SupplierInvoiceDto['matchStatus'] = 'UNMATCHED';
    let discrepancyReason: string | undefined;
    let poNumber: string | undefined;

    if (input.poId) {
      const po = store.purchaseOrders.find((p) => p.id === input.poId);
      if (!po) throw new NotFoundException('Referenced PO not found');
      poNumber = po.poNumber;

      const grns = store.goodsReceipts.filter(
        (g) => g.poId === po.id && g.status === 'POSTED',
      );
      const receivedBase = grns.reduce((sum, g) => sum + BigInt(g.totalBasePaise), 0n);

      if (grns.length === 0) {
        matchStatus = 'DISCREPANCY';
        discrepancyReason = `No posted GRN found for ${po.poNumber}`;
      } else if (subtotal !== receivedBase) {
        matchStatus = 'DISCREPANCY';
        const diff = subtotal - receivedBase;
        discrepancyReason = `Invoice subtotal (${subtotal.toString()} p) differs from posted GRN value (${receivedBase.toString()} p) by ${diff.toString()} p`;
      } else {
        matchStatus = 'MATCHED';
      }
    }

    const invoice: SupplierInvoiceDto = {
      id: randomUUID(),
      supplierId: supplier.id,
      supplierName: supplier.name,
      poId: input.poId,
      poNumber,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      subtotalPaise: subtotal.toString(),
      gstPaise: gst.toString(),
      totalPaise: total.toString(),
      paidPaise: '0',
      matchStatus,
      discrepancyReason,
      paymentStatus: 'UNPAID',
      createdAt: new Date().toISOString(),
    };
    store.invoices.unshift(invoice);

    this.postJournal(
      store,
      'SUPPLIER_INVOICE',
      invoice.id,
      `Supplier Invoice ${invoice.invoiceNumber} — ${supplier.name}`,
      [
        {
          accountCode: '2110',
          accountName: 'GRN Clearing / Unbilled Payables',
          debitPaise: subtotal,
          creditPaise: 0n,
        },
        ...(gst > 0n
          ? [
              {
                accountCode: '1410',
                accountName: 'Input Tax Credit Receivable (GST)',
                debitPaise: gst,
                creditPaise: 0n,
              },
            ]
          : []),
        {
          accountCode: '2100',
          accountName: `Accounts Payable — ${supplier.name}`,
          debitPaise: 0n,
          creditPaise: total,
        },
      ],
    );

    if (input.idempotencyKey) {
      store.idempotencyCache.set(input.idempotencyKey, invoice);
    }
    this.recordAudit(
      store,
      auth.userId,
      `INVOICE_POSTED_${matchStatus}`,
      'SupplierInvoice',
      invoice.id,
      discrepancyReason,
    );
    return invoice;
  }

  recordPayment(
    auth: AuthContext,
    invoiceId: string,
    input: RecordPaymentRequest,
  ): SupplierInvoiceDto {
    const store = this.getStore(auth.tenantId);
    const invoice = store.invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new NotFoundException('Invoice not found');

    const amt = BigInt(input.amountPaise);
    if (amt <= 0n) throw new BadRequestException('Payment amount must be positive');

    const total = BigInt(invoice.totalPaise);
    const alreadyPaid = BigInt(invoice.paidPaise);
    const newPaid = alreadyPaid + amt;
    if (newPaid > total) {
      throw new BadRequestException('Payment exceeds invoice balance');
    }

    invoice.paidPaise = newPaid.toString();
    invoice.paymentStatus = newPaid === total ? 'PAID' : 'PARTIAL';

    this.postJournal(
      store,
      'PAYMENT',
      invoice.id,
      `Payment ${input.reference} against ${invoice.invoiceNumber}`,
      [
        {
          accountCode: '2100',
          accountName: `Accounts Payable — ${invoice.supplierName}`,
          debitPaise: amt,
          creditPaise: 0n,
        },
        {
          accountCode: '1110',
          accountName: 'Bank Account (HDFC Current)',
          debitPaise: 0n,
          creditPaise: amt,
        },
      ],
    );

    this.recordAudit(
      store,
      auth.userId,
      'PAYMENT_RECORDED',
      'SupplierInvoice',
      invoice.id,
      input.reference,
    );
    return invoice;
  }

  listJournals(tenantId: string): JournalEntryDto[] {
    return this.getStore(tenantId).journals;
  }

  exportTallyPrimeJson(tenantId: string) {
    const store = this.getStore(tenantId);
    return {
      format: 'TallyPrime-7.0-JSON',
      exportedAt: new Date().toISOString(),
      companyName: store.tenantName,
      vouchers: store.journals.map((j) => ({
        voucherNumber: j.entryNumber,
        voucherType: j.sourceType === 'PAYMENT' ? 'Payment' : 'Purchase/Journal',
        date: j.postingDate,
        narration: j.narration,
        ledgerEntries: j.lines.map((l) => ({
          ledgerName: l.accountName,
          amountPaise:
            BigInt(l.debitPaise) > 0n ? `-${l.debitPaise}` : l.creditPaise,
        })),
      })),
    };
  }

  exportTallyPrimeXml(tenantId: string): string {
    const store = this.getStore(tenantId);
    const escapeXml = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const voucherBlocks = store.journals
      .map((j) => {
        const entries = j.lines
          .map((l) => {
            const isDr = BigInt(l.debitPaise) > 0n;
            const amt = (Number(isDr ? l.debitPaise : l.creditPaise) / 100).toFixed(2);
            return `      <ALLLEDGERENTRIES.LIST>
        <LEDGERNAME>${escapeXml(l.accountName)}</LEDGERNAME>
        <ISDEEMEDPOSITIVE>${isDr ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
        <AMOUNT>${isDr ? `-${amt}` : amt}</AMOUNT>
      </ALLLEDGERENTRIES.LIST>`;
          })
          .join('\n');
        return `    <TALLYMESSAGE xmlns:UDF="TallyUDF">
      <VOUCHER VCHTYPE="${j.sourceType === 'PAYMENT' ? 'Payment' : 'Journal'}" ACTION="Create">
        <DATE>${j.postingDate.replace(/-/g, '')}</DATE>
        <VOUCHERNUMBER>${escapeXml(j.entryNumber)}</VOUCHERNUMBER>
        <NARRATION>${escapeXml(j.narration)}</NARRATION>
${entries}
      </VOUCHER>
    </TALLYMESSAGE>`;
      })
      .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>${escapeXml(store.tenantName)}</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${voucherBlocks}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
  }

  createManualJournal(auth: AuthContext, input: CreateManualJournalRequest): JournalEntryDto {
    const store = this.getStore(auth.tenantId);
    if (!input.narration.trim()) throw new BadRequestException('Narration is required');
    if (input.lines.length < 2) {
      throw new BadRequestException('At least two ledger lines are required');
    }
    const parsed: JournalLineInput[] = input.lines.map((l) => ({
      accountCode: l.accountCode.trim() || '5900',
      accountName: l.accountName.trim(),
      debitPaise: BigInt(l.debitPaise || '0'),
      creditPaise: BigInt(l.creditPaise || '0'),
    }));
    const entry = this.postJournal(
      store,
      'MANUAL_JV',
      randomUUID(),
      input.narration.trim(),
      parsed,
    );
    if (input.postingDate) entry.postingDate = input.postingDate;
    this.recordAudit(store, auth.userId, 'MANUAL_JOURNAL_POSTED', 'JournalEntry', entry.id, entry.entryNumber);
    return entry;
  }

  getAccountingReports(tenantId: string): AccountingReportsDto {
    const store = this.getStore(tenantId);
    let salesRevenue = 0n;
    let cogsPurchases = 0n;
    let operatingExpenses = 0n;
    let cashBank = 0n;

    for (const j of store.journals) {
      for (const l of j.lines) {
        const dr = BigInt(l.debitPaise);
        const cr = BigInt(l.creditPaise);
        if (l.accountCode.startsWith('4')) salesRevenue += cr - dr;
        else if (l.accountCode.startsWith('5')) {
          if (l.accountCode === '5000' || l.accountCode === '5100') cogsPurchases += dr - cr;
          else operatingExpenses += dr - cr;
        } else if (l.accountCode === '1110') {
          cashBank += dr - cr;
        }
      }
    }

    const ar = store.customers.reduce((s, c) => s + BigInt(c.outstandingPaise), 0n);
    const ap = store.invoices.reduce(
      (s, i) => s + (BigInt(i.totalPaise) - BigInt(i.paidPaise)),
      0n,
    );
    const invVal = this.getStockValuation(tenantId).reduce(
      (s, v) => s + BigInt(v.totalValuePaise),
      0n,
    );
    const gst = this.getGstSummary(tenantId);
    const netGst = BigInt(gst.netGstPayablePaise);
    const netProfit = salesRevenue - cogsPurchases - operatingExpenses;
    const totalAssets = cashBank + ar + invVal;
    const retainedEarnings = totalAssets - ap - netGst;

    const nowMs = Date.now();
    const aging: AccountingReportsDto['aging'] = [];
    for (const c of store.customers) {
      const out = BigInt(c.outstandingPaise);
      if (out <= 0n) continue;
      let cur = 0n;
      let d31 = 0n;
      let d60 = 0n;
      for (const inv of store.salesInvoices.filter(
        (s) => s.customerId === c.id && s.status !== 'CANCELLED',
      )) {
        const bal = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
        if (bal <= 0n) continue;
        const ageDays = Math.floor((nowMs - new Date(inv.invoiceDate).getTime()) / 86400000);
        if (ageDays <= 30) cur += bal;
        else if (ageDays <= 60) d31 += bal;
        else d60 += bal;
      }
      if (cur + d31 + d60 === 0n) cur = out;
      aging.push({
        partyId: c.id,
        partyName: c.name,
        kind: 'CUSTOMER',
        currentPaise: cur.toString(),
        days31To60Paise: d31.toString(),
        days60PlusPaise: d60.toString(),
        totalOutstandingPaise: out.toString(),
      });
    }
    for (const sup of store.suppliers) {
      let cur = 0n;
      let d31 = 0n;
      let d60 = 0n;
      for (const inv of store.invoices.filter((i) => i.supplierId === sup.id)) {
        const bal = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
        if (bal <= 0n) continue;
        const ageDays = Math.floor((nowMs - new Date(inv.invoiceDate).getTime()) / 86400000);
        if (ageDays <= 30) cur += bal;
        else if (ageDays <= 60) d31 += bal;
        else d60 += bal;
      }
      const tot = cur + d31 + d60;
      if (tot > 0n) {
        aging.push({
          partyId: sup.id,
          partyName: sup.name,
          kind: 'SUPPLIER',
          currentPaise: cur.toString(),
          days31To60Paise: d31.toString(),
          days60PlusPaise: d60.toString(),
          totalOutstandingPaise: tot.toString(),
        });
      }
    }

    return {
      profitAndLoss: {
        salesRevenuePaise: salesRevenue.toString(),
        cogsAndPurchasesPaise: cogsPurchases.toString(),
        operatingExpensesPaise: operatingExpenses.toString(),
        netProfitPaise: netProfit.toString(),
      },
      balanceSheet: {
        cashAndBankPaise: cashBank.toString(),
        accountsReceivablePaise: ar.toString(),
        inventoryValuationPaise: invVal.toString(),
        totalAssetsPaise: totalAssets.toString(),
        accountsPayablePaise: ap.toString(),
        netGstLiabilityPaise: netGst.toString(),
        retainedEarningsPaise: retainedEarnings.toString(),
      },
      aging,
    };
  }

  listBatchLots(tenantId: string): BatchLotDto[] {
    const store = this.getStore(tenantId);
    const now = Date.now();
    return store.batchLots
      .filter((b) => b.qtyRemaining > 0)
      .map((b) => ({
        ...b,
        daysToExpiry: Math.ceil((new Date(b.expiryDate).getTime() - now) / 86400000),
      }))
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }

  extractDocument(auth: AuthContext, input: DocumentExtractionRequest): DocumentExtractionResultDto {
    const store = this.getStore(auth.tenantId);
    const linesText = input.rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const extracted: DocumentExtractionResultDto['lines'] = [];
    let detectedDocNum: string | undefined;
    let detectedParty: string | undefined;

    for (const row of linesText) {
      const docMatch = row.match(/(?:INV|QT|QUOTE|BILL)[-\/A-Z0-9]{3,}/i);
      if (!detectedDocNum && docMatch) detectedDocNum = docMatch[0].toUpperCase();

      if (!detectedParty) {
        const sup = store.suppliers.find((s) =>
          row.toLowerCase().includes(s.name.split(' ')[0].toLowerCase()),
        );
        if (sup) detectedParty = sup.name;
      }

      // Match tabular/comma/pipe/space lines containing qty & rate
      const parts = row.split(/[|,;\t]+/).map((p) => p.trim());
      if (parts.length >= 3) {
        const desc = parts[0];
        const qtyNum = Number(parts.find((p) => /^\d+(\.\d+)?$/.test(p)) ?? '0');
        const rateMatches = parts.filter((p) => /^\d+(\.\d{1,2})?$/.test(p));
        const rateNum = Number(rateMatches[rateMatches.length - 1] ?? '0');
        if (qtyNum > 0 && rateNum > 0) {
          const matched = store.items.find(
            (i) =>
              desc.toLowerCase().includes(i.sku.toLowerCase()) ||
              desc.toLowerCase().includes(i.name.split(' ')[0].toLowerCase()),
          );
          extracted.push({
            skuOrDescription: desc,
            matchedItemId: matched?.id,
            matchedItemName: matched?.name,
            hsnCode: matched?.hsnCode ?? '90189099',
            qty: qtyNum,
            unitPricePaise: Math.round(rateNum * 100).toString(),
            gstRateBps: matched?.gstRateBps ?? 1200,
          });
        }
      }
    }

    return {
      docType: input.docType,
      detectedPartyName: detectedParty,
      detectedDocumentNumber: detectedDocNum,
      detectedDate: new Date().toISOString().slice(0, 10),
      confidenceScore: extracted.length > 0 ? 0.91 : 0.45,
      lines: extracted,
    };
  }

  // =========================================================================
  // SYNC ENGINE (OFFLINE OUTBOX)
  // =========================================================================

  processSyncBatch(auth: AuthContext, mutations: SyncMutation[]): SyncBatchResponse {
    const store = this.getStore(auth.tenantId);
    const acceptedIds: string[] = [];
    const conflicts: SyncBatchResponse['conflicts'] = [];

    for (const mut of mutations) {
      if (store.idempotencyCache.has(mut.idempotencyKey)) {
        acceptedIds.push(mut.id);
        continue;
      }

      if (mut.entityType === 'GOODS_RECEIPT') {
        const payload = mut.payload as CreateGrnRequest & { poVersion?: number };
        const po = store.purchaseOrders.find((p) => p.id === payload.poId);
        if (po && payload.poVersion !== undefined && po.version !== payload.poVersion) {
          conflicts.push({
            mutationId: mut.id,
            serverVersion: po.version,
            serverState: po,
            reason: `PO ${po.poNumber} modified on server (v${po.version} vs client v${payload.poVersion})`,
          });
          continue;
        }
        try {
          this.createGrn(auth, { ...payload, provisional: false, idempotencyKey: mut.idempotencyKey });
          acceptedIds.push(mut.id);
        } catch (err) {
          conflicts.push({
            mutationId: mut.id,
            serverVersion: mut.baseVersion,
            serverState: null,
            reason: err instanceof Error ? err.message : 'Validation failed',
          });
        }
      } else {
        acceptedIds.push(mut.id);
        store.idempotencyCache.set(mut.idempotencyKey, true);
      }
    }

    return { acceptedIds, conflicts };
  }

  // =========================================================================
  // REPORTING: OWNER COCKPIT & AUDIT LOGS
  // =========================================================================

  getOwnerDashboard(tenantId: string): OwnerDashboardDto {
    const store = this.getStore(tenantId);
    const valuation = this.getStockValuation(tenantId);
    const totalStockValuation = valuation.reduce(
      (sum, row) => sum + BigInt(row.totalValuePaise),
      0n,
    );

    const pendingPos = store.purchaseOrders.filter(
      (p) => p.status === 'PENDING_APPROVAL' || p.status === 'DRAFT',
    );
    const pendingPoApprovalsPaise = pendingPos.reduce(
      (sum, p) => sum + BigInt(p.totalPaise),
      0n,
    );

    const openPayables = store.invoices.reduce(
      (sum, inv) => sum + (BigInt(inv.totalPaise) - BigInt(inv.paidPaise)),
      0n,
    );

    const totalLanded = store.landedCosts.reduce(
      (sum, lc) => sum + BigInt(lc.stockCapitalizedPaise),
      0n,
    );

    const recentTimeline: TransactionTimelineItemDto[] = [
      ...store.quotes.slice(0, 3).map((q) => ({
        refId: q.id,
        stage: 'QUOTE' as const,
        docNumber: `${q.quoteNumber} v${q.version}`,
        partyName: q.supplierName,
        amountPaise: q.totalLandedPaise,
        status: q.status,
        timestamp: q.createdAt,
      })),
      ...store.purchaseOrders.slice(0, 4).map((p) => ({
        refId: p.id,
        stage: 'PO' as const,
        docNumber: p.poNumber,
        partyName: p.supplierName,
        amountPaise: p.totalPaise,
        status: p.status,
        timestamp: p.createdAt,
      })),
      ...store.goodsReceipts.slice(0, 4).map((g) => ({
        refId: g.id,
        stage: 'GRN' as const,
        docNumber: g.grnNumber,
        partyName: g.poNumber,
        amountPaise: g.totalBasePaise,
        status: g.status,
        timestamp: g.receivedAt,
      })),
      ...store.invoices.slice(0, 4).map((i) => ({
        refId: i.id,
        stage: 'INVOICE' as const,
        docNumber: i.invoiceNumber,
        partyName: i.supplierName,
        amountPaise: i.totalPaise,
        status: `${i.matchStatus} / ${i.paymentStatus}`,
        timestamp: i.createdAt,
      })),
    ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return {
      totalStockValuationPaise: totalStockValuation.toString(),
      pendingPoApprovalsCount: pendingPos.length,
      pendingPoApprovalsPaise: pendingPoApprovalsPaise.toString(),
      openPayablesPaise: openPayables.toString(),
      matchedInvoicesCount: store.invoices.filter((i) => i.matchStatus === 'MATCHED').length,
      discrepancyInvoicesCount: store.invoices.filter((i) => i.matchStatus === 'DISCREPANCY')
        .length,
      totalLandedChargesCapitalizedPaise: totalLanded.toString(),
      estimatedGrossMarginBps: 2140, // 21.40% benchmark after landed cost
      recentTimeline: recentTimeline.slice(0, 12),
    };
  }

  listAuditLogs(tenantId: string): AuditLogDto[] {
    return this.getStore(tenantId).auditLogs;
  }

  // =========================================================================
  // SALES & GST BILLING + CUSTOMERS + STOCK TRANSFERS
  // =========================================================================

  listCustomers(tenantId: string): CustomerDto[] {
    return this.getStore(tenantId).customers;
  }

  createCustomer(auth: AuthContext, input: Omit<CustomerDto, 'id' | 'outstandingPaise'>): CustomerDto {
    const store = this.getStore(auth.tenantId);
    const created: CustomerDto = { id: randomUUID(), outstandingPaise: '0', ...input };
    store.customers.push(created);
    this.recordAudit(store, auth.userId, 'CUSTOMER_CREATED', 'Customer', created.id, created.name);
    return created;
  }

  updateCustomer(
    auth: AuthContext,
    customerId: string,
    input: UpdateCustomerRequest,
  ): CustomerDto {
    const store = this.getStore(auth.tenantId);
    const cust = store.customers.find((c) => c.id === customerId);
    if (!cust) throw new NotFoundException('Customer not found');
    if (input.name !== undefined) cust.name = input.name;
    if (input.gstin !== undefined) cust.gstin = input.gstin || undefined;
    if (input.phone !== undefined) cust.phone = input.phone || undefined;
    if (input.city !== undefined) cust.city = input.city || undefined;
    if (input.creditLimitPaise !== undefined) cust.creditLimitPaise = input.creditLimitPaise;
    this.recordAudit(store, auth.userId, 'CUSTOMER_UPDATED', 'Customer', cust.id, cust.name);
    return cust;
  }

  listSalesInvoices(tenantId: string): SalesInvoiceDto[] {
    return this.getStore(tenantId).salesInvoices;
  }

  createSalesInvoice(auth: AuthContext, input: CreateSalesInvoiceRequest): SalesInvoiceDto {
    const store = this.getStore(auth.tenantId);
    const customer = store.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');
    if (input.lines.length === 0) throw new BadRequestException('At least one line item is required');

    const valuation = this.getStockValuation(auth.tenantId);
    let subtotal = 0n;
    let totalGst = 0n;

    const lines = input.lines.map((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      if (!item) throw new NotFoundException(`Item ${l.itemId} not found`);
      if (l.qty <= 0) throw new BadRequestException('Quantity must be positive');

      const stockRow = valuation.find((v) => v.itemId === item.id && v.branchId === branch.id);
      const onHand = stockRow?.qtyOnHand ?? 0;
      if (onHand < l.qty) {
        throw new BadRequestException(
          `Insufficient stock for ${item.name} at ${branch.code}: on-hand ${onHand}, requested ${l.qty}`,
        );
      }

      const unitPrice = BigInt(l.unitPricePaise);
      const gross = unitPrice * BigInt(Math.round(l.qty));
      const discBps = BigInt(l.discountBps ?? 0);
      if (auth.role !== 'owner' && Number(discBps) > store.policySettings.maxSalesDiscountPct * 100) {
        throw new BadRequestException(
          `Discount ${Number(discBps) / 100}% on ${item.name} exceeds company policy limit of ${store.policySettings.maxSalesDiscountPct}%. Ask an Owner to approve.`,
        );
      }
      const discount = (gross * discBps) / 10000n;
      const taxable = gross - discount;
      const gst = (taxable * BigInt(item.gstRateBps)) / 10000n;
      const lineTotal = taxable + gst;

      subtotal += taxable;
      totalGst += gst;

      return {
        id: randomUUID(),
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        hsnCode: item.hsnCode ?? '90189099',
        qty: l.qty,
        unitPricePaise: unitPrice.toString(),
        discountBps: Number(discBps),
        gstRateBps: item.gstRateBps,
        taxablePaise: taxable.toString(),
        gstPaise: gst.toString(),
        lineTotalPaise: lineTotal.toString(),
        avgCostPaise: stockRow?.avgUnitCostPaise ?? '0',
      };
    });

    const total = subtotal + totalGst;
    const isImmediate = input.paymentMode === 'CASH' || input.paymentMode === 'UPI';

    if (!isImmediate && store.policySettings.creditLimitMode === 'BLOCK') {
      const limit = BigInt(customer.creditLimitPaise);
      const currentOut = BigInt(customer.outstandingPaise);
      if (limit > 0n && currentOut + total > limit) {
        throw new BadRequestException(
          `Credit limit exceeded for ${customer.name} (Limit: ${limit.toString()} p, New balance: ${(currentOut + total).toString()} p)`,
        );
      }
      customer.outstandingPaise = (currentOut + total).toString();
    }

    store.counters.inv += 1;
    const invId = randomUUID();
    const invoiceNumber =
      input.invoiceNumber?.trim() || `INV-26-${String(store.counters.inv).padStart(4, '0')}`;

    const invoice: SalesInvoiceDto = {
      id: invId,
      invoiceNumber,
      invoiceDate: new Date().toISOString().slice(0, 10),
      branchId: branch.id,
      branchName: branch.name,
      customerId: customer.id,
      customerName: customer.name,
      customerGstin: customer.gstin,
      placeOfSupply:
        input.placeOfSupply?.trim() ||
        (customer.gstin && customer.gstin.length >= 2
          ? `${customer.gstin.slice(0, 2)} — ${customer.city ?? 'India'}`
          : '27 — Maharashtra'),
      vehicleNumber: input.vehicleNumber?.trim() || undefined,
      subtotalPaise: subtotal.toString(),
      gstPaise: totalGst.toString(),
      totalPaise: total.toString(),
      paidPaise: isImmediate ? total.toString() : '0',
      paymentStatus: isImmediate ? 'PAID' : 'UNPAID',
      status: 'POSTED',
      lines: lines.map(({ avgCostPaise: _c, ...rest }) => rest),
      createdAt: new Date().toISOString(),
    };
    store.salesInvoices.unshift(invoice);

    for (const l of lines) {
      const costUnit = BigInt(l.avgCostPaise);
      const costVal = -(costUnit * BigInt(Math.round(l.qty)));
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: branch.id,
        branchName: branch.name,
        itemId: l.itemId,
        itemSku: l.itemSku,
        itemName: l.itemName,
        movementType: 'ISSUE',
        qtyDelta: -l.qty,
        unitCostPaise: l.avgCostPaise,
        totalValuePaise: costVal.toString(),
        sourceType: 'SALES_ORDER',
        sourceId: invId,
        createdAt: new Date().toISOString(),
      });
    }

    this.postJournal(
      store,
      'SALES_INVOICE',
      invId,
      `Sales Tax Invoice ${invoiceNumber} — ${customer.name}`,
      [
        {
          accountCode: isImmediate ? '1110' : '1200',
          accountName: isImmediate
            ? `Cash / Bank (${input.paymentMode})`
            : `Accounts Receivable — ${customer.name}`,
          debitPaise: total,
          creditPaise: 0n,
        },
        {
          accountCode: '4000',
          accountName: 'Sales Revenue',
          debitPaise: 0n,
          creditPaise: subtotal,
        },
        ...(totalGst > 0n
          ? [
              {
                accountCode: '2210',
                accountName: 'Output GST Payable',
                debitPaise: 0n,
                creditPaise: totalGst,
              },
            ]
          : []),
      ],
    );

    this.recordAudit(store, auth.userId, 'SALES_INVOICE_POSTED', 'SalesInvoice', invId, invoiceNumber);
    return invoice;
  }

  recordSalesPayment(
    auth: AuthContext,
    invoiceId: string,
    input: RecordPaymentRequest,
  ): SalesInvoiceDto {
    const store = this.getStore(auth.tenantId);
    const inv = store.salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Sales invoice not found');
    if (inv.status === 'CANCELLED') {
      throw new BadRequestException('Cannot record payment on a cancelled invoice');
    }

    const amt = BigInt(input.amountPaise);
    if (amt <= 0n) throw new BadRequestException('Payment amount must be positive');

    const total = BigInt(inv.totalPaise);
    const paid = BigInt(inv.paidPaise);
    if (paid + amt > total) {
      throw new BadRequestException('Payment exceeds invoice balance');
    }

    inv.paidPaise = (paid + amt).toString();
    inv.paymentStatus = paid + amt === total ? 'PAID' : 'PARTIAL';

    const customer = store.customers.find((c) => c.id === inv.customerId);
    if (customer) {
      const currOut = BigInt(customer.outstandingPaise);
      customer.outstandingPaise = (currOut > amt ? currOut - amt : 0n).toString();
    }

    this.postJournal(
      store,
      'PAYMENT',
      inv.id,
      `Customer Receipt ${input.reference} against ${inv.invoiceNumber}`,
      [
        {
          accountCode: '1110',
          accountName: 'Bank / Cash Account',
          debitPaise: amt,
          creditPaise: 0n,
        },
        {
          accountCode: '1200',
          accountName: `Accounts Receivable — ${inv.customerName}`,
          debitPaise: 0n,
          creditPaise: amt,
        },
      ],
    );

    this.recordAudit(
      store,
      auth.userId,
      'SALES_PAYMENT_RECEIVED',
      'SalesInvoice',
      inv.id,
      `${input.reference} (${amt.toString()} p)`,
    );
    return inv;
  }

  cancelSalesInvoice(auth: AuthContext, invoiceId: string): SalesInvoiceDto {
    const store = this.getStore(auth.tenantId);
    const inv = store.salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Sales invoice not found');
    if (inv.status === 'CANCELLED') {
      throw new BadRequestException(`Invoice ${inv.invoiceNumber} is already cancelled`);
    }

    inv.status = 'CANCELLED';

    // 1. Restore stock via RETURN StockMovement (never delete history)
    const valuation = this.getStockValuation(auth.tenantId);
    for (const l of inv.lines) {
      const stockRow = valuation.find((v) => v.itemId === l.itemId && v.branchId === inv.branchId);
      const unitCost = stockRow?.avgUnitCostPaise ?? l.unitPricePaise;
      const val = BigInt(unitCost) * BigInt(Math.round(l.qty));
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: inv.branchId,
        branchName: inv.branchName,
        itemId: l.itemId,
        itemSku: l.itemSku,
        itemName: l.itemName,
        movementType: 'RETURN',
        qtyDelta: l.qty,
        unitCostPaise: unitCost,
        totalValuePaise: val.toString(),
        sourceType: 'SALES_ORDER',
        sourceId: inv.id,
        createdAt: new Date().toISOString(),
      });
    }

    // 2. Reduce customer outstanding for unpaid balance
    const unpaid = BigInt(inv.totalPaise) - BigInt(inv.paidPaise);
    const customer = store.customers.find((c) => c.id === inv.customerId);
    if (customer && unpaid > 0n) {
      const currOut = BigInt(customer.outstandingPaise);
      customer.outstandingPaise = (currOut > unpaid ? currOut - unpaid : 0n).toString();
    }

    // 3. Post balanced REVERSAL JournalEntry
    const subtotal = BigInt(inv.subtotalPaise);
    const gst = BigInt(inv.gstPaise);
    const total = BigInt(inv.totalPaise);
    this.postJournal(
      store,
      'REVERSAL',
      inv.id,
      `Reversal of Cancelled Tax Invoice ${inv.invoiceNumber}`,
      [
        {
          accountCode: '4000',
          accountName: 'Sales Revenue (Reversal)',
          debitPaise: subtotal,
          creditPaise: 0n,
        },
        ...(gst > 0n
          ? [
              {
                accountCode: '2210',
                accountName: 'Output GST Payable (Reversal)',
                debitPaise: gst,
                creditPaise: 0n,
              },
            ]
          : []),
        {
          accountCode: '1200',
          accountName: `Accounts Receivable — ${inv.customerName}`,
          debitPaise: 0n,
          creditPaise: total,
        },
      ],
    );

    this.recordAudit(
      store,
      auth.userId,
      'SALES_INVOICE_CANCELLED',
      'SalesInvoice',
      inv.id,
      `Cancelled & reversed ${inv.invoiceNumber}`,
    );
    return inv;
  }

  listCreditNotes(tenantId: string): CreditNoteDto[] {
    return this.getStore(tenantId).creditNotes;
  }

  createCreditNote(
    auth: AuthContext,
    invoiceId: string,
    input: CreditNoteRequest,
  ): CreditNoteDto {
    const store = this.getStore(auth.tenantId);
    const inv = store.salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Sales invoice not found');
    if (inv.status === 'CANCELLED') {
      throw new BadRequestException('Cannot issue a credit note for a cancelled invoice');
    }
    if (!input.lines.length) throw new BadRequestException('At least one return line is required');

    let subtotal = 0n;
    let totalGst = 0n;
    const valuation = this.getStockValuation(auth.tenantId);

    for (const ret of input.lines) {
      if (ret.qty <= 0) continue;
      const origLine = inv.lines.find((l) => l.itemId === ret.itemId);
      if (!origLine) throw new BadRequestException(`Item ${ret.itemId} not on invoice`);
      if (ret.qty > origLine.qty) {
        throw new BadRequestException(`Return qty ${ret.qty} exceeds billed qty ${origLine.qty}`);
      }
      const lineTaxable =
        (BigInt(origLine.taxablePaise) * BigInt(Math.round(ret.qty))) /
        BigInt(Math.round(origLine.qty));
      const lineGst =
        (BigInt(origLine.gstPaise) * BigInt(Math.round(ret.qty))) /
        BigInt(Math.round(origLine.qty));
      subtotal += lineTaxable;
      totalGst += lineGst;

      const stockRow = valuation.find(
        (v) => v.itemId === origLine.itemId && v.branchId === inv.branchId,
      );
      const unitCost = stockRow?.avgUnitCostPaise ?? origLine.unitPricePaise;
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: inv.branchId,
        branchName: inv.branchName,
        itemId: origLine.itemId,
        itemSku: origLine.itemSku,
        itemName: origLine.itemName,
        movementType: 'RETURN',
        qtyDelta: ret.qty,
        unitCostPaise: unitCost,
        totalValuePaise: (BigInt(unitCost) * BigInt(Math.round(ret.qty))).toString(),
        sourceType: 'SALES_ORDER',
        sourceId: inv.id,
        createdAt: new Date().toISOString(),
      });
    }

    const total = subtotal + totalGst;
    if (total <= 0n) throw new BadRequestException('Credit note total must be positive');

    const customer = store.customers.find((c) => c.id === inv.customerId);
    if (customer) {
      const currOut = BigInt(customer.outstandingPaise);
      customer.outstandingPaise = (currOut > total ? currOut - total : 0n).toString();
    }

    const cn: CreditNoteDto = {
      id: randomUUID(),
      creditNoteNumber: `CN-26-${String(store.creditNotes.length + 1).padStart(4, '0')}`,
      salesInvoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customerId,
      customerName: inv.customerName,
      reason: input.reason || 'Sales Return / Credit Note',
      subtotalPaise: subtotal.toString(),
      gstPaise: totalGst.toString(),
      totalPaise: total.toString(),
      createdAt: new Date().toISOString(),
    };
    store.creditNotes.unshift(cn);

    this.postJournal(
      store,
      'REVERSAL',
      cn.id,
      `Credit Note ${cn.creditNoteNumber} against ${inv.invoiceNumber} (${cn.reason})`,
      [
        {
          accountCode: '4000',
          accountName: 'Sales Returns / Credit Notes',
          debitPaise: subtotal,
          creditPaise: 0n,
        },
        ...(totalGst > 0n
          ? [
              {
                accountCode: '2210',
                accountName: 'Output GST Payable (Credit Note)',
                debitPaise: totalGst,
                creditPaise: 0n,
              },
            ]
          : []),
        {
          accountCode: '1200',
          accountName: `Accounts Receivable — ${inv.customerName}`,
          debitPaise: 0n,
          creditPaise: total,
        },
      ],
    );

    this.recordAudit(store, auth.userId, 'CREDIT_NOTE_ISSUED', 'CreditNote', cn.id, cn.creditNoteNumber);
    return cn;
  }

  updateSalesInvoice(
    auth: AuthContext,
    invoiceId: string,
    input: UpdateSalesInvoiceRequest,
  ): SalesInvoiceDto {
    const store = this.getStore(auth.tenantId);
    const inv = store.salesInvoices.find((i) => i.id === invoiceId);
    if (!inv) throw new NotFoundException('Sales invoice not found');
    if (inv.status === 'CANCELLED') {
      throw new BadRequestException('Cannot edit a cancelled invoice');
    }
    if (BigInt(inv.paidPaise) > 0n) {
      throw new BadRequestException(
        'Cannot edit an invoice that already has payments recorded; cancel and re-issue instead',
      );
    }
    if (input.lines.length === 0) {
      throw new BadRequestException('At least one line item is required');
    }

    const prevCustomer = store.customers.find((c) => c.id === inv.customerId);
    const newCustomerId = input.customerId ?? inv.customerId;
    const newCustomer = store.customers.find((c) => c.id === newCustomerId);
    if (!newCustomer) throw new NotFoundException('Customer not found');

    // 1. Return previous stock before checking & issuing updated quantities
    const valBefore = this.getStockValuation(auth.tenantId);
    for (const oldLine of inv.lines) {
      const row = valBefore.find((v) => v.itemId === oldLine.itemId && v.branchId === inv.branchId);
      const unitCost = row?.avgUnitCostPaise ?? oldLine.unitPricePaise;
      const totalVal = BigInt(unitCost) * BigInt(Math.round(oldLine.qty));
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: inv.branchId,
        branchName: inv.branchName,
        itemId: oldLine.itemId,
        itemSku: oldLine.itemSku,
        itemName: oldLine.itemName,
        movementType: 'RETURN',
        qtyDelta: oldLine.qty,
        unitCostPaise: unitCost,
        totalValuePaise: totalVal.toString(),
        sourceType: 'SALES_ORDER',
        sourceId: inv.id,
        createdAt: new Date().toISOString(),
      });
    }

    // 2. Reverse old customer AR
    if (prevCustomer) {
      const oldTotal = BigInt(inv.totalPaise);
      const curOut = BigInt(prevCustomer.outstandingPaise);
      prevCustomer.outstandingPaise = (curOut > oldTotal ? curOut - oldTotal : 0n).toString();
    }

    // 3. Recompute updated lines & check stock
    const valuation = this.getStockValuation(auth.tenantId);
    let subtotal = 0n;
    let totalGst = 0n;
    const newLines = input.lines.map((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      if (!item) throw new NotFoundException(`Item ${l.itemId} not found`);
      if (l.qty <= 0) throw new BadRequestException('Quantity must be positive');

      const stockRow = valuation.find((v) => v.itemId === item.id && v.branchId === inv.branchId);
      const onHand = stockRow?.qtyOnHand ?? 0;
      if (onHand < l.qty) {
        throw new BadRequestException(
          `Insufficient stock for ${item.name}: on-hand ${onHand}, requested ${l.qty}`,
        );
      }

      const unitPrice = BigInt(l.unitPricePaise);
      const gross = unitPrice * BigInt(Math.round(l.qty));
      const discBps = BigInt(l.discountBps ?? 0);
      if (auth.role !== 'owner' && Number(discBps) > store.policySettings.maxSalesDiscountPct * 100) {
        throw new BadRequestException(
          `Discount ${Number(discBps) / 100}% on ${item.name} exceeds company policy limit of ${store.policySettings.maxSalesDiscountPct}%. Ask an Owner to approve.`,
        );
      }
      const discount = (gross * discBps) / 10000n;
      const taxable = gross - discount;
      const gst = (taxable * BigInt(item.gstRateBps)) / 10000n;
      const lineTotal = taxable + gst;

      subtotal += taxable;
      totalGst += gst;

      return {
        id: randomUUID(),
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        hsnCode: item.hsnCode ?? '90189099',
        qty: l.qty,
        unitPricePaise: unitPrice.toString(),
        discountBps: Number(discBps),
        gstRateBps: item.gstRateBps,
        taxablePaise: taxable.toString(),
        gstPaise: gst.toString(),
        lineTotalPaise: lineTotal.toString(),
        avgCostPaise: stockRow?.avgUnitCostPaise ?? '0',
      };
    });

    const newTotal = subtotal + totalGst;
    newCustomer.outstandingPaise = (BigInt(newCustomer.outstandingPaise) + newTotal).toString();

    for (const l of newLines) {
      const costUnit = BigInt(l.avgCostPaise);
      const costVal = -(costUnit * BigInt(Math.round(l.qty)));
      store.stockMovements.unshift({
        id: randomUUID(),
        branchId: inv.branchId,
        branchName: inv.branchName,
        itemId: l.itemId,
        itemSku: l.itemSku,
        itemName: l.itemName,
        movementType: 'ISSUE',
        qtyDelta: -l.qty,
        unitCostPaise: l.avgCostPaise,
        totalValuePaise: costVal.toString(),
        sourceType: 'SALES_ORDER',
        sourceId: inv.id,
        createdAt: new Date().toISOString(),
      });
    }

    inv.customerId = newCustomer.id;
    inv.customerName = newCustomer.name;
    inv.customerGstin = newCustomer.gstin;
    if (input.invoiceDate) inv.invoiceDate = input.invoiceDate;
    inv.subtotalPaise = subtotal.toString();
    inv.gstPaise = totalGst.toString();
    inv.totalPaise = newTotal.toString();
    inv.lines = newLines.map(({ avgCostPaise: _c, ...rest }) => rest);

    this.recordAudit(
      store,
      auth.userId,
      'SALES_INVOICE_UPDATED',
      'SalesInvoice',
      inv.id,
      `Updated ${inv.invoiceNumber} -> ${newCustomer.name} (${newTotal.toString()} p)`,
    );
    return inv;
  }

  getGstSummary(tenantId: string): GstSummaryDto {
    const store = this.getStore(tenantId);
    const activeSales = store.salesInvoices.filter((s) => s.status !== 'CANCELLED');
    const outTaxable = activeSales.reduce((s, i) => s + BigInt(i.subtotalPaise), 0n);
    const outGst = activeSales.reduce((s, i) => s + BigInt(i.gstPaise), 0n);
    const outTotal = activeSales.reduce((s, i) => s + BigInt(i.totalPaise), 0n);

    const inTaxable = store.invoices.reduce((s, i) => s + BigInt(i.subtotalPaise), 0n);
    const inItc = store.invoices.reduce((s, i) => s + BigInt(i.gstPaise), 0n);
    const inTotal = store.invoices.reduce((s, i) => s + BigInt(i.totalPaise), 0n);

    return {
      outwardTaxablePaise: outTaxable.toString(),
      outwardGstPaise: outGst.toString(),
      outwardTotalPaise: outTotal.toString(),
      outwardCount: activeSales.length,
      inwardTaxablePaise: inTaxable.toString(),
      inwardItcPaise: inItc.toString(),
      inwardTotalPaise: inTotal.toString(),
      inwardCount: store.invoices.length,
      netGstPayablePaise: (outGst - inItc).toString(),
    };
  }

  transferStock(auth: AuthContext, input: TransferStockRequest) {
    const store = this.getStore(auth.tenantId);
    if (input.fromBranchId === input.toBranchId) {
      throw new BadRequestException('Source and destination godowns must be different');
    }
    if (input.qty <= 0) throw new BadRequestException('Transfer quantity must be positive');

    const fromBr = store.branches.find((b) => b.id === input.fromBranchId);
    const toBr = store.branches.find((b) => b.id === input.toBranchId);
    const item = store.items.find((i) => i.id === input.itemId);
    if (!fromBr || !toBr || !item) throw new NotFoundException('Branch or item not found');

    const valuation = this.getStockValuation(auth.tenantId);
    const srcRow = valuation.find((v) => v.itemId === item.id && v.branchId === fromBr.id);
    if (!srcRow || srcRow.qtyOnHand < input.qty) {
      throw new BadRequestException(
        `Insufficient stock in ${fromBr.code}: on-hand ${srcRow?.qtyOnHand ?? 0}, requested ${input.qty}`,
      );
    }

    const transferId = randomUUID();
    const unitCost = BigInt(srcRow.avgUnitCostPaise);
    const val = unitCost * BigInt(Math.round(input.qty));
    const now = new Date().toISOString();

    store.stockMovements.unshift(
      {
        id: randomUUID(),
        branchId: toBr.id,
        branchName: toBr.name,
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        batchNumber: input.batchNumber,
        movementType: 'TRANSFER_IN',
        qtyDelta: input.qty,
        unitCostPaise: srcRow.avgUnitCostPaise,
        totalValuePaise: val.toString(),
        sourceType: 'ADJUSTMENT',
        sourceId: transferId,
        createdAt: now,
      },
      {
        id: randomUUID(),
        branchId: fromBr.id,
        branchName: fromBr.name,
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        batchNumber: input.batchNumber,
        movementType: 'TRANSFER_OUT',
        qtyDelta: -input.qty,
        unitCostPaise: srcRow.avgUnitCostPaise,
        totalValuePaise: (-val).toString(),
        sourceType: 'ADJUSTMENT',
        sourceId: transferId,
        createdAt: now,
      },
    );

    this.recordAudit(
      store,
      auth.userId,
      'STOCK_TRANSFERRED',
      'StockMovement',
      transferId,
      `${input.qty} ${item.baseUnit} ${item.sku}: ${fromBr.code} → ${toBr.code}`,
    );
    return { transferId, status: 'TRANSFERRED' };
  }

  // =========================================================================
  // IAM & OPERATOR PERMISSIONS
  // =========================================================================

  listUsers(tenantId: string): IamUserDto[] {
    return this.getStore(tenantId).users;
  }

  createUser(auth: AuthContext, input: CreateIamUserRequest): IamUserDto {
    if (auth.role !== 'owner') {
      throw new ForbiddenException('Only Owner can create or modify IAM users.');
    }
    const store = this.getStore(auth.tenantId);
    const branch = store.branches.find((b) => b.id === input.branchId);
    const roleDefaults: Record<UserRole, string[]> = {
      owner: ['cockpit', 'quotes', 'po.approve', 'grn.post', 'landed_cost', 'invoice.match', 'tally.export', 'iam.manage'],
      procurement_manager: ['quotes', 'po.create', 'po.approve_limited', 'landed_cost'],
      warehouse_manager: ['grn.post', 'stock.view'],
      accounts_manager: ['invoice.match', 'payment.record', 'landed_cost', 'tally.export'],
      salesperson: ['stock.view'],
      external_ca: ['journals.read', 'tally.export', 'audit.read'],
    };
    const user: IamUserDto = {
      id: randomUUID(),
      fullName: input.fullName,
      email: input.email,
      role: input.role,
      branchId: branch?.id,
      branchName: branch ? branch.name : 'All Branches',
      approvalLimitPaise: input.approvalLimitPaise,
      mfaEnabled: input.mfaEnabled ?? (input.role === 'owner' || input.role === 'external_ca'),
      isActive: true,
      permissions: roleDefaults[input.role] ?? [],
    };
    store.users.push(user);
    this.recordAudit(store, auth.userId, 'IAM_USER_CREATED', 'User', user.id, `${user.fullName} (${user.role})`);
    return user;
  }

  updateUser(auth: AuthContext, userId: string, input: UpdateIamUserRequest): IamUserDto {
    if (auth.role !== 'owner') {
      throw new ForbiddenException('Only Owner can update IAM permissions.');
    }
    const store = this.getStore(auth.tenantId);
    const user = store.users.find((u) => u.id === userId);
    if (!user) throw new NotFoundException('User not found');
    if (input.approvalLimitPaise !== undefined) user.approvalLimitPaise = input.approvalLimitPaise;
    if (input.isActive !== undefined) user.isActive = input.isActive;
    if (input.permissions !== undefined) user.permissions = input.permissions;
    this.recordAudit(store, auth.userId, 'IAM_USER_UPDATED', 'User', user.id, `Updated powers for ${user.fullName}`);
    return user;
  }

  // =========================================================================
  // CRM PIPELINE, SALES QUOTES & ORDERS, POLICY CONTROLS, AND DREAM-AI
  // =========================================================================

  listCrmLeads(tenantId: string): CrmLeadDealDto[] {
    return this.getStore(tenantId).crmLeads;
  }

  createCrmLead(auth: AuthContext, input: CreateCrmLeadDealRequest): CrmLeadDealDto {
    const store = this.getStore(auth.tenantId);
    if (!input.companyName.trim() || !input.contactName.trim() || !input.phone.trim()) {
      throw new BadRequestException('Company name, contact name, and phone are required');
    }
    store.counters.crm += 1;
    const code = `DEAL-26-${String(store.counters.crm).padStart(3, '0')}`;
    const lead: CrmLeadDealDto = {
      id: randomUUID(),
      code,
      companyName: input.companyName.trim(),
      contactName: input.contactName.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || undefined,
      city: input.city?.trim() || 'Mumbai',
      gstin: input.gstin?.trim().toUpperCase() || undefined,
      source: input.source ?? 'DIRECT',
      stage: 'NEW',
      expectedValuePaise: input.expectedValuePaise || '0',
      probabilityPct: input.probabilityPct ?? 25,
      nextFollowUpDate:
        input.nextFollowUpDate || new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      assignedTo: auth.userId,
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    store.crmLeads.unshift(lead);
    this.recordAudit(store, auth.userId, 'CRM_LEAD_CREATED', 'CrmLeadDeal', lead.id, `${lead.code} - ${lead.companyName}`);
    this.persistToDisk();
    return lead;
  }

  updateCrmLeadStage(
    auth: AuthContext,
    leadId: string,
    input: UpdateCrmLeadDealStageRequest,
  ): CrmLeadDealDto {
    const store = this.getStore(auth.tenantId);
    const lead = store.crmLeads.find((l) => l.id === leadId);
    if (!lead) throw new NotFoundException('Lead / Deal not found');
    const stageProb: Record<CrmLeadDealDto['stage'], number> = {
      NEW: 20,
      QUALIFIED: 40,
      QUOTED: 60,
      NEGOTIATION: 80,
      WON: 100,
      LOST: 0,
    };
    lead.stage = input.stage;
    lead.probabilityPct = stageProb[input.stage];
    if (input.notes !== undefined) lead.notes = input.notes.trim() || undefined;
    if (input.nextFollowUpDate !== undefined) lead.nextFollowUpDate = input.nextFollowUpDate;
    this.recordAudit(store, auth.userId, 'CRM_STAGE_UPDATED', 'CrmLeadDeal', lead.id, `${lead.code} moved to ${lead.stage}`);
    this.persistToDisk();
    return lead;
  }

  updateCrmLead(
    auth: AuthContext,
    leadId: string,
    patch: Partial<CreateCrmLeadDealRequest> & { stage?: CrmLeadDealDto['stage'] },
  ): CrmLeadDealDto {
    const store = this.getStore(auth.tenantId);
    const lead = store.crmLeads.find((l) => l.id === leadId);
    if (!lead) throw new NotFoundException('Lead / Deal not found');
    if (patch.companyName !== undefined) lead.companyName = patch.companyName.trim();
    if (patch.contactName !== undefined) lead.contactName = patch.contactName.trim();
    if (patch.phone !== undefined) lead.phone = patch.phone.trim();
    if (patch.email !== undefined) lead.email = patch.email.trim() || undefined;
    if (patch.city !== undefined) lead.city = patch.city.trim();
    if (patch.gstin !== undefined) lead.gstin = patch.gstin.trim().toUpperCase() || undefined;
    if (patch.source !== undefined) lead.source = patch.source;
    if (patch.expectedValuePaise !== undefined) lead.expectedValuePaise = patch.expectedValuePaise;
    if (patch.nextFollowUpDate !== undefined) lead.nextFollowUpDate = patch.nextFollowUpDate;
    if (patch.notes !== undefined) lead.notes = patch.notes.trim() || undefined;
    if (patch.stage !== undefined) {
      lead.stage = patch.stage;
      const stageProb: Record<CrmLeadDealDto['stage'], number> = {
        NEW: 20,
        QUALIFIED: 40,
        QUOTED: 60,
        NEGOTIATION: 80,
        WON: 100,
        LOST: 0,
      };
      lead.probabilityPct = stageProb[patch.stage];
    }
    this.recordAudit(store, auth.userId, 'CRM_LEAD_UPDATED', 'CrmLeadDeal', lead.id, lead.code);
    this.persistToDisk();
    return lead;
  }

  convertCrmLeadToCustomer(auth: AuthContext, leadId: string): { lead: CrmLeadDealDto; customer: CustomerDto } {
    const store = this.getStore(auth.tenantId);
    const lead = store.crmLeads.find((l) => l.id === leadId);
    if (!lead) throw new NotFoundException('Lead / Deal not found');

    if (lead.convertedCustomerId) {
      const existing = store.customers.find((c) => c.id === lead.convertedCustomerId);
      if (existing) return { lead, customer: existing };
    }

    const code = `CUST-${lead.companyName.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'NEW'}${store.customers.length + 1}`;
    const customer: CustomerDto = {
      id: randomUUID(),
      code,
      name: lead.companyName,
      gstin: lead.gstin || '27AAACP0000A1Z5',
      city: lead.city || 'Mumbai',
      creditLimitPaise: '15000000',
      outstandingPaise: '0',
    };
    store.customers.push(customer);
    lead.convertedCustomerId = customer.id;
    if (lead.stage === 'NEW' || lead.stage === 'QUALIFIED') {
      lead.stage = 'QUOTED';
      lead.probabilityPct = 60;
    }
    this.recordAudit(store, auth.userId, 'CRM_CONVERTED_TO_CUSTOMER', 'Customer', customer.id, `Converted ${lead.code} to ${customer.code}`);
    this.persistToDisk();
    return { lead, customer };
  }

  deleteCrmLead(auth: AuthContext, leadId: string): { deleted: boolean } {
    const store = this.getStore(auth.tenantId);
    const idx = store.crmLeads.findIndex((l) => l.id === leadId);
    if (idx === -1) throw new NotFoundException('Lead / Deal not found');
    const [removed] = store.crmLeads.splice(idx, 1);
    this.recordAudit(store, auth.userId, 'CRM_LEAD_DELETED', 'CrmLeadDeal', leadId, removed.code);
    this.persistToDisk();
    return { deleted: true };
  }

  listSalesQuotesOrders(tenantId: string): SalesQuoteOrderDto[] {
    return this.getStore(tenantId).salesQuotesOrders;
  }

  createSalesQuoteOrder(auth: AuthContext, input: CreateSalesQuoteOrderRequest): SalesQuoteOrderDto {
    const store = this.getStore(auth.tenantId);
    const customer = store.customers.find((c) => c.id === input.customerId);
    if (!customer) throw new NotFoundException('Customer not found');
    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');
    if (input.lines.length === 0) throw new BadRequestException('At least one item is required');

    let subtotal = 0n;
    let totalGst = 0n;
    const lines = input.lines.map((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      if (!item) throw new NotFoundException(`Item ${l.itemId} not found`);
      if (l.qty <= 0) throw new BadRequestException('Quantity must be positive');
      const discountPct = l.discountPct ?? 0;
      if (auth.role !== 'owner' && discountPct > store.policySettings.maxSalesDiscountPct) {
        throw new BadRequestException(
          `Discount ${discountPct}% on ${item.name} exceeds policy limit (${store.policySettings.maxSalesDiscountPct}%)`,
        );
      }
      const unitPrice = BigInt(l.unitPricePaise);
      const gross = unitPrice * BigInt(Math.round(l.qty));
      const disc = (gross * BigInt(Math.round(discountPct * 100))) / 10000n;
      const taxable = gross - disc;
      const gst = (taxable * BigInt(item.gstRateBps)) / 10000n;
      const lineTotal = taxable + gst;
      subtotal += taxable;
      totalGst += gst;
      return {
        id: randomUUID(),
        itemId: item.id,
        itemSku: item.sku,
        itemName: item.name,
        hsnCode: item.hsnCode ?? '90189099',
        qty: l.qty,
        unitPricePaise: unitPrice.toString(),
        discountPct,
        gstRateBps: item.gstRateBps,
        lineTotalPaise: lineTotal.toString(),
      };
    });

    store.counters.so += 1;
    const prefix = input.kind === 'QUOTE' ? 'SQ' : 'SO';
    const orderNumber = `${prefix}-26-${String(store.counters.so).padStart(4, '0')}`;
    const doc: SalesQuoteOrderDto = {
      id: randomUUID(),
      orderNumber,
      kind: input.kind,
      status: input.kind === 'QUOTE' ? 'QUOTE_SENT' : 'CONFIRMED',
      customerId: customer.id,
      customerName: customer.name,
      customerGstin: customer.gstin,
      branchId: branch.id,
      dealId: input.dealId,
      validUntil: input.validUntil || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      deliveryDate: input.deliveryDate,
      subtotalPaise: subtotal.toString(),
      gstPaise: totalGst.toString(),
      totalPaise: (subtotal + totalGst).toString(),
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
      lines,
    };
    store.salesQuotesOrders.unshift(doc);
    if (input.dealId) {
      const deal = store.crmLeads.find((d) => d.id === input.dealId);
      if (deal && (deal.stage === 'NEW' || deal.stage === 'QUALIFIED')) {
        deal.stage = 'QUOTED';
        deal.probabilityPct = 60;
      }
    }
    this.recordAudit(store, auth.userId, `${prefix}_CREATED`, 'SalesQuoteOrder', doc.id, `${orderNumber} for ${customer.name}`);
    this.persistToDisk();
    return doc;
  }

  confirmSalesOrder(auth: AuthContext, id: string): SalesQuoteOrderDto {
    const store = this.getStore(auth.tenantId);
    const doc = store.salesQuotesOrders.find((o) => o.id === id);
    if (!doc) throw new NotFoundException('Sales Quote / Order not found');
    doc.kind = 'ORDER';
    doc.status = 'CONFIRMED';
    if (doc.orderNumber.startsWith('SQ-')) {
      doc.orderNumber = doc.orderNumber.replace(/^SQ-/, 'SO-');
    }
    this.recordAudit(store, auth.userId, 'SALES_ORDER_CONFIRMED', 'SalesQuoteOrder', doc.id, doc.orderNumber);
    this.persistToDisk();
    return doc;
  }

  updateSalesQuoteOrder(
    auth: AuthContext,
    id: string,
    patch: { validUntil?: string; deliveryDate?: string; notes?: string },
  ): SalesQuoteOrderDto {
    const store = this.getStore(auth.tenantId);
    const doc = store.salesQuotesOrders.find((o) => o.id === id);
    if (!doc) throw new NotFoundException('Sales Quote / Order not found');
    if (patch.validUntil !== undefined) doc.validUntil = patch.validUntil || undefined;
    if (patch.deliveryDate !== undefined) doc.deliveryDate = patch.deliveryDate || undefined;
    if (patch.notes !== undefined) doc.notes = patch.notes.trim() || undefined;
    this.recordAudit(store, auth.userId, 'SALES_ORDER_UPDATED', 'SalesQuoteOrder', doc.id, doc.orderNumber);
    this.persistToDisk();
    return doc;
  }

  convertSalesOrderToInvoice(
    auth: AuthContext,
    id: string,
    paymentMode: 'CREDIT' | 'CASH' | 'UPI' = 'CREDIT',
  ): { order: SalesQuoteOrderDto; invoice: SalesInvoiceDto } {
    const store = this.getStore(auth.tenantId);
    const doc = store.salesQuotesOrders.find((o) => o.id === id);
    if (!doc) throw new NotFoundException('Sales Quote / Order not found');
    if (doc.linkedInvoiceId) {
      const existing = store.salesInvoices.find((inv) => inv.id === doc.linkedInvoiceId);
      if (existing) return { order: doc, invoice: existing };
    }

    const invoice = this.createSalesInvoice(auth, {
      customerId: doc.customerId,
      branchId: doc.branchId,
      paymentMode,
      lines: doc.lines.map((l) => ({
        itemId: l.itemId,
        qty: l.qty,
        unitPricePaise: l.unitPricePaise,
        discountBps: Math.round(l.discountPct * 100),
      })),
    });

    doc.kind = 'ORDER';
    doc.status = 'INVOICED';
    doc.linkedInvoiceId = invoice.id;
    doc.linkedInvoiceNumber = invoice.invoiceNumber;
    if (doc.dealId) {
      const deal = store.crmLeads.find((d) => d.id === doc.dealId);
      if (deal) {
        deal.stage = 'WON';
        deal.probabilityPct = 100;
      }
    }
    this.persistToDisk();
    return { order: doc, invoice };
  }

  getPolicySettings(tenantId: string): ErpPolicySettingsDto {
    return this.getStore(tenantId).policySettings;
  }

  updatePolicySettings(auth: AuthContext, patch: Partial<ErpPolicySettingsDto>): ErpPolicySettingsDto {
    if (auth.role !== 'owner') {
      throw new ForbiddenException('Only Owner / Director can update company control policies');
    }
    const store = this.getStore(auth.tenantId);
    store.policySettings = {
      ...store.policySettings,
      ...patch,
    };
    this.recordAudit(
      store,
      auth.userId,
      'POLICY_SETTINGS_UPDATED',
      'ErpPolicySettings',
      auth.tenantId,
      `Max disc ${store.policySettings.maxSalesDiscountPct}%, Credit mode ${store.policySettings.creditLimitMode}`,
    );
    this.persistToDisk();
    return store.policySettings;
  }

  getAiInsights(tenantId: string): AiInsightDto[] {
    const store = this.getStore(tenantId);
    const insights: AiInsightDto[] = [];

    const expiringBatches = store.batchLots.filter((b) => b.qtyRemaining > 0 && b.daysToExpiry <= 90);
    if (expiringBatches.length > 0) {
      const first = expiringBatches[0];
      insights.push({
        id: 'insight-fefo',
        severity: first.daysToExpiry <= 45 ? 'CRITICAL' : 'WARNING',
        category: 'INVENTORY',
        title: `${expiringBatches.length} batch(es) nearing expiry`,
        summary: `${first.itemName} (Batch ${first.batchNumber}) has ${first.qtyRemaining} units expiring in ${first.daysToExpiry} days.`,
        recommendedActionLabel: 'Open Stock & FEFO',
        targetTab: 'stock',
      });
    }

    const unpaidSales = store.salesInvoices.filter((s) => s.status !== 'CANCELLED' && s.paymentStatus !== 'PAID');
    if (unpaidSales.length > 0) {
      const totalDuePaise = unpaidSales.reduce(
        (acc, s) => acc + (BigInt(s.totalPaise) - BigInt(s.paidPaise || '0')),
        0n,
      );
      const top = unpaidSales[0];
      const topDueInr = (Number(BigInt(top.totalPaise) - BigInt(top.paidPaise || '0')) / 100).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
      });
      insights.push({
        id: 'insight-ar',
        severity: 'WARNING',
        category: 'RECEIVABLES',
        title: `${unpaidSales.length} unpaid customer invoice(s) — ₹${(Number(totalDuePaise) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        summary: `Largest open bill: ${top.invoiceNumber} (${top.customerName}, ₹${topDueInr} due).`,
        recommendedActionLabel: 'Follow Up in Register',
        targetTab: 'sales',
        whatsappTemplate: `Namaste ${top.customerName}, gentle reminder for Invoice ${top.invoiceNumber} with balance ₹${topDueInr}. Kindly share payment confirmation. - ${store.tenantName}`,
      });
    }

    const pendingPos = store.purchaseOrders.filter((p) => p.status === 'PENDING_APPROVAL');
    if (pendingPos.length > 0) {
      insights.push({
        id: 'insight-po-approval',
        severity: 'INFO',
        category: 'PROCUREMENT',
        title: `${pendingPos.length} Purchase Order(s) awaiting Owner approval`,
        summary: `${pendingPos[0].poNumber} (${pendingPos[0].supplierName}) is above auto-approval limit.`,
        recommendedActionLabel: 'Review Approvals',
        targetTab: 'purchase-orders',
      });
    }

    const activeDeals = store.crmLeads.filter((d) => d.stage !== 'WON' && d.stage !== 'LOST');
    if (activeDeals.length > 0) {
      const pipelinePaise = activeDeals.reduce((acc, d) => acc + BigInt(d.expectedValuePaise || '0'), 0n);
      insights.push({
        id: 'insight-crm',
        severity: 'INFO',
        category: 'CRM',
        title: `${activeDeals.length} active B2B deal(s) worth ₹${(Number(pipelinePaise) / 100).toLocaleString('en-IN')}`,
        summary: `Next follow-up: ${activeDeals[0].companyName} (${activeDeals[0].stage}, ${activeDeals[0].nextFollowUpDate}).`,
        recommendedActionLabel: 'Open CRM Pipeline',
        targetTab: 'crm',
      });
    }

    return insights;
  }

  answerAiQuery(tenantId: string, rawQuery: string): AiQueryResponseDto {
    const store = this.getStore(tenantId);
    const q = rawQuery.toLowerCase();
    const fmt = (paise: bigint | string) =>
      `₹${(Number(BigInt(paise)) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    if (q.includes('pinboard') || q.includes('note') || q.includes('idea')) {
      const notes = store.pinboardNotes;
      return {
        answer: notes.length
          ? `You have ${notes.length} note(s) on your Business Pinboard: ${notes.map((n) => `"${n.title}" (${n.tag})`).join(', ')}. You can send any note straight to DreamAI Task Queue to execute.`
          : 'Your Business Pinboard is empty right now. Click the Pinboard button to jot down ideas or deals.',
        metrics: [{ label: 'Pinboard Notes', value: String(notes.length) }],
      };
    }

    if (q.includes('receivable') || q.includes('owe') || q.includes('due') || q.includes('remind') || q.includes('whatsapp') || q.includes('payment')) {
      const unpaid = store.salesInvoices.filter((s) => s.status !== 'CANCELLED' && s.paymentStatus !== 'PAID');
      const totalDue = unpaid.reduce((acc, s) => acc + (BigInt(s.totalPaise) - BigInt(s.paidPaise || '0')), 0n);
      const top = unpaid[0];
      return {
        answer: unpaid.length
          ? `You have ${unpaid.length} open customer invoice(s) totaling ${fmt(totalDue)}. Top balance: ${top.customerName} (${top.invoiceNumber}).`
          : 'All customer invoices are settled — zero overdue receivables right now.',
        metrics: [
          { label: 'Total Receivables', value: fmt(totalDue) },
          { label: 'Open Invoices', value: String(unpaid.length) },
        ],
        suggestedTab: 'sales',
        suggestedActionLabel: 'Open Sales Register',
        whatsappDraft: top
          ? `Namaste ${top.customerName}, gentle reminder for GST Invoice ${top.invoiceNumber} (Due: ${fmt(BigInt(top.totalPaise) - BigInt(top.paidPaise || '0'))}). Please share UTR/payment update. - ${store.tenantName}`
          : undefined,
      };
    }

    if (q.includes('expir') || q.includes('batch') || q.includes('stock') || q.includes('inventory')) {
      const val = this.getStockValuation(tenantId);
      const totalStock = val.reduce((acc, r) => acc + BigInt(r.totalValuePaise), 0n);
      const expiring = store.batchLots.filter((b) => b.qtyRemaining > 0 && b.daysToExpiry <= 90);
      return {
        answer: expiring.length
          ? `Current stock valuation is ${fmt(totalStock)}. Alert: ${expiring.length} batch(es) expire within 90 days (${expiring[0].itemName}, Batch ${expiring[0].batchNumber} in ${expiring[0].daysToExpiry} days).`
          : `Current stock valuation is ${fmt(totalStock)} across ${val.length} SKU-branch rows. No batches expiring within 90 days.`,
        metrics: [
          { label: 'Stock Value', value: fmt(totalStock) },
          { label: 'Expiring <=90d', value: String(expiring.length) },
        ],
        suggestedTab: 'stock',
        suggestedActionLabel: 'Inspect Stock & FEFO',
      };
    }

    if (q.includes('deal') || q.includes('lead') || q.includes('crm') || q.includes('pipeline') || q.includes('quote')) {
      const openDeals = store.crmLeads.filter((d) => d.stage !== 'WON' && d.stage !== 'LOST');
      const pipelineVal = openDeals.reduce((acc, d) => acc + BigInt(d.expectedValuePaise), 0n);
      const openQuotes = store.salesQuotesOrders.filter((o) => o.status !== 'INVOICED' && o.status !== 'CANCELLED');
      return {
        answer: `CRM has ${openDeals.length} active deal(s) worth ${fmt(pipelineVal)} and ${openQuotes.length} open Sales Quote/Order(s) ready to convert to GST Bills.`,
        metrics: [
          { label: 'Pipeline Value', value: fmt(pipelineVal) },
          { label: 'Open Quotes/Orders', value: String(openQuotes.length) },
        ],
        suggestedTab: 'crm',
        suggestedActionLabel: 'Open CRM & Quotes',
      };
    }

    const reports = this.getAccountingReports(tenantId);
    const dash = this.getOwnerDashboard(tenantId);
    return {
      answer: `Business Snapshot: Net Profit is ${fmt(reports.profitAndLoss.netProfitPaise)}, Receivables ${fmt(reports.balanceSheet.accountsReceivablePaise)}, Payables ${fmt(reports.balanceSheet.accountsPayablePaise)}, and Stock Value ${fmt(dash.totalStockValuationPaise)}. Ask me about receivables, expiring batches, deals, or WhatsApp reminders.`,
      metrics: [
        { label: 'Net Profit', value: fmt(reports.profitAndLoss.netProfitPaise) },
        { label: 'Receivables', value: fmt(reports.balanceSheet.accountsReceivablePaise) },
        { label: 'Payables', value: fmt(reports.balanceSheet.accountsPayablePaise) },
      ],
      suggestedTab: 'cockpit',
      suggestedActionLabel: 'Open Owner Cockpit',
    };
  }

  // =========================================================================
  // OPERATING EXPENSES, DEBIT NOTES, DISPATCH CHALLANS, OPS DESK & PROFITABILITY
  // =========================================================================

  listOperatingExpenses(tenantId: string): OperatingExpenseDto[] {
    return this.getStore(tenantId).operatingExpenses;
  }

  updateOperatingExpense(
    auth: AuthContext,
    id: string,
    patch: Partial<CreateOperatingExpenseRequest>,
  ): OperatingExpenseDto {
    const store = this.getStore(auth.tenantId);
    const exp = store.operatingExpenses.find((e) => e.id === id);
    if (!exp) throw new NotFoundException('Operating expense not found');
    if (patch.category !== undefined) exp.category = patch.category;
    if (patch.costCentre !== undefined) exp.costCentre = patch.costCentre.trim();
    if (patch.vendorOrPayee !== undefined) exp.vendorOrPayee = patch.vendorOrPayee.trim();
    if (patch.billRef !== undefined) exp.billRef = patch.billRef.trim() || undefined;
    if (patch.expenseDate !== undefined) exp.expenseDate = patch.expenseDate;
    if (patch.paymentMode !== undefined) exp.paymentMode = patch.paymentMode;
    if (patch.notes !== undefined) exp.notes = patch.notes.trim() || undefined;
    if (patch.amountPaise !== undefined || patch.gstPaise !== undefined) {
      const amt = BigInt(patch.amountPaise ?? exp.amountPaise);
      const gst = BigInt(patch.gstPaise ?? exp.gstPaise);
      exp.amountPaise = amt.toString();
      exp.gstPaise = gst.toString();
      exp.totalPaise = (amt + gst).toString();
    }
    this.recordAudit(store, auth.userId, 'EXPENSE_UPDATED', 'OperatingExpense', exp.id, exp.voucherNumber);
    this.persistToDisk();
    return exp;
  }

  createOperatingExpense(auth: AuthContext, input: CreateOperatingExpenseRequest): OperatingExpenseDto {
    const store = this.getStore(auth.tenantId);
    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');
    const amount = BigInt(input.amountPaise || '0');
    const gst = BigInt(input.gstPaise || '0');
    if (amount <= 0n) throw new BadRequestException('Expense amount must be positive');
    const total = amount + gst;

    store.counters.exp += 1;
    const voucherNumber = `EXP-26-${String(store.counters.exp).padStart(4, '0')}`;
    const exp: OperatingExpenseDto = {
      id: randomUUID(),
      voucherNumber,
      category: input.category,
      branchId: branch.id,
      branchName: branch.name,
      costCentre: input.costCentre?.trim() || branch.code,
      vendorOrPayee: input.vendorOrPayee.trim(),
      billRef: input.billRef?.trim() || undefined,
      expenseDate: input.expenseDate || new Date().toISOString().slice(0, 10),
      amountPaise: amount.toString(),
      gstPaise: gst.toString(),
      totalPaise: total.toString(),
      paymentMode: input.paymentMode,
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    store.operatingExpenses.unshift(exp);

    const creditAcc =
      input.paymentMode === 'PAYABLE'
        ? { code: '2100', name: 'Accounts Payable (Expenses)' }
        : { code: '1110', name: 'Bank / Cash Account' };

    const lines: JournalLineInput[] = [
      {
        accountCode: '5200',
        accountName: `Operating Expense (${input.category})`,
        debitPaise: amount,
        creditPaise: 0n,
      },
    ];
    if (gst > 0n) {
      lines.push({
        accountCode: '1210',
        accountName: 'Input GST Credit',
        debitPaise: gst,
        creditPaise: 0n,
      });
    }
    lines.push({
      accountCode: creditAcc.code,
      accountName: creditAcc.name,
      debitPaise: 0n,
      creditPaise: total,
    });
    this.postJournal(store, 'MANUAL_JV', exp.id, `${voucherNumber} — ${input.category} (${exp.vendorOrPayee})`, lines);
    this.recordAudit(store, auth.userId, 'EXPENSE_POSTED', 'OperatingExpense', exp.id, `${voucherNumber} (${exp.costCentre})`);
    this.persistToDisk();
    return exp;
  }

  listPurchaseReturns(tenantId: string): PurchaseReturnDto[] {
    return this.getStore(tenantId).purchaseReturns;
  }

  createPurchaseReturn(auth: AuthContext, input: CreatePurchaseReturnRequest): PurchaseReturnDto {
    const store = this.getStore(auth.tenantId);
    const supplier = store.suppliers.find((s) => s.id === input.supplierId);
    if (!supplier) throw new NotFoundException('Supplier not found');
    const branch = store.branches.find((b) => b.id === input.branchId);
    if (!branch) throw new NotFoundException('Branch not found');
    const item = store.items.find((i) => i.id === input.itemId);
    if (!item) throw new NotFoundException('Item not found');
    if (input.qty <= 0) throw new BadRequestException('Quantity must be positive');

    const unitCost = BigInt(input.unitCostPaise || '0');
    const base = unitCost * BigInt(Math.round(input.qty));
    const gst = (base * BigInt(item.gstRateBps)) / 10000n;
    const total = base + gst;

    store.counters.pr += 1;
    const debitNoteNumber = `DN-26-${String(store.counters.pr).padStart(4, '0')}`;
    const pr: PurchaseReturnDto = {
      id: randomUUID(),
      debitNoteNumber,
      supplierId: supplier.id,
      supplierName: supplier.name,
      branchId: branch.id,
      itemId: item.id,
      itemName: item.name,
      qty: input.qty,
      unitCostPaise: unitCost.toString(),
      gstPaise: gst.toString(),
      totalPaise: total.toString(),
      reason: input.reason,
      createdAt: new Date().toISOString(),
    };
    store.purchaseReturns.unshift(pr);

    store.stockMovements.push({
      id: randomUUID(),
      branchId: branch.id,
      branchName: branch.name,
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      movementType: 'RETURN',
      qtyDelta: -Math.abs(input.qty),
      unitCostPaise: unitCost.toString(),
      totalValuePaise: (-base).toString(),
      sourceType: 'PURCHASE_RETURN',
      sourceId: pr.id,
      createdAt: new Date().toISOString(),
    });

    this.postJournal(store, 'MANUAL_JV', pr.id, `Purchase Return ${debitNoteNumber} to ${supplier.name}`, [
      { accountCode: '2100', accountName: 'Accounts Payable (Debit Note)', debitPaise: total, creditPaise: 0n },
      { accountCode: '1300', accountName: 'Inventory Asset (Stock Returned)', debitPaise: 0n, creditPaise: base },
      ...(gst > 0n
        ? [{ accountCode: '1210', accountName: 'Input GST Reversal', debitPaise: 0n, creditPaise: gst }]
        : []),
    ]);

    this.recordAudit(store, auth.userId, 'DEBIT_NOTE_POSTED', 'PurchaseReturn', pr.id, `${debitNoteNumber} (${input.reason})`);
    this.persistToDisk();
    return pr;
  }

  listDispatchChallans(tenantId: string): DispatchChallanDto[] {
    return this.getStore(tenantId).dispatchChallans;
  }

  createDispatchChallan(auth: AuthContext, input: CreateDispatchChallanRequest): DispatchChallanDto {
    const store = this.getStore(auth.tenantId);
    const inv = store.salesInvoices.find((i) => i.id === input.salesInvoiceId);
    if (!inv) throw new NotFoundException('Sales invoice not found');

    store.counters.dc += 1;
    const challanNumber = `DC-26-${String(store.counters.dc).padStart(4, '0')}`;
    const dc: DispatchChallanDto = {
      id: randomUUID(),
      challanNumber,
      salesInvoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: inv.customerName,
      branchId: inv.branchId,
      carrierName: input.carrierName.trim(),
      trackingNumber: input.trackingNumber.trim(),
      vehicleNumber: input.vehicleNumber?.trim() || undefined,
      ewayBillNumber: input.ewayBillNumber?.trim() || undefined,
      status: 'DISPATCHED',
      dispatchedAt: new Date().toISOString(),
    };
    store.dispatchChallans.unshift(dc);
    this.recordAudit(store, auth.userId, 'DISPATCH_CREATED', 'DispatchChallan', dc.id, `${challanNumber} -> ${inv.invoiceNumber}`);
    this.persistToDisk();
    return dc;
  }

  markChallanDelivered(auth: AuthContext, challanId: string, podNotes?: string): DispatchChallanDto {
    const store = this.getStore(auth.tenantId);
    const dc = store.dispatchChallans.find((d) => d.id === challanId);
    if (!dc) throw new NotFoundException('Dispatch Challan not found');
    dc.status = 'DELIVERED';
    dc.deliveredAt = new Date().toISOString();
    dc.podNotes = podNotes?.trim() || 'Delivered & signed at customer gate';
    this.recordAudit(store, auth.userId, 'POD_CONFIRMED', 'DispatchChallan', dc.id, dc.challanNumber);
    this.persistToDisk();
    return dc;
  }

  getUnifiedOperationsDesk(tenantId: string): UnifiedOpsItemDto[] {
    const store = this.getStore(tenantId);
    const board: UnifiedOpsItemDto[] = [];

    for (const o of store.salesQuotesOrders) {
      if (o.status === 'INVOICED' || o.status === 'CANCELLED') continue;
      board.push({
        id: `ops-so-${o.id}`,
        refNumber: o.orderNumber,
        flow: 'ORDER_TO_CASH',
        partyName: o.customerName,
        stageLabel: o.kind === 'QUOTE' ? 'Sales Quote Sent' : 'Confirmed Sales Order',
        ownerRole: 'Sales / Billing',
        amountPaise: o.totalPaise,
        nextActionLabel: o.kind === 'QUOTE' ? 'Confirm / Convert to Bill' : 'Generate GST Bill',
        targetTab: 'crm:orders',
        updatedAt: o.createdAt,
      });
    }

    for (const inv of store.salesInvoices) {
      if (inv.status === 'CANCELLED') continue;
      const challan = store.dispatchChallans.find((d) => d.salesInvoiceId === inv.id);
      if (inv.paymentStatus !== 'PAID' || !challan || challan.status !== 'DELIVERED') {
        board.push({
          id: `ops-inv-${inv.id}`,
          refNumber: inv.invoiceNumber,
          flow: 'ORDER_TO_CASH',
          partyName: inv.customerName,
          stageLabel: !challan
            ? 'Billed · Ready for Dispatch'
            : challan.status === 'DISPATCHED'
              ? `In Transit (${challan.challanNumber})`
              : `Delivered · Payment ${inv.paymentStatus}`,
          ownerRole: !challan ? 'Warehouse / Dispatch' : 'Accounts / Collections',
          amountPaise: inv.totalPaise,
          nextActionLabel: !challan ? 'Create Dispatch Challan' : 'Collect / View Bill',
          targetTab: !challan ? 'ops-desk' : 'sales:register',
          exceptionText: inv.paymentStatus === 'UNPAID' ? 'Payment Pending' : undefined,
          updatedAt: inv.createdAt,
        });
      }
    }

    for (const po of store.purchaseOrders) {
      if (po.status === 'RECEIVED' || po.status === 'CANCELLED') continue;
      board.push({
        id: `ops-po-${po.id}`,
        refNumber: po.poNumber,
        flow: 'PROCURE_TO_PAY',
        partyName: po.supplierName,
        stageLabel: po.status === 'PENDING_APPROVAL' ? 'Awaiting Owner Approval' : `PO ${po.status}`,
        ownerRole: po.status === 'PENDING_APPROVAL' ? 'Owner / Director' : 'Warehouse / Receiving',
        amountPaise: po.totalPaise,
        nextActionLabel: po.status === 'PENDING_APPROVAL' ? 'Approve PO' : 'Receive Goods (GRN)',
        targetTab: po.status === 'PENDING_APPROVAL' ? 'purchase-orders' : 'grn',
        exceptionText: po.status === 'PENDING_APPROVAL' ? 'Approval Gate' : undefined,
        updatedAt: po.createdAt,
      });
    }

    return board.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getProfitabilityReport(tenantId: string): ProfitabilityReportDto {
    const store = this.getStore(tenantId);
    const valByKey = new Map(
      this.getStockValuation(tenantId).map((v) => [`${v.itemId}:${v.branchId}`, BigInt(v.avgUnitCostPaise || '0')]),
    );
    const skuMap = new Map<
      string,
      { itemId: string; sku: string; itemName: string; qtySold: number; rev: bigint; cogs: bigint }
    >();
    const custMap = new Map<
      string,
      { customerId: string; customerName: string; invoiceCount: number; rev: bigint; cogs: bigint }
    >();

    for (const inv of store.salesInvoices) {
      if (inv.status === 'CANCELLED') continue;
      let invCogs = 0n;
      for (const ln of inv.lines) {
        const unitCost = valByKey.get(`${ln.itemId}:${inv.branchId}`) ?? 0n;
        const lineCogs = unitCost * BigInt(Math.round(ln.qty));
        const lineRev = BigInt(ln.taxablePaise);
        invCogs += lineCogs;

        const existingSku = skuMap.get(ln.itemId) ?? {
          itemId: ln.itemId,
          sku: ln.itemSku,
          itemName: ln.itemName,
          qtySold: 0,
          rev: 0n,
          cogs: 0n,
        };
        existingSku.qtySold += ln.qty;
        existingSku.rev += lineRev;
        existingSku.cogs += lineCogs;
        skuMap.set(ln.itemId, existingSku);
      }

      const existingCust = custMap.get(inv.customerId) ?? {
        customerId: inv.customerId,
        customerName: inv.customerName,
        invoiceCount: 0,
        rev: 0n,
        cogs: 0n,
      };
      existingCust.invoiceCount += 1;
      existingCust.rev += BigInt(inv.subtotalPaise);
      existingCust.cogs += invCogs;
      custMap.set(inv.customerId, existingCust);
    }

    const totalOperatingExpensePaise = store.operatingExpenses
      .reduce((acc, e) => acc + BigInt(e.amountPaise), 0n)
      .toString();

    return {
      skuProfitability: Array.from(skuMap.values()).map((r) => {
        const gp = r.rev - r.cogs;
        const marginPct = r.rev > 0n ? Number((gp * 10000n) / r.rev) / 100 : 0;
        return {
          itemId: r.itemId,
          sku: r.sku,
          itemName: r.itemName,
          qtySold: r.qtySold,
          revenuePaise: r.rev.toString(),
          cogsPaise: r.cogs.toString(),
          grossProfitPaise: gp.toString(),
          marginPct,
        };
      }),
      customerProfitability: Array.from(custMap.values()).map((c) => {
        const gp = c.rev - c.cogs;
        const marginPct = c.rev > 0n ? Number((gp * 10000n) / c.rev) / 100 : 0;
        return {
          customerId: c.customerId,
          customerName: c.customerName,
          invoiceCount: c.invoiceCount,
          revenuePaise: c.rev.toString(),
          cogsPaise: c.cogs.toString(),
          grossProfitPaise: gp.toString(),
          marginPct,
        };
      }),
      totalOperatingExpensePaise,
    };
  }

  // =========================================================================
  // PREDICTIVE ANALYTICS, TARGETS, EOQ/ABC MODELS & STATEFUL AI AGENT
  // =========================================================================

  updateBusinessTargets(auth: AuthContext, patch: Partial<BusinessTargetDto>): BusinessTargetDto {
    if (auth.role !== 'owner' && auth.role !== 'accounts_manager') {
      throw new ForbiddenException('Only Owner or Accounts Manager can update business targets');
    }
    const store = this.getStore(auth.tenantId);
    store.businessTargets = { ...store.businessTargets, ...patch };
    this.recordAudit(
      store,
      auth.userId,
      'TARGETS_UPDATED',
      'BusinessTarget',
      auth.tenantId,
      `Monthly rev target: ${store.businessTargets.monthlyRevenueTargetPaise} p, Margin target: ${store.businessTargets.grossMarginTargetPct}%`,
    );
    this.persistToDisk();
    return store.businessTargets;
  }

  getForecastAnalytics(tenantId: string): ForecastAnalyticsDto {
    const store = this.getStore(tenantId);
    const reports = this.getAccountingReports(tenantId);
    const prof = this.getProfitabilityReport(tenantId);
    const val = this.getStockValuation(tenantId);

    const currentRev = BigInt(reports.profitAndLoss.salesRevenuePaise || '0');
    const totalCogs = prof.skuProfitability.reduce((acc, r) => acc + BigInt(r.cogsPaise), 0n);
    const totalSkuRev = prof.skuProfitability.reduce((acc, r) => acc + BigInt(r.revenuePaise), 0n);
    const actualGrossMarginPct =
      totalSkuRev > 0n ? Number(((totalSkuRev - totalCogs) * 10000n) / totalSkuRev) / 100 : 20.0;

    // Weighted CRM pipeline uplift
    const weightedPipeline = store.crmLeads
      .filter((l) => l.stage !== 'LOST' && l.stage !== 'WON')
      .reduce(
        (acc, l) =>
          acc + (BigInt(l.expectedValuePaise || '0') * BigInt(l.probabilityPct || 0)) / 100n,
        0n,
      );

    // Linear regression over 3 historical baseline months + current live month
    const baseInr = Math.max(180000, Number(currentRev) / 100 || 180000);
    const histRevInr = [
      Math.round(baseInr * 0.72),
      Math.round(baseInr * 0.84),
      Math.round(baseInr * 0.93),
      Math.max(Math.round(Number(currentRev) / 100), Math.round(baseInr)),
    ];
    const n = histRevInr.length;
    const sumX = (n * (n - 1)) / 2;
    const sumY = histRevInr.reduce((a, b) => a + b, 0);
    const sumXY = histRevInr.reduce((a, y, x) => a + x * y, 0);
    const sumX2 = histRevInr.reduce((a, _y, x) => a + x * x, 0);
    const denom = n * sumX2 - sumX * sumX;
    const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const intercept = (sumY - slope * sumX) / n;
    const slopePct = histRevInr[0] > 0 ? Math.round((slope / histRevInr[0]) * 1000) / 10 : 8.5;

    const targetRevPaise = store.businessTargets.monthlyRevenueTargetPaise;
    const pipelineMonthlyBoostInr = Number(weightedPipeline) / 100 / 3;
    const labels = ['Sep', 'Oct', 'Nov', 'Dec (Now)', 'Jan (Est)', 'Feb (Est)', 'Mar (Est)'];
    const series = labels.map((label, idx) => {
      const regValInr = Math.max(0, Math.round(intercept + slope * idx + (idx >= 4 ? pipelineMonthlyBoostInr * 0.45 : 0)));
      const forecastPaise = String(regValInr * 100);
      const cashInr = Math.round(regValInr * (actualGrossMarginPct / 100) - Number(prof.totalOperatingExpensePaise) / 100);
      return {
        label,
        actualRevenuePaise: idx < 4 ? String(histRevInr[idx] * 100) : undefined,
        forecastRevenuePaise: forecastPaise,
        targetRevenuePaise: targetRevPaise,
        projectedCashflowPaise: String(cashInr * 100),
      };
    });

    const next30 = BigInt(series[4].forecastRevenuePaise);
    const next90 = BigInt(series[4].forecastRevenuePaise) + BigInt(series[5].forecastRevenuePaise) + BigInt(series[6].forecastRevenuePaise);

    // Cash runway
    const cashBank = BigInt(reports.balanceSheet.cashAndBankPaise || '0');
    const rawDaily = BigInt(prof.totalOperatingExpensePaise || '3500000') / 30n;
    const dailyOpEx = rawDaily > 1000n ? rawDaily : 1000n;
    const cashRunwayDays = cashBank > 0n ? Number(cashBank / dailyOpEx) : 45;

    // ABC Classification + EOQ + Stockout Prediction
    const totalStockVal = val.reduce((acc, r) => acc + BigInt(r.totalValuePaise), 0n);
    const sortedVal = [...val].sort((a, b) => Number(BigInt(b.totalValuePaise) - BigInt(a.totalValuePaise)));
    let runningShare = 0;
    const inventoryForecast: InventoryForecastRowDto[] = sortedVal.map((row) => {
      const share = totalStockVal > 0n ? Number((BigInt(row.totalValuePaise) * 10000n) / totalStockVal) / 100 : 0;
      runningShare += share;
      const abcClass: 'A' | 'B' | 'C' = runningShare <= 75 ? 'A' : runningShare <= 95 ? 'B' : 'C';

      const soldQty = store.salesInvoices
        .filter((s) => s.status !== 'CANCELLED')
        .flatMap((s) => s.lines)
        .filter((l) => l.itemId === row.itemId)
        .reduce((a, l) => a + l.qty, 0);
      const avgDailyDemand = Math.max(0.5, Math.round(((soldQty || 12) / 30) * 10) / 10);
      const daysOfStockLeft = Math.round(row.qtyOnHand / avgDailyDemand);
      // EOQ = sqrt((2 * annualDemand * orderCost) / holdingCostPerUnit)
      const annualDemand = avgDailyDemand * 365;
      const unitCostInr = Math.max(50, Number(row.avgUnitCostPaise || '25000') / 100);
      const recommendedEoqQty = Math.max(
        10,
        Math.round(Math.sqrt((2 * annualDemand * 350) / (unitCostInr * 0.18))),
      );
      const stockoutRisk: 'HIGH' | 'MEDIUM' | 'LOW' =
        daysOfStockLeft <= 20 ? 'HIGH' : daysOfStockLeft <= 45 ? 'MEDIUM' : 'LOW';

      return {
        itemId: row.itemId,
        sku: row.sku,
        itemName: row.name,
        abcClass,
        qtyOnHand: row.qtyOnHand,
        avgDailyDemand,
        daysOfStockLeft,
        recommendedEoqQty,
        stockoutRisk,
      };
    });

    // ML / Statistical Recommendations
    const recommendations: MlRecommendationDto[] = [];
    const highRiskItem = inventoryForecast.find((i) => i.stockoutRisk !== 'LOW') ?? inventoryForecast[0];
    if (highRiskItem) {
      recommendations.push({
        id: 'ml-eoq-reorder',
        modelName: 'Smart Reorder',
        confidencePct: 91,
        title: `Reorder ${highRiskItem.recommendedEoqQty} units of ${highRiskItem.itemName}`,
        rationale: `High-priority item selling ~${highRiskItem.avgDailyDemand} units/day (${highRiskItem.daysOfStockLeft} days of stock left).`,
        expectedImpactText: 'Prevents stockout & keeps shelves balanced',
        suggestedCommand: `Reorder ${highRiskItem.recommendedEoqQty} ${highRiskItem.itemName}`,
      });
    }

    const revGapPaise = BigInt(targetRevPaise) - currentRev;
    if (revGapPaise > 0n) {
      recommendations.push({
        id: 'ml-rev-target',
        modelName: 'Sales Goal Tracker',
        confidencePct: 86,
        title: `Close ₹${(Number(revGapPaise) / 100).toLocaleString('en-IN')} gap to monthly goal`,
        rationale: `Open enquiries & deals hold ₹${(Number(weightedPipeline) / 100).toLocaleString('en-IN')} in likely business. Converting active quotes puts next month near ₹${(Number(next30) / 100).toLocaleString('en-IN')}.`,
        expectedImpactText: `+${slopePct}% monthly growth trend`,
        suggestedCommand: `Create quote for Apollo City Hospital 15 Nitrile Gloves`,
      });
    }

    recommendations.push({
      id: 'ml-expense-ctrl',
      modelName: 'Expense Watch',
      confidencePct: 88,
      title: 'Keep branch expenses within profit margin',
      rationale: `Current Gross Margin is ${actualGrossMarginPct.toFixed(1)}% vs goal ${store.businessTargets.grossMarginTargetPct}%. Keep monthly expenses under ₹${(Number(store.businessTargets.maxOperatingExpensePaise) / 100).toLocaleString('en-IN')}.`,
      expectedImpactText: 'Protects monthly net profit',
      suggestedCommand: `Record electricity expense Adani Electricity 1500`,
    });

    return {
      targets: store.businessTargets,
      currentMonthRevenuePaise: currentRev.toString(),
      projectedNext30DaysPaise: next30.toString(),
      projectedNext90DaysPaise: next90.toString(),
      regressionSlopePctPerMonth: slopePct,
      weightedPipelinePaise: weightedPipeline.toString(),
      actualGrossMarginPct,
      actualOperatingExpensePaise: prof.totalOperatingExpensePaise,
      cashRunwayDays,
      series,
      inventoryForecast,
      recommendations,
    };
  }

  listAiRuns(tenantId: string): AiActionRunDto[] {
    return this.getStore(tenantId).aiRuns;
  }

  getAiRunStats(tenantId: string): AiActionStatsDto {
    const runs = this.getStore(tenantId).aiRuns;
    return {
      totalRuns: runs.length,
      executedCount: runs.filter((r) => r.status === 'EXECUTED').length,
      proposedCount: runs.filter((r) => r.status === 'PROPOSED').length,
      humanEditedCount: runs.filter((r) => r.actorType === 'HUMAN_EDITED').length,
    };
  }

  proposeAiAction(
    auth: AuthContext,
    prompt: string,
    autoExecute = false,
  ): AiActionRunDto {
    const store = this.getStore(auth.tenantId);
    const p = prompt.trim();
    const low = p.toLowerCase();
    store.counters.ai += 1;
    const runNumber = `AI-RUN-${String(store.counters.ai).padStart(4, '0')}`;

    let actionType: AiActionType = 'CREATE_CRM_LEAD';
    let summary = '';
    let confidencePct = 89;
    let payload: Record<string, string | number> = {};

    const numMatch = p.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i);
    const extractedNumber = numMatch ? Number(numMatch[1].replace(/,/g, '')) : 0;

    if (low.includes('target')) {
      actionType = 'UPDATE_TARGET';
      const targetInr = extractedNumber >= 1000 ? extractedNumber : 500000;
      summary = `Update monthly revenue target to ₹${targetInr.toLocaleString('en-IN')}`;
      confidencePct = 94;
      payload = { monthlyRevenueTargetInr: targetInr, grossMarginTargetPct: store.businessTargets.grossMarginTargetPct };
    } else if (low.includes('expense') || low.includes('rent') || low.includes('electricity') || low.includes('fuel')) {
      actionType = 'RECORD_EXPENSE';
      const category = low.includes('rent')
        ? 'RENT'
        : low.includes('fuel')
          ? 'FUEL'
          : low.includes('freight')
            ? 'FREIGHT'
            : 'ELECTRICITY';
      const amountInr = extractedNumber > 0 ? extractedNumber : 2500;
      const vendor = p.replace(/record|expense|electricity|rent|fuel|freight|₹|\d[\d,]*/gi, '').trim() || 'Utility Vendor';
      summary = `Post ${category} expense of ₹${amountInr.toLocaleString('en-IN')} (${vendor})`;
      confidencePct = 91;
      payload = { category, vendorOrPayee: vendor, amountInr, paymentMode: 'BANK' };
    } else if (low.includes('reorder') || low.includes('purchase') || low.includes('po ')) {
      actionType = 'CREATE_REORDER_PO';
      const matchedItem = store.items.find((i) => low.includes(i.name.split(' ')[0].toLowerCase())) ?? store.items[0];
      const qty = extractedNumber > 0 && extractedNumber < 5000 ? extractedNumber : 50;
      summary = `Draft Purchase Order for ${qty} × ${matchedItem.name}`;
      confidencePct = 92;
      payload = {
        supplierId: store.suppliers[0]?.id ?? '',
        supplierName: store.suppliers[0]?.name ?? 'MedLine',
        itemId: matchedItem.id,
        itemName: matchedItem.name,
        qty,
        unitPriceInr: 240,
      };
    } else if (low.includes('quote') || low.includes('order')) {
      actionType = 'CREATE_SALES_QUOTE';
      const matchedCust = store.customers.find((c) => low.includes(c.name.split(' ')[0].toLowerCase())) ?? store.customers[0];
      const matchedItem = store.items.find((i) => low.includes(i.name.split(' ')[0].toLowerCase())) ?? store.items[0];
      const qty = extractedNumber > 0 && extractedNumber < 5000 ? extractedNumber : 10;
      summary = `Create Sales Quote for ${matchedCust.name} (${qty} × ${matchedItem.name})`;
      confidencePct = 90;
      payload = {
        customerId: matchedCust.id,
        customerName: matchedCust.name,
        itemId: matchedItem.id,
        itemName: matchedItem.name,
        qty,
        unitPriceInr: 320,
      };
    } else if (low.includes('dispatch') || low.includes('challan')) {
      actionType = 'CREATE_DISPATCH';
      const latestInv = store.salesInvoices[0];
      summary = latestInv
        ? `Issue Dispatch Challan for ${latestInv.invoiceNumber} (${latestInv.customerName})`
        : 'Issue Dispatch Challan for latest invoice';
      confidencePct = 88;
      payload = {
        salesInvoiceId: latestInv?.id ?? '',
        invoiceNumber: latestInv?.invoiceNumber ?? '',
        carrierName: 'BlueDart Surface',
        trackingNumber: `LR-${Math.floor(100000 + Math.random() * 900000)}`,
      };
    } else {
      actionType = 'CREATE_CRM_LEAD';
      const cleanName = p.replace(/^(add|create)\s+(lead|deal)\s*/i, '').replace(/(?:₹|rs\.?|inr)\s*[\d,]+/gi, '').trim() || 'Metro Care Hospital';
      const expectedInr = extractedNumber >= 1000 ? extractedNumber : 85000;
      summary = `Create CRM Lead "${cleanName}" (Est. ₹${expectedInr.toLocaleString('en-IN')})`;
      confidencePct = 87;
      payload = {
        companyName: cleanName,
        contactName: 'Purchase Manager',
        phone: '+91 98200 00000',
        city: 'Mumbai',
        expectedInr,
      };
    }

    const run: AiActionRunDto = {
      id: randomUUID(),
      runNumber,
      actionType,
      prompt: p,
      summary,
      status: 'PROPOSED',
      actorType: 'DREAM_AI',
      confidencePct,
      payload,
      createdAt: new Date().toISOString(),
    };
    store.aiRuns.unshift(run);
    this.recordAudit(store, auth.userId, 'AI_ACTION_PROPOSED', 'AiActionRun', run.id, `${runNumber}: ${summary}`);
    this.persistToDisk();

    if (autoExecute) {
      return this.executeAiRun(auth, run.id);
    }
    return run;
  }

  updateAiRunPayload(
    auth: AuthContext,
    runId: string,
    payloadPatch: Record<string, string | number>,
  ): AiActionRunDto {
    const store = this.getStore(auth.tenantId);
    const run = store.aiRuns.find((r) => r.id === runId);
    if (!run) throw new NotFoundException('AI action run not found');
    if (run.status === 'EXECUTED') {
      throw new BadRequestException('Already executed AI runs cannot be edited');
    }
    run.payload = { ...run.payload, ...payloadPatch };
    run.actorType = 'HUMAN_EDITED';
    run.editedByUser = auth.userId;
    this.recordAudit(store, auth.userId, 'AI_ACTION_HUMAN_EDITED', 'AiActionRun', run.id, run.runNumber);
    this.persistToDisk();
    return run;
  }

  executeAiRun(auth: AuthContext, runId: string): AiActionRunDto {
    const store = this.getStore(auth.tenantId);
    const run = store.aiRuns.find((r) => r.id === runId);
    if (!run) throw new NotFoundException('AI action run not found');
    if (run.status === 'EXECUTED') return run;

    const branchId = store.branches[0]?.id ?? '';
    const p = run.payload;
    let resultRef = '';

    if (run.actionType === 'CREATE_CRM_LEAD') {
      const lead = this.createCrmLead(auth, {
        companyName: String(p.companyName || 'New Prospect'),
        contactName: String(p.contactName || 'Purchase Head'),
        phone: String(p.phone || '+91 98200 00000'),
        city: String(p.city || 'Mumbai'),
        expectedValuePaise: String(Math.round(Number(p.expectedInr || 50000) * 100)),
      });
      resultRef = lead.code;
    } else if (run.actionType === 'CREATE_SALES_QUOTE') {
      const q = this.createSalesQuoteOrder(auth, {
        kind: 'QUOTE',
        customerId: String(p.customerId || store.customers[0]?.id),
        branchId,
        lines: [
          {
            itemId: String(p.itemId || store.items[0]?.id),
            qty: Number(p.qty || 10),
            unitPricePaise: String(Math.round(Number(p.unitPriceInr || 320) * 100)),
            discountPct: 0,
          },
        ],
      });
      resultRef = q.orderNumber;
    } else if (run.actionType === 'CREATE_REORDER_PO') {
      const quote = this.createQuote(auth, {
        supplierId: String(p.supplierId || store.suppliers[0]?.id),
        quoteNumber: `AI-QT-${store.counters.ai}`,
        validUntil: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
        lines: [
          {
            itemId: String(p.itemId || store.items[0]?.id),
            qty: Number(p.qty || 50),
            unitPricePaise: String(Math.round(Number(p.unitPriceInr || 240) * 100)),
          },
        ],
      });
      this.approveQuote(auth, quote.id);
      const po = this.createPoFromQuote(auth, { quoteId: quote.id, branchId });
      resultRef = po.poNumber;
    } else if (run.actionType === 'RECORD_EXPENSE') {
      const exp = this.createOperatingExpense(auth, {
        category: (String(p.category || 'ELECTRICITY') as OperatingExpenseDto['category']),
        branchId,
        vendorOrPayee: String(p.vendorOrPayee || 'Utility Vendor'),
        amountPaise: String(Math.round(Number(p.amountInr || 1000) * 100)),
        gstPaise: '0',
        paymentMode: (String(p.paymentMode || 'BANK') as 'BANK' | 'CASH' | 'UPI' | 'PAYABLE'),
      });
      resultRef = exp.voucherNumber;
    } else if (run.actionType === 'CREATE_DISPATCH') {
      const invId = String(p.salesInvoiceId || store.salesInvoices[0]?.id || '');
      if (!invId) throw new BadRequestException('No sales invoice available to dispatch');
      const dc = this.createDispatchChallan(auth, {
        salesInvoiceId: invId,
        carrierName: String(p.carrierName || 'BlueDart Surface'),
        trackingNumber: String(p.trackingNumber || `LR-${Date.now().toString().slice(-6)}`),
      });
      resultRef = dc.challanNumber;
    } else if (run.actionType === 'UPDATE_TARGET') {
      this.updateBusinessTargets(auth, {
        monthlyRevenueTargetPaise: String(Math.round(Number(p.monthlyRevenueTargetInr || 500000) * 100)),
        grossMarginTargetPct: Number(p.grossMarginTargetPct || 22),
      });
      resultRef = 'TARGETS';
    }

    run.status = 'EXECUTED';
    run.resultRef = resultRef;
    run.executedAt = new Date().toISOString();
    this.recordAudit(
      store,
      auth.userId,
      'AI_ACTION_EXECUTED',
      'AiActionRun',
      run.id,
      `${run.runNumber} (${run.actorType}) -> ${resultRef}`,
    );
    this.persistToDisk();
    return run;
  }

  rejectAiRun(auth: AuthContext, runId: string): AiActionRunDto {
    const store = this.getStore(auth.tenantId);
    const run = store.aiRuns.find((r) => r.id === runId);
    if (!run) throw new NotFoundException('AI action run not found');
    run.status = 'REJECTED';
    this.recordAudit(store, auth.userId, 'AI_ACTION_REJECTED', 'AiActionRun', run.id, run.runNumber);
    this.persistToDisk();
    return run;
  }

  getCustomerItemPriceHistory(
    tenantId: string,
    customerId: string,
    itemId: string,
  ): CustomerItemPriceHistoryDto {
    const store = this.getStore(tenantId);
    const customer = store.customers.find((c) => c.id === customerId);
    const item = store.items.find((i) => i.id === itemId);
    const history: CustomerItemPriceHistoryDto['history'] = [];

    for (const inv of store.salesInvoices) {
      if (inv.status === 'CANCELLED' || inv.customerId !== customerId) continue;
      for (const ln of inv.lines) {
        if (ln.itemId !== itemId) continue;
        history.push({
          invoiceNumber: inv.invoiceNumber,
          date: inv.invoiceDate,
          qty: ln.qty,
          ratePaise: ln.unitPricePaise,
          discountPct: (ln.discountBps ?? 0) / 100,
        });
      }
    }

    const latest = history[0];
    return {
      customerId,
      customerName: customer?.name ?? 'Customer',
      itemId,
      itemName: item?.name ?? 'Item',
      lastRatePaise: latest?.ratePaise ?? item?.sellingPricePaise,
      lastDiscountPct: latest?.discountPct ?? 0,
      lastInvoiceNumber: latest?.invoiceNumber,
      lastSoldDate: latest?.date,
      history: history.slice(0, 5),
    };
  }

  listPinboardNotes(tenantId: string): PinboardNoteDto[] {
    return this.getStore(tenantId).pinboardNotes;
  }

  createPinboardNote(auth: AuthContext, input: CreatePinboardNoteRequest): PinboardNoteDto {
    const store = this.getStore(auth.tenantId);
    const note: PinboardNoteDto = {
      id: randomUUID(),
      title: input.title.trim() || 'Business Note',
      body: input.body.trim(),
      tag: input.tag ?? 'IDEA',
      color: input.color ?? 'amber',
      x: input.x ?? 40 + (store.pinboardNotes.length % 3) * 260,
      y: input.y ?? 40 + Math.floor(store.pinboardNotes.length / 3) * 180,
      updatedAt: new Date().toISOString(),
    };
    store.pinboardNotes.unshift(note);
    this.persistToDisk();
    return note;
  }

  updatePinboardNote(
    auth: AuthContext,
    noteId: string,
    patch: UpdatePinboardNoteRequest,
  ): PinboardNoteDto {
    const store = this.getStore(auth.tenantId);
    const note = store.pinboardNotes.find((n) => n.id === noteId);
    if (!note) throw new NotFoundException('Pinboard note not found');
    if (patch.title !== undefined) note.title = patch.title.trim();
    if (patch.body !== undefined) note.body = patch.body.trim();
    if (patch.tag !== undefined) note.tag = patch.tag;
    if (patch.color !== undefined) note.color = patch.color;
    if (patch.x !== undefined) note.x = patch.x;
    if (patch.y !== undefined) note.y = patch.y;
    note.updatedAt = new Date().toISOString();
    this.persistToDisk();
    return note;
  }

  deletePinboardNote(auth: AuthContext, noteId: string): { deleted: boolean } {
    const store = this.getStore(auth.tenantId);
    const idx = store.pinboardNotes.findIndex((n) => n.id === noteId);
    if (idx === -1) throw new NotFoundException('Pinboard note not found');
    store.pinboardNotes.splice(idx, 1);
    this.persistToDisk();
    return { deleted: true };
  }

  listNotifications(tenantId: string): NotificationItemDto[] {
    const store = this.getStore(tenantId);
    const list: NotificationItemDto[] = [];
    const now = new Date().toISOString();

    for (const po of store.purchaseOrders) {
      if (po.status === 'PENDING_APPROVAL') {
        list.push({
          id: `notif-po-${po.id}`,
          severity: 'URGENT',
          category: 'APPROVAL',
          title: `PO Approval Needed: ${po.poNumber}`,
          detail: `${po.supplierName} — ₹${(Number(po.totalPaise) / 100).toLocaleString('en-IN')}`,
          targetTab: 'purchase-orders',
          createdAt: po.createdAt,
        });
      }
    }

    for (const inv of store.salesInvoices) {
      if (inv.status !== 'CANCELLED' && inv.paymentStatus !== 'PAID') {
        const due = BigInt(inv.totalPaise) - BigInt(inv.paidPaise || '0');
        list.push({
          id: `notif-ar-${inv.id}`,
          severity: 'WARNING',
          category: 'PAYMENT',
          title: `Payment Pending: ${inv.invoiceNumber}`,
          detail: `${inv.customerName} owes ₹${(Number(due) / 100).toLocaleString('en-IN')}`,
          targetTab: 'sales:register',
          createdAt: inv.createdAt,
        });
      }
    }

    for (const b of store.batchLots) {
      if (b.qtyRemaining > 0 && b.daysToExpiry <= 90) {
        list.push({
          id: `notif-fefo-${b.id}`,
          severity: b.daysToExpiry <= 45 ? 'URGENT' : 'WARNING',
          category: 'STOCK',
          title: `Expiring Batch: ${b.batchNumber}`,
          detail: `${b.itemName} (${b.qtyRemaining} units left, ${b.daysToExpiry} days to expiry)`,
          targetTab: 'stock',
          createdAt: now,
        });
      }
    }

    for (const lead of store.crmLeads) {
      if (lead.stage === 'NEGOTIATION') {
        list.push({
          id: `notif-crm-${lead.id}`,
          severity: 'INFO',
          category: 'CRM',
          title: `Follow Up Deal: ${lead.companyName}`,
          detail: `${lead.code} · Est. ₹${(Number(lead.expectedValuePaise) / 100).toLocaleString('en-IN')} · Due ${lead.nextFollowUpDate}`,
          targetTab: 'crm',
          createdAt: lead.createdAt,
        });
      }
    }

    return list;
  }

  // =========================================================================
  // SEED DATA (REALISTIC INDIAN B2B DISTRIBUTOR)
  // =========================================================================

  private createSeedStore(): TenantStore {
    const branchHq: BranchDto = {
      id: '00000000-0000-0000-0000-000000000011',
      code: 'MUM-HQ',
      name: 'Mumbai Andheri Hub',
      address: 'MIDC Cross Rd B, Andheri East, Mumbai 400093',
      isDefault: true,
    };
    const branchPune: BranchDto = {
      id: '00000000-0000-0000-0000-000000000012',
      code: 'PUN-WH',
      name: 'Pune Chakan Warehouse',
      address: 'Phase II Industrial Area, Chakan, Pune 410501',
      isDefault: false,
    };

    const sup1: SupplierDto = {
      id: '00000000-0000-0000-0000-000000000021',
      code: 'SUP-MED01',
      name: 'MedLine Healthcare Pvt Ltd',
      gstin: '27AAACM9876E1Z2',
      phone: '+91 22 4012 8800',
      email: 'dispatch@medlineindia.in',
      paymentDays: 30,
      tallyName: 'MedLine Healthcare Pvt Ltd',
    };
    const sup2: SupplierDto = {
      id: '00000000-0000-0000-0000-000000000022',
      code: 'SUP-STE02',
      name: 'SterilePack Surgicals LLP',
      gstin: '24AABFS4412K1Z8',
      phone: '+91 79 2658 1190',
      email: 'orders@sterilepack.co.in',
      paymentDays: 45,
      tallyName: 'SterilePack Surgicals LLP',
    };

    const item1: ItemDto = {
      id: '00000000-0000-0000-0000-000000000031',
      sku: 'SURG-GLV-NIT-M',
      name: 'Nitrile Examination Gloves (Box/100)',
      hsnCode: '40151900',
      baseUnit: 'BOX',
      gstRateBps: 1200,
      sellingPricePaise: '32000',
      mrpPaise: '39000',
      trackBatch: true,
      weightGrams: 620,
      volumeCm3: 1800,
      tallyName: 'Nitrile Gloves Box 100',
    };
    const item2: ItemDto = {
      id: '00000000-0000-0000-0000-000000000032',
      sku: 'SURG-CAN-20G',
      name: 'IV Cannula 20G with Wings (Pack/50)',
      hsnCode: '90183930',
      baseUnit: 'PACK',
      gstRateBps: 1200,
      sellingPricePaise: '62000',
      mrpPaise: '75000',
      trackBatch: true,
      weightGrams: 410,
      volumeCm3: 1250,
      tallyName: 'IV Cannula 20G Pack 50',
    };
    const item3: ItemDto = {
      id: '00000000-0000-0000-0000-000000000033',
      sku: 'SURG-GAZ-10X10',
      name: 'Sterile Gauze Swabs 10x10cm (Pack/100)',
      hsnCode: '30059040',
      baseUnit: 'PACK',
      gstRateBps: 500,
      sellingPricePaise: '18500',
      mrpPaise: '22500',
      trackBatch: true,
      weightGrams: 350,
      volumeCm3: 2200,
      tallyName: 'Sterile Gauze Swabs 10x10',
    };

    const quote1Id = '00000000-0000-0000-0000-000000000041';
    const quote2Id = '00000000-0000-0000-0000-000000000042';
    const po1Id = '00000000-0000-0000-0000-000000000051';
    const po2Id = '00000000-0000-0000-0000-000000000052';
    const grn1Id = '00000000-0000-0000-0000-000000000061';

    const now = new Date().toISOString();

    const store: TenantStore = {
      tenantName: 'Apex MedSupply Distributors Pvt Ltd',
      branches: [branchHq, branchPune],
      users: [
        {
          id: '00000000-0000-0000-0000-000000000101',
          fullName: 'Rajesh Sharma',
          email: 'rajesh@apexmed.in',
          role: 'owner',
          branchName: 'All Branches',
          approvalLimitPaise: '1000000000',
          mfaEnabled: true,
          isActive: true,
          permissions: ['cockpit', 'quotes', 'po.approve', 'grn.post', 'landed_cost', 'invoice.match', 'tally.export', 'iam.manage'],
        },
        {
          id: '00000000-0000-0000-0000-000000000102',
          fullName: 'Priya Nair',
          email: 'priya@apexmed.in',
          role: 'procurement_manager',
          branchId: branchHq.id,
          branchName: branchHq.name,
          approvalLimitPaise: '5000000', // ₹50,000
          mfaEnabled: true,
          isActive: true,
          permissions: ['quotes', 'po.create', 'po.approve_limited', 'landed_cost'],
        },
        {
          id: '00000000-0000-0000-0000-000000000103',
          fullName: 'Vikram Patel',
          email: 'vikram@apexmed.in',
          role: 'warehouse_manager',
          branchId: branchPune.id,
          branchName: branchPune.name,
          approvalLimitPaise: '0',
          mfaEnabled: false,
          isActive: true,
          permissions: ['grn.post', 'stock.view'],
        },
        {
          id: '00000000-0000-0000-0000-000000000104',
          fullName: 'Anita Desai',
          email: 'anita@apexmed.in',
          role: 'accounts_manager',
          branchName: 'All Branches',
          approvalLimitPaise: '2500000', // ₹25,000
          mfaEnabled: true,
          isActive: true,
          permissions: ['invoice.match', 'payment.record', 'landed_cost', 'tally.export'],
        },
        {
          id: '00000000-0000-0000-0000-000000000106',
          fullName: 'CA Suresh Mehta',
          email: 'suresh.ca@mehtaassociates.in',
          role: 'external_ca',
          branchName: 'All Branches (Read-Only)',
          approvalLimitPaise: '0',
          mfaEnabled: true,
          isActive: true,
          accessExpiresAt: '2027-03-31',
          permissions: ['journals.read', 'tally.export', 'audit.read'],
        },
      ],
      suppliers: [sup1, sup2],
      customers: [
        {
          id: '00000000-0000-0000-0000-000000000201',
          code: 'CUST-APO01',
          name: 'Apollo City Hospital & Trauma',
          gstin: '27AAACA8821B1Z9',
          phone: '+91 22 6120 4400',
          city: 'Mumbai',
          creditLimitPaise: '25000000', // ₹2,50,000
          outstandingPaise: '0',
        },
        {
          id: '00000000-0000-0000-0000-000000000202',
          code: 'CUST-LIF02',
          name: 'LifeCare Medicals & Surgicals',
          gstin: '27AABFL3310M1Z4',
          phone: '+91 20 2566 9100',
          city: 'Pune',
          creditLimitPaise: '10000000', // ₹1,00,000
          outstandingPaise: '0',
        },
        {
          id: '00000000-0000-0000-0000-000000000203',
          code: 'CUST-SAH03',
          name: 'Sahyadri Diagnostic Clinics',
          gstin: '27AADCS7741P1Z1',
          phone: '+91 22 2890 1122',
          city: 'Thane',
          creditLimitPaise: '15000000', // ₹1,50,000
          outstandingPaise: '0',
        },
      ],
      items: [item1, item2, item3],
      quotes: [
        {
          id: quote1Id,
          supplierId: sup1.id,
          supplierName: sup1.name,
          quoteNumber: 'QT-MED-2026-014',
          version: 1,
          status: 'APPROVED',
          validUntil: '2026-12-31',
          leadTimeDays: 3,
          freightTerms: 'Ex-Works Bhiwandi (Freight Extra)',
          extractedByAi: true,
          lines: [
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              qty: 100,
              unitPricePaise: '24500', // ₹245.00
              gstRateBps: 1200,
            },
            {
              id: randomUUID(),
              itemId: item2.id,
              itemSku: item2.sku,
              itemName: item2.name,
              qty: 50,
              unitPricePaise: '48000', // ₹480.00
              gstRateBps: 1200,
            },
          ],
          totalBasePaise: '4850000', // ₹48,500.00
          estimatedFreightPaise: '185000', // ₹1,850.00
          totalLandedPaise: '5035000',
          createdAt: now,
        },
        {
          id: quote2Id,
          supplierId: sup2.id,
          supplierName: sup2.name,
          quoteNumber: 'QT-STE-2026-089',
          version: 1,
          status: 'APPROVED',
          validUntil: '2026-12-25',
          leadTimeDays: 5,
          freightTerms: 'FOR Mumbai (Includes Transit Insurance)',
          extractedByAi: false,
          lines: [
            {
              id: randomUUID(),
              itemId: item3.id,
              itemSku: item3.sku,
              itemName: item3.name,
              qty: 200,
              unitPricePaise: '14000', // ₹140.00
              gstRateBps: 500,
            },
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              qty: 100,
              unitPricePaise: '25200', // ₹252.00
              gstRateBps: 1200,
            },
          ],
          totalBasePaise: '5320000', // ₹53,200.00
          estimatedFreightPaise: '0',
          totalLandedPaise: '5320000',
          createdAt: now,
        },
      ],
      purchaseOrders: [
        {
          id: po1Id,
          branchId: branchHq.id,
          branchName: branchHq.name,
          supplierId: sup1.id,
          supplierName: sup1.name,
          poNumber: 'PO-2026-0001',
          quoteId: quote1Id,
          quoteVersion: 1,
          status: 'RECEIVED',
          totalPaise: '4850000',
          createdById: '00000000-0000-0000-0000-000000000102',
          approvedById: '00000000-0000-0000-0000-000000000101',
          approvedAt: now,
          version: 2,
          lines: [
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              orderedQty: 100,
              receivedQty: 100,
              unitPricePaise: '24500',
              gstRateBps: 1200,
            },
            {
              id: randomUUID(),
              itemId: item2.id,
              itemSku: item2.sku,
              itemName: item2.name,
              orderedQty: 50,
              receivedQty: 50,
              unitPricePaise: '48000',
              gstRateBps: 1200,
            },
          ],
          createdAt: now,
        },
        {
          id: po2Id,
          branchId: branchPune.id,
          branchName: branchPune.name,
          supplierId: sup2.id,
          supplierName: sup2.name,
          poNumber: 'PO-2026-0002',
          quoteId: quote2Id,
          quoteVersion: 1,
          status: 'PENDING_APPROVAL',
          totalPaise: '5320000', // ₹53,200 (exceeds ₹50,000 PM limit -> requires Owner)
          createdById: '00000000-0000-0000-0000-000000000102',
          version: 1,
          lines: [
            {
              id: randomUUID(),
              itemId: item3.id,
              itemSku: item3.sku,
              itemName: item3.name,
              orderedQty: 200,
              receivedQty: 0,
              unitPricePaise: '14000',
              gstRateBps: 500,
            },
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              orderedQty: 100,
              receivedQty: 0,
              unitPricePaise: '25200',
              gstRateBps: 1200,
            },
          ],
          createdAt: now,
        },
      ],
      goodsReceipts: [
        {
          id: grn1Id,
          branchId: branchHq.id,
          branchName: branchHq.name,
          poId: po1Id,
          poNumber: 'PO-2026-0001',
          grnNumber: 'GRN-2026-0001',
          status: 'POSTED',
          provisional: false,
          receivedAt: now,
          version: 1,
          lines: [
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              acceptedQty: 100,
              rejectedQty: 0,
              unitPricePaise: '24500',
              batchNumber: 'B-NIT-2611',
              expiryDate: '2029-11-30',
            },
            {
              id: randomUUID(),
              itemId: item2.id,
              itemSku: item2.sku,
              itemName: item2.name,
              acceptedQty: 50,
              rejectedQty: 0,
              unitPricePaise: '48000',
              batchNumber: 'B-IVC-2609',
              expiryDate: '2029-09-30',
            },
          ],
          totalBasePaise: '4850000',
          landedCostAllocatedPaise: '185000',
        },
      ],
      stockMovements: [
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item1.id,
          itemSku: item1.sku,
          itemName: item1.name,
          batchNumber: 'B-NIT-2611',
          movementType: 'RECEIPT',
          qtyDelta: 100,
          unitCostPaise: '24500',
          totalValuePaise: '2450000',
          sourceType: 'GRN',
          sourceId: grn1Id,
          createdAt: now,
        },
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item2.id,
          itemSku: item2.sku,
          itemName: item2.name,
          batchNumber: 'B-IVC-2609',
          movementType: 'RECEIPT',
          qtyDelta: 50,
          unitCostPaise: '48000',
          totalValuePaise: '2400000',
          sourceType: 'GRN',
          sourceId: grn1Id,
          createdAt: now,
        },
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item1.id,
          itemSku: item1.sku,
          itemName: item1.name,
          batchNumber: 'B-NIT-2611',
          movementType: 'LANDED_COST_ADJUST',
          qtyDelta: 0,
          unitCostPaise: '25434',
          totalValuePaise: '93454',
          sourceType: 'LANDED_COST',
          sourceId: '00000000-0000-0000-0000-000000000071',
          createdAt: now,
        },
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item2.id,
          itemSku: item2.sku,
          itemName: item2.name,
          batchNumber: 'B-IVC-2609',
          movementType: 'LANDED_COST_ADJUST',
          qtyDelta: 0,
          unitCostPaise: '49830',
          totalValuePaise: '91546',
          sourceType: 'LANDED_COST',
          sourceId: '00000000-0000-0000-0000-000000000071',
          createdAt: now,
        },
      ],
      landedCosts: [
        {
          id: '00000000-0000-0000-0000-000000000071',
          grnId: grn1Id,
          grnNumber: 'GRN-2026-0001',
          allocationMethod: 'VALUE',
          totalChargesPaise: '185000',
          itcEligiblePaise: '0',
          stockCapitalizedPaise: '185000',
          status: 'POSTED',
          charges: [
            {
              id: randomUUID(),
              chargeType: 'FREIGHT',
              amountPaise: '145000',
              isItcEligible: false,
              description: 'Inbound road freight Bhiwandi → Andheri',
            },
            {
              id: randomUUID(),
              chargeType: 'LOADING_HANDLING',
              amountPaise: '40000',
              isItcEligible: false,
              description: 'Unloading & bay handling',
            },
          ],
          lineAllocations: [
            {
              lineId: randomUUID(),
              itemId: item1.id,
              itemName: item1.name,
              allocatedChargePaise: '93454',
              newUnitCostPaise: '25434',
            },
            {
              lineId: randomUUID(),
              itemId: item2.id,
              itemName: item2.name,
              allocatedChargePaise: '91546',
              newUnitCostPaise: '49830',
            },
          ],
          createdAt: now,
        },
      ],
      invoices: [
        {
          id: randomUUID(),
          supplierId: sup1.id,
          supplierName: sup1.name,
          poId: po1Id,
          poNumber: 'PO-2026-0001',
          invoiceNumber: 'INV/ML/26-27/0412',
          invoiceDate: '2026-12-08',
          dueDate: '2027-01-07',
          subtotalPaise: '4850000',
          gstPaise: '582000',
          totalPaise: '5432000',
          paidPaise: '0',
          matchStatus: 'MATCHED',
          paymentStatus: 'UNPAID',
          createdAt: now,
        },
      ],
      salesInvoices: [],
      creditNotes: [],
      batchLots: [
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item1.id,
          itemSku: item1.sku,
          itemName: item1.name,
          batchNumber: 'B-NIT-2611',
          expiryDate: '2027-02-15',
          qtyRemaining: 100,
          unitCostPaise: '25434',
          daysToExpiry: 67,
        },
        {
          id: randomUUID(),
          branchId: branchHq.id,
          branchName: branchHq.name,
          itemId: item2.id,
          itemSku: item2.sku,
          itemName: item2.name,
          batchNumber: 'B-IVC-2609',
          expiryDate: '2029-09-30',
          qtyRemaining: 50,
          unitCostPaise: '49830',
          daysToExpiry: 1025,
        },
      ],
      crmLeads: [
        {
          id: '00000000-0000-0000-0000-000000000501',
          code: 'DEAL-26-001',
          companyName: 'Nanavati Super Specialty Hospital',
          contactName: 'Dr. Rohan Kulkarni',
          phone: '+91 98204 55120',
          email: 'purchase@nanavatihealth.in',
          city: 'Mumbai',
          gstin: '27AAACN4412M1Z8',
          source: 'REFERRAL',
          stage: 'NEGOTIATION',
          expectedValuePaise: '18500000',
          probabilityPct: 80,
          nextFollowUpDate: '2026-12-12',
          assignedTo: 'owner@dreamerp.local',
          notes: 'Annual rate contract for Nitrile Gloves & IV Cannula',
          createdAt: now,
        },
        {
          id: '00000000-0000-0000-0000-000000000502',
          code: 'DEAL-26-002',
          companyName: 'Ruby Hall Clinic Pune',
          contactName: 'Sneha Deshmukh',
          phone: '+91 98220 77411',
          city: 'Pune',
          source: 'INDIAMART',
          stage: 'QUALIFIED',
          expectedValuePaise: '9200000',
          probabilityPct: 40,
          nextFollowUpDate: '2026-12-14',
          assignedTo: 'sales@dreamerp.local',
          notes: 'Requested sample pack of Sterile Gauze Swabs',
          createdAt: now,
        },
        {
          id: '00000000-0000-0000-0000-000000000503',
          code: 'DEAL-26-003',
          companyName: 'Jupiter Hospital Thane',
          contactName: 'Vikram Joshi',
          phone: '+91 98192 33001',
          city: 'Thane',
          gstin: '27AAACJ8821B1Z2',
          source: 'WHATSAPP',
          stage: 'NEW',
          expectedValuePaise: '6400000',
          probabilityPct: 20,
          nextFollowUpDate: '2026-12-13',
          assignedTo: 'sales@dreamerp.local',
          createdAt: now,
        },
      ],
      salesQuotesOrders: [
        {
          id: '00000000-0000-0000-0000-000000000601',
          orderNumber: 'SQ-26-0001',
          kind: 'QUOTE',
          status: 'QUOTE_SENT',
          customerId: '00000000-0000-0000-0000-000000000201',
          customerName: 'Apollo City Hospital & Trauma',
          customerGstin: '27AAACA8821B1Z9',
          branchId: branchHq.id,
          validUntil: '2026-12-25',
          subtotalPaise: '320000',
          gstPaise: '38400',
          totalPaise: '358400',
          notes: 'Repeat monthly consumables quote',
          createdAt: now,
          lines: [
            {
              id: randomUUID(),
              itemId: item1.id,
              itemSku: item1.sku,
              itemName: item1.name,
              hsnCode: item1.hsnCode ?? '40151900',
              qty: 10,
              unitPricePaise: '32000',
              discountPct: 0,
              gstRateBps: item1.gstRateBps,
              lineTotalPaise: '358400',
            },
          ],
        },
      ],
      policySettings: {
        poAutoApprovalLimitPaise: '5000000',
        maxSalesDiscountPct: 12,
        creditLimitMode: 'BLOCK',
        requireHsnOnInvoice: true,
        defaultPaymentTermsDays: 30,
      },
      businessTargets: {
        monthlyRevenueTargetPaise: '25000000', // ₹2,50,000
        grossMarginTargetPct: 22,
        maxOperatingExpensePaise: '6000000', // ₹60,000
        targetCollectionDays: 21,
      },
      aiRuns: [],
      pinboardNotes: [
        {
          id: '00000000-0000-0000-0000-000000000801',
          title: 'Nanavati Annual Rate Contract',
          body: 'Quote ₹305/box on Nitrile Gloves if order >= 200 boxes before Friday.',
          tag: 'DEAL',
          color: 'purple',
          x: 36,
          y: 36,
          updatedAt: now,
        },
        {
          id: '00000000-0000-0000-0000-000000000802',
          title: 'Check MedLine Freight Discount',
          body: 'Ask MedLine Healthcare for 2% freight rebate on POs above ₹50,000.',
          tag: 'SUPPLIER',
          color: 'amber',
          x: 320,
          y: 36,
          updatedAt: now,
        },
        {
          id: '00000000-0000-0000-0000-000000000803',
          title: 'Q1 Hospital Outreach Goal',
          body: 'Add 5 new diagnostic clinics in Pune & Thane with 21-day credit limit.',
          tag: 'TARGET',
          color: 'green',
          x: 604,
          y: 36,
          updatedAt: now,
        },
      ],
      operatingExpenses: [
        {
          id: '00000000-0000-0000-0000-000000000701',
          voucherNumber: 'EXP-26-0001',
          category: 'RENT',
          branchId: branchHq.id,
          branchName: branchHq.name,
          costCentre: 'MUM-HQ',
          vendorOrPayee: 'Andheri Industrial Estate Trust',
          billRef: 'RENT-DEC-26',
          expenseDate: '2026-12-01',
          amountPaise: '3500000',
          gstPaise: '630000',
          totalPaise: '4130000',
          paymentMode: 'BANK',
          notes: 'Monthly godown & dispatch bay rent',
          createdAt: now,
        },
      ],
      purchaseReturns: [],
      dispatchChallans: [],
      journals: [],
      auditLogs: [
        {
          id: randomUUID(),
          actorId: '00000000-0000-0000-0000-000000000101',
          action: 'LANDED_COST_POSTED',
          entityType: 'LandedCostAllocation',
          entityId: '00000000-0000-0000-0000-000000000071',
          reason: 'Allocated ₹1,850.00 inbound freight & handling by VALUE',
          createdAt: now,
        },
      ],
      idempotencyCache: new Map(),
      counters: { po: 2, grn: 1, jv: 0, inv: 0, crm: 3, so: 1, exp: 1, pr: 0, dc: 0, ai: 0 },
    };

    // Post initial balanced journals for seeded GRN & Landed Cost
    this.postJournal(store, 'GRN', grn1Id, 'Goods Receipt GRN-2026-0001 (PO-2026-0001)', [
      {
        accountCode: '1300',
        accountName: 'Inventory Asset (Stock-in-Hand)',
        debitPaise: 4850000n,
        creditPaise: 0n,
      },
      {
        accountCode: '2110',
        accountName: 'GRN Clearing / Unbilled Payables',
        debitPaise: 0n,
        creditPaise: 4850000n,
      },
    ]);
    this.postJournal(
      store,
      'LANDED_COST',
      '00000000-0000-0000-0000-000000000071',
      'Landed cost allocation (VALUE) on GRN-2026-0001',
      [
        {
          accountCode: '1300',
          accountName: 'Inventory Asset (Landed Cost Capitalized)',
          debitPaise: 185000n,
          creditPaise: 0n,
        },
        {
          accountCode: '2120',
          accountName: 'Freight & Clearing Charges Payable',
          debitPaise: 0n,
          creditPaise: 185000n,
        },
      ],
    );

    return store;
  }
}
