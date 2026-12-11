export type UserRole =
  | 'owner'
  | 'procurement_manager'
  | 'warehouse_manager'
  | 'accounts_manager'
  | 'salesperson'
  | 'external_ca';

export type AllocationMethod = 'VALUE' | 'QUANTITY' | 'WEIGHT' | 'VOLUME' | 'MANUAL';
export type ChargeType =
  | 'FREIGHT'
  | 'INSURANCE'
  | 'LOADING_HANDLING'
  | 'DUTY'
  | 'OTHER_NON_CREDITABLE';

export interface WorkspaceManifest {
  tenantId: string;
  tenantName: string;
  userId: string;
  fullName: string;
  role: UserRole;
  branchId?: string;
  approvalLimitPaise: string;
  enabledModules: string[];
  permissions: string[];
}

export interface SyncMutation<TPayload = unknown> {
  id: string;
  entityType: 'GOODS_RECEIPT' | 'STOCK_COUNT' | 'QUOTE_DRAFT';
  payload: TPayload;
  baseVersion: number;
  idempotencyKey: string;
  createdAt: string;
}

export interface SyncBatchResponse {
  acceptedIds: string[];
  conflicts: Array<{
    mutationId: string;
    serverVersion: number;
    serverState: unknown;
    reason: string;
  }>;
}

export interface BranchDto {
  id: string;
  code: string;
  name: string;
  address?: string;
  isDefault: boolean;
}

export interface SupplierDto {
  id: string;
  code: string;
  name: string;
  gstin?: string;
  phone?: string;
  email?: string;
  paymentDays: number;
  tallyName?: string;
}

export interface ItemDto {
  id: string;
  sku: string;
  name: string;
  hsnCode?: string;
  baseUnit: string;
  gstRateBps: number;
  sellingPricePaise?: string;
  mrpPaise?: string;
  trackBatch: boolean;
  weightGrams?: number;
  volumeCm3?: number;
  tallyName?: string;
}

export interface SupplierQuoteLineDto {
  id: string;
  itemId: string;
  itemSku?: string;
  itemName?: string;
  qty: number;
  unitPricePaise: string;
  gstRateBps: number;
  notes?: string;
}

export interface SupplierQuoteDto {
  id: string;
  supplierId: string;
  supplierName: string;
  quoteNumber: string;
  version: number;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  validUntil?: string;
  leadTimeDays?: number;
  freightTerms?: string;
  extractedByAi: boolean;
  lines: SupplierQuoteLineDto[];
  totalBasePaise: string;
  estimatedFreightPaise: string;
  totalLandedPaise: string;
  createdAt: string;
}

export interface CreateQuoteRequest {
  supplierId: string;
  quoteNumber: string;
  validUntil?: string;
  leadTimeDays?: number;
  freightTerms?: string;
  estimatedFreightPaise?: string;
  lines: Array<{
    itemId: string;
    qty: number;
    unitPricePaise: string;
    gstRateBps?: number;
    notes?: string;
  }>;
}

export interface PurchaseOrderLineDto {
  id: string;
  itemId: string;
  itemSku?: string;
  itemName?: string;
  orderedQty: number;
  receivedQty: number;
  unitPricePaise: string;
  gstRateBps: number;
}

export interface PurchaseOrderDto {
  id: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  poNumber: string;
  quoteId?: string;
  quoteVersion?: number;
  status:
    | 'DRAFT'
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'PARTIAL_RECEIVED'
    | 'RECEIVED'
    | 'CANCELLED';
  totalPaise: string;
  createdById: string;
  approvedById?: string;
  approvedAt?: string;
  version: number;
  idempotencyKey?: string;
  lines: PurchaseOrderLineDto[];
  createdAt: string;
}

export interface CreatePoFromQuoteRequest {
  quoteId: string;
  branchId: string;
  idempotencyKey?: string;
}

export interface GoodsReceiptLineDto {
  id: string;
  itemId: string;
  itemSku?: string;
  itemName?: string;
  acceptedQty: number;
  rejectedQty: number;
  unitPricePaise: string;
  batchNumber?: string;
  expiryDate?: string;
}

export interface GoodsReceiptDto {
  id: string;
  branchId: string;
  branchName: string;
  poId: string;
  poNumber: string;
  grnNumber: string;
  status: 'PROVISIONAL' | 'POSTED' | 'REVERSED';
  provisional: boolean;
  receivedAt: string;
  version: number;
  lines: GoodsReceiptLineDto[];
  totalBasePaise: string;
  landedCostAllocatedPaise: string;
}

export interface CreateGrnRequest {
  poId: string;
  branchId: string;
  provisional?: boolean;
  idempotencyKey?: string;
  lines: Array<{
    itemId: string;
    acceptedQty: number;
    rejectedQty?: number;
    batchNumber?: string;
    expiryDate?: string;
  }>;
}

export interface StockMovementDto {
  id: string;
  branchId: string;
  branchName: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  batchNumber?: string;
  movementType:
    | 'RECEIPT'
    | 'LANDED_COST_ADJUST'
    | 'ISSUE'
    | 'TRANSFER_OUT'
    | 'TRANSFER_IN'
    | 'RETURN';
  qtyDelta: number;
  unitCostPaise: string;
  totalValuePaise: string;
  sourceType: string;
  sourceId: string;
  createdAt: string;
}

export interface StockValuationRowDto {
  itemId: string;
  sku: string;
  name: string;
  baseUnit: string;
  branchId: string;
  branchName: string;
  qtyOnHand: number;
  avgUnitCostPaise: string;
  totalValuePaise: string;
}

export interface LandedCostChargeInput {
  chargeType: ChargeType;
  amountPaise: string;
  isItcEligible: boolean;
  description?: string;
}

export interface AllocateLandedCostRequest {
  grnId: string;
  allocationMethod: AllocationMethod;
  charges: LandedCostChargeInput[];
  manualSharesPaise?: Record<string, string>;
}

export interface LandedCostAllocationDto {
  id: string;
  grnId: string;
  grnNumber: string;
  allocationMethod: AllocationMethod;
  totalChargesPaise: string;
  itcEligiblePaise: string;
  stockCapitalizedPaise: string;
  status: 'DRAFT' | 'POSTED' | 'REVERSED';
  charges: Array<LandedCostChargeInput & { id: string }>;
  lineAllocations: Array<{
    lineId: string;
    itemId: string;
    itemName: string;
    allocatedChargePaise: string;
    newUnitCostPaise: string;
  }>;
  createdAt: string;
}

export interface SupplierInvoiceDto {
  id: string;
  supplierId: string;
  supplierName: string;
  poId?: string;
  poNumber?: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  subtotalPaise: string;
  gstPaise: string;
  totalPaise: string;
  paidPaise: string;
  matchStatus: 'UNMATCHED' | 'MATCHED' | 'DISCREPANCY';
  discrepancyReason?: string;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  tallyVoucherId?: string;
  createdAt: string;
}

export interface CreateInvoiceRequest {
  supplierId: string;
  poId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate?: string;
  subtotalPaise: string;
  gstPaise: string;
  idempotencyKey?: string;
}

export interface RecordPaymentRequest {
  amountPaise: string;
  reference: string;
}

export interface JournalLineDto {
  id: string;
  accountCode: string;
  accountName: string;
  debitPaise: string;
  creditPaise: string;
}

export interface JournalEntryDto {
  id: string;
  entryNumber: string;
  postingDate: string;
  sourceType: string;
  sourceId: string;
  narration: string;
  lines: JournalLineDto[];
  createdAt: string;
}

export interface TransactionTimelineItemDto {
  refId: string;
  stage: 'QUOTE' | 'PO' | 'GRN' | 'LANDED_COST' | 'INVOICE' | 'PAYMENT';
  docNumber: string;
  partyName: string;
  amountPaise: string;
  status: string;
  timestamp: string;
}

export interface OwnerDashboardDto {
  totalStockValuationPaise: string;
  pendingPoApprovalsCount: number;
  pendingPoApprovalsPaise: string;
  openPayablesPaise: string;
  matchedInvoicesCount: number;
  discrepancyInvoicesCount: number;
  totalLandedChargesCapitalizedPaise: string;
  estimatedGrossMarginBps: number;
  recentTimeline: TransactionTimelineItemDto[];
}

export interface AuditLogDto {
  id: string;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  reason?: string;
  createdAt: string;
}

export interface IamUserDto {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  branchId?: string;
  branchName: string;
  approvalLimitPaise: string;
  mfaEnabled: boolean;
  isActive: boolean;
  accessExpiresAt?: string;
  permissions: string[];
}

export interface CreateIamUserRequest {
  fullName: string;
  email: string;
  role: UserRole;
  branchId?: string;
  approvalLimitPaise: string;
  mfaEnabled?: boolean;
}

export interface UpdateIamUserRequest {
  approvalLimitPaise?: string;
  isActive?: boolean;
  permissions?: string[];
}

export interface CustomerDto {
  id: string;
  code: string;
  name: string;
  gstin?: string;
  phone?: string;
  city?: string;
  creditLimitPaise: string;
  outstandingPaise: string;
}

export interface SalesInvoiceLineDto {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  hsnCode?: string;
  qty: number;
  unitPricePaise: string;
  discountBps: number;
  gstRateBps: number;
  taxablePaise: string;
  gstPaise: string;
  lineTotalPaise: string;
}

export interface SalesInvoiceDto {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  branchId: string;
  branchName: string;
  customerId: string;
  customerName: string;
  customerGstin?: string;
  placeOfSupply?: string;
  vehicleNumber?: string;
  subtotalPaise: string;
  gstPaise: string;
  totalPaise: string;
  paidPaise: string;
  paymentStatus: 'UNPAID' | 'PARTIAL' | 'PAID';
  status: 'POSTED' | 'CANCELLED';
  lines: SalesInvoiceLineDto[];
  createdAt: string;
}

export interface GstSummaryDto {
  outwardTaxablePaise: string;
  outwardGstPaise: string;
  outwardTotalPaise: string;
  outwardCount: number;
  inwardTaxablePaise: string;
  inwardItcPaise: string;
  inwardTotalPaise: string;
  inwardCount: number;
  netGstPayablePaise: string;
}

export interface CreateSalesInvoiceRequest {
  customerId: string;
  branchId: string;
  invoiceNumber?: string;
  paymentMode?: 'CREDIT' | 'CASH' | 'UPI';
  placeOfSupply?: string;
  vehicleNumber?: string;
  lines: Array<{
    itemId: string;
    qty: number;
    unitPricePaise: string;
    discountBps?: number;
  }>;
}

export interface UpdateSupplierRequest {
  name?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  paymentDays?: number;
  tallyName?: string;
}

export interface UpdateItemRequest {
  sku?: string;
  name?: string;
  hsnCode?: string;
  baseUnit?: string;
  gstRateBps?: number;
  sellingPricePaise?: string;
  mrpPaise?: string;
  trackBatch?: boolean;
  tallyName?: string;
}

export interface UpdateCustomerRequest {
  name?: string;
  gstin?: string;
  phone?: string;
  city?: string;
  creditLimitPaise?: string;
}

export interface UpdateSalesInvoiceRequest {
  customerId?: string;
  invoiceDate?: string;
  lines: Array<{
    itemId: string;
    qty: number;
    unitPricePaise: string;
    discountBps?: number;
  }>;
}

export interface TransferStockRequest {
  fromBranchId: string;
  toBranchId: string;
  itemId: string;
  qty: number;
  batchNumber?: string;
  notes?: string;
}

export interface QuickStockMovementRequest {
  branchId: string;
  itemId: string;
  direction: 'INCOMING' | 'OUTGOING';
  qty: number;
  unitCostPaise?: string;
  batchNumber?: string;
  expiryDate?: string;
  reason?: string;
}

export interface CreditNoteRequest {
  reason: string;
  lines: Array<{
    itemId: string;
    qty: number;
  }>;
}

export interface CreditNoteDto {
  id: string;
  creditNoteNumber: string;
  salesInvoiceId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  reason: string;
  subtotalPaise: string;
  gstPaise: string;
  totalPaise: string;
  createdAt: string;
}

export interface CreateManualJournalRequest {
  postingDate?: string;
  narration: string;
  lines: Array<{
    accountCode: string;
    accountName: string;
    debitPaise: string;
    creditPaise: string;
  }>;
}

export interface PartyAgingRowDto {
  partyId: string;
  partyName: string;
  kind: 'CUSTOMER' | 'SUPPLIER';
  currentPaise: string;
  days31To60Paise: string;
  days60PlusPaise: string;
  totalOutstandingPaise: string;
}

export interface AccountingReportsDto {
  profitAndLoss: {
    salesRevenuePaise: string;
    cogsAndPurchasesPaise: string;
    operatingExpensesPaise: string;
    netProfitPaise: string;
  };
  balanceSheet: {
    cashAndBankPaise: string;
    accountsReceivablePaise: string;
    inventoryValuationPaise: string;
    totalAssetsPaise: string;
    accountsPayablePaise: string;
    netGstLiabilityPaise: string;
    retainedEarningsPaise: string;
  };
  aging: PartyAgingRowDto[];
}

export interface BatchLotDto {
  id: string;
  branchId: string;
  branchName: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  batchNumber: string;
  expiryDate: string;
  qtyRemaining: number;
  unitCostPaise: string;
  daysToExpiry: number;
}

export interface DocumentExtractionRequest {
  docType: 'SUPPLIER_QUOTE' | 'SUPPLIER_BILL';
  rawText: string;
}

export interface DocumentExtractionResultDto {
  docType: 'SUPPLIER_QUOTE' | 'SUPPLIER_BILL';
  detectedPartyName?: string;
  detectedDocumentNumber?: string;
  detectedDate?: string;
  confidenceScore: number;
  lines: Array<{
    skuOrDescription: string;
    matchedItemId?: string;
    matchedItemName?: string;
    hsnCode?: string;
    qty: number;
    unitPricePaise: string;
    gstRateBps: number;
  }>;
}

export type CrmDealStage = 'NEW' | 'QUALIFIED' | 'QUOTED' | 'NEGOTIATION' | 'WON' | 'LOST';

export interface CrmLeadDealDto {
  id: string;
  code: string;
  companyName: string;
  contactName: string;
  phone: string;
  email?: string;
  city: string;
  gstin?: string;
  source: 'DIRECT' | 'REFERRAL' | 'INDIAMART' | 'WHATSAPP' | 'FIELD_VISIT';
  stage: CrmDealStage;
  expectedValuePaise: string;
  probabilityPct: number;
  nextFollowUpDate: string;
  assignedTo: string;
  notes?: string;
  convertedCustomerId?: string;
  createdAt: string;
}

export interface CreateCrmLeadDealRequest {
  companyName: string;
  contactName: string;
  phone: string;
  email?: string;
  city?: string;
  gstin?: string;
  source?: 'DIRECT' | 'REFERRAL' | 'INDIAMART' | 'WHATSAPP' | 'FIELD_VISIT';
  expectedValuePaise: string;
  probabilityPct?: number;
  nextFollowUpDate?: string;
  notes?: string;
}

export interface UpdateCrmLeadDealStageRequest {
  stage: CrmDealStage;
  notes?: string;
  nextFollowUpDate?: string;
}

export type SalesOrderStatus = 'QUOTE_SENT' | 'CONFIRMED' | 'DISPATCHED' | 'INVOICED' | 'CANCELLED';

export interface SalesQuoteOrderLineDto {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  hsnCode: string;
  qty: number;
  unitPricePaise: string;
  discountPct: number;
  gstRateBps: number;
  lineTotalPaise: string;
}

export interface SalesQuoteOrderDto {
  id: string;
  orderNumber: string;
  kind: 'QUOTE' | 'ORDER';
  status: SalesOrderStatus;
  customerId: string;
  customerName: string;
  customerGstin?: string;
  branchId: string;
  dealId?: string;
  validUntil?: string;
  deliveryDate?: string;
  subtotalPaise: string;
  gstPaise: string;
  totalPaise: string;
  linkedInvoiceId?: string;
  linkedInvoiceNumber?: string;
  notes?: string;
  createdAt: string;
  lines: SalesQuoteOrderLineDto[];
}

export interface CreateSalesQuoteOrderRequest {
  kind: 'QUOTE' | 'ORDER';
  customerId: string;
  branchId: string;
  dealId?: string;
  validUntil?: string;
  deliveryDate?: string;
  notes?: string;
  lines: Array<{
    itemId: string;
    qty: number;
    unitPricePaise: string;
    discountPct?: number;
  }>;
}

export interface ErpPolicySettingsDto {
  poAutoApprovalLimitPaise: string;
  maxSalesDiscountPct: number;
  creditLimitMode: 'WARN' | 'BLOCK';
  requireHsnOnInvoice: boolean;
  defaultPaymentTermsDays: number;
}

export interface AiInsightDto {
  id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: 'RECEIVABLES' | 'INVENTORY' | 'PROCUREMENT' | 'CRM' | 'COMPLIANCE';
  title: string;
  summary: string;
  recommendedActionLabel: string;
  targetTab: string;
  whatsappTemplate?: string;
}

export interface AiQueryRequest {
  query: string;
}

export interface AiQueryResponseDto {
  answer: string;
  metrics?: Array<{ label: string; value: string }>;
  suggestedTab?: string;
  suggestedActionLabel?: string;
  whatsappDraft?: string;
}





