import type {
  AccountingReportsDto,
  AiInsightDto,
  AiQueryResponseDto,
  AllocateLandedCostRequest,
  AuditLogDto,
  BatchLotDto,
  BranchDto,
  CreateCrmLeadDealRequest,
  CreateGrnRequest,
  CreateIamUserRequest,
  CreateInvoiceRequest,
  CreateManualJournalRequest,
  CreatePoFromQuoteRequest,
  CreateQuoteRequest,
  CreateSalesInvoiceRequest,
  CreateSalesQuoteOrderRequest,
  CreditNoteDto,
  CreditNoteRequest,
  CrmLeadDealDto,
  CustomerDto,
  DocumentExtractionRequest,
  DocumentExtractionResultDto,
  ErpPolicySettingsDto,
  GoodsReceiptDto,
  GstSummaryDto,
  IamUserDto,
  ItemDto,
  JournalEntryDto,
  LandedCostAllocationDto,
  OwnerDashboardDto,
  PurchaseOrderDto,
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
  TransferStockRequest,
  UpdateCrmLeadDealStageRequest,
  UpdateCustomerRequest,
  UpdateIamUserRequest,
  UpdateItemRequest,
  UpdateSalesInvoiceRequest,
  UpdateSupplierRequest,
  UserRole,
} from '@dream-erp/api-contracts';
import { SyncEngine, type OutboxStorage } from '@dream-erp/sync-client';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_URL ??
  'http://localhost:3001/api/v1';

export function formatInr(paiseStr: string | number | bigint): string {
  const paise = typeof paiseStr === 'bigint' ? paiseStr : BigInt(paiseStr || '0');
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = Number(abs) / 100;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${negative ? '-' : ''}₹${formatted}`;
}

export function paiseFromRupeesInput(rupeesStr: string): string {
  const num = Number.parseFloat(rupeesStr);
  if (Number.isNaN(num) || num < 0) return '0';
  return String(Math.round(num * 100));
}

const OUTBOX_KEY = 'dreamerp_sync_outbox_v1';

export class LocalStorageOutbox implements OutboxStorage {
  async enqueue(mutation: SyncMutation): Promise<void> {
    const list = await this.listPending();
    list.push(mutation);
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
  }

  async listPending(): Promise<SyncMutation[]> {
    try {
      const raw = localStorage.getItem(OUTBOX_KEY);
      return raw ? (JSON.parse(raw) as SyncMutation[]) : [];
    } catch {
      return [];
    }
  }

  async markSynced(ids: string[]): Promise<void> {
    const idSet = new Set(ids);
    const list = await this.listPending();
    const remaining = list.filter((m) => !idSet.has(m.id));
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(remaining));
  }
}

export class ErpApiClient {
  constructor(private getRole: () => UserRole) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        'x-dev-role': this.getRole(),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { message?: string | string[] };
        if (Array.isArray(body.message)) msg = body.message.join(', ');
        else if (body.message) msg = body.message;
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }
    return (await res.json()) as T;
  }

  health() {
    return this.request<{ status: string }>('/health');
  }

  getOwnerDashboard() {
    return this.request<OwnerDashboardDto>('/reporting/owner-dashboard');
  }

  listAuditLogs() {
    return this.request<AuditLogDto[]>('/reporting/audit-logs');
  }

  listIamUsers() {
    return this.request<IamUserDto[]>('/identity/users');
  }

  createIamUser(data: CreateIamUserRequest) {
    return this.request<IamUserDto>('/identity/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateIamUser(userId: string, data: UpdateIamUserRequest) {
    return this.request<IamUserDto>(`/identity/users/${userId}/update`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listBranches() {
    return this.request<BranchDto[]>('/masters/branches');
  }

  listSuppliers() {
    return this.request<SupplierDto[]>('/masters/suppliers');
  }

  createSupplier(data: Omit<SupplierDto, 'id'>) {
    return this.request<SupplierDto>('/masters/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateSupplier(supplierId: string, data: UpdateSupplierRequest) {
    return this.request<SupplierDto>(`/masters/suppliers/${supplierId}/update`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listItems() {
    return this.request<ItemDto[]>('/masters/items');
  }

  createItem(data: Omit<ItemDto, 'id'>) {
    return this.request<ItemDto>('/masters/items', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateItem(itemId: string, data: UpdateItemRequest) {
    return this.request<ItemDto>(`/masters/items/${itemId}/update`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  deleteItem(itemId: string) {
    return this.request<{ deleted: boolean; id: string }>(`/masters/items/${itemId}`, {
      method: 'DELETE',
    });
  }

  listQuotes() {
    return this.request<SupplierQuoteDto[]>('/procurement/quotes');
  }

  createQuote(data: CreateQuoteRequest) {
    return this.request<SupplierQuoteDto>('/procurement/quotes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  approveQuote(id: string) {
    return this.request<SupplierQuoteDto>(`/procurement/quotes/${id}/approve`, {
      method: 'POST',
    });
  }

  listPurchaseOrders() {
    return this.request<PurchaseOrderDto[]>('/procurement/purchase-orders');
  }

  createPoFromQuote(data: CreatePoFromQuoteRequest) {
    return this.request<PurchaseOrderDto>('/procurement/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  approvePo(id: string) {
    return this.request<PurchaseOrderDto>(`/procurement/purchase-orders/${id}/approve`, {
      method: 'POST',
    });
  }

  listGrns() {
    return this.request<GoodsReceiptDto[]>('/inventory/grns');
  }

  createGrn(data: CreateGrnRequest) {
    return this.request<GoodsReceiptDto>('/inventory/grns', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listStockMovements() {
    return this.request<StockMovementDto[]>('/inventory/movements');
  }

  getStockValuation() {
    return this.request<StockValuationRowDto[]>('/inventory/valuation');
  }

  listLandedCosts() {
    return this.request<LandedCostAllocationDto[]>('/landed-cost');
  }

  allocateLandedCost(data: AllocateLandedCostRequest) {
    return this.request<LandedCostAllocationDto>('/landed-cost/allocate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listInvoices() {
    return this.request<SupplierInvoiceDto[]>('/accounting/invoices');
  }

  createInvoice(data: CreateInvoiceRequest) {
    return this.request<SupplierInvoiceDto>('/accounting/invoices', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  recordPayment(invoiceId: string, data: RecordPaymentRequest) {
    return this.request<SupplierInvoiceDto>(`/accounting/invoices/${invoiceId}/payments`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listJournals() {
    return this.request<JournalEntryDto[]>('/accounting/journals');
  }

  exportTallyJson() {
    return this.request<Record<string, unknown>>('/accounting/tally-export');
  }

  syncBatch(mutations: SyncMutation[]) {
    return this.request<SyncBatchResponse>('/sync/batch', {
      method: 'POST',
      body: JSON.stringify({ mutations }),
    });
  }

  listCustomers() {
    return this.request<CustomerDto[]>('/sales/customers');
  }

  createCustomer(data: Omit<CustomerDto, 'id' | 'outstandingPaise'>) {
    return this.request<CustomerDto>('/sales/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateCustomer(customerId: string, data: UpdateCustomerRequest) {
    return this.request<CustomerDto>(`/sales/customers/${customerId}/update`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listSalesInvoices() {
    return this.request<SalesInvoiceDto[]>('/sales/invoices');
  }

  createSalesInvoice(data: CreateSalesInvoiceRequest) {
    return this.request<SalesInvoiceDto>('/sales/invoices', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateSalesInvoice(invoiceId: string, data: UpdateSalesInvoiceRequest) {
    return this.request<SalesInvoiceDto>(`/sales/invoices/${invoiceId}/update`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  recordSalesPayment(invoiceId: string, data: RecordPaymentRequest) {
    return this.request<SalesInvoiceDto>(`/sales/invoices/${invoiceId}/payments`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  cancelSalesInvoice(invoiceId: string) {
    return this.request<SalesInvoiceDto>(`/sales/invoices/${invoiceId}/cancel`, {
      method: 'POST',
    });
  }

  getGstSummary() {
    return this.request<GstSummaryDto>('/accounting/gst-summary');
  }

  getAccountingReports() {
    return this.request<AccountingReportsDto>('/accounting/reports');
  }

  createManualJournal(data: CreateManualJournalRequest) {
    return this.request<JournalEntryDto>('/accounting/journals', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  exportTallyXml() {
    return this.request<{ xml: string }>('/accounting/tally-xml');
  }

  listCreditNotes() {
    return this.request<CreditNoteDto[]>('/sales/credit-notes');
  }

  createCreditNote(invoiceId: string, data: CreditNoteRequest) {
    return this.request<CreditNoteDto>(`/sales/invoices/${invoiceId}/credit-note`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listBatches() {
    return this.request<BatchLotDto[]>('/inventory/batches');
  }

  extractDocument(data: DocumentExtractionRequest) {
    return this.request<DocumentExtractionResultDto>('/procurement/extract-document', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  transferStock(data: TransferStockRequest) {
    return this.request<{ transferId: string; status: string }>('/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  quickStockMovement(data: QuickStockMovementRequest) {
    return this.request<StockMovementDto>('/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  listCrmLeads() {
    return this.request<CrmLeadDealDto[]>('/crm/leads');
  }

  createCrmLead(data: CreateCrmLeadDealRequest) {
    return this.request<CrmLeadDealDto>('/crm/leads', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  updateCrmLeadStage(id: string, data: UpdateCrmLeadDealStageRequest) {
    return this.request<CrmLeadDealDto>(`/crm/leads/${id}/stage`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  convertCrmLead(id: string) {
    return this.request<{ lead: CrmLeadDealDto; customer: CustomerDto }>(`/crm/leads/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  deleteCrmLead(id: string) {
    return this.request<{ deleted: boolean }>(`/crm/leads/${id}`, {
      method: 'DELETE',
    });
  }

  listSalesQuotesOrders() {
    return this.request<SalesQuoteOrderDto[]>('/crm/quotes-orders');
  }

  createSalesQuoteOrder(data: CreateSalesQuoteOrderRequest) {
    return this.request<SalesQuoteOrderDto>('/crm/quotes-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  confirmSalesOrder(id: string) {
    return this.request<SalesQuoteOrderDto>(`/crm/quotes-orders/${id}/confirm`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  convertSalesOrderToInvoice(id: string, paymentMode: 'CREDIT' | 'CASH' | 'UPI' = 'CREDIT') {
    return this.request<{ order: SalesQuoteOrderDto; invoice: SalesInvoiceDto }>(
      `/crm/quotes-orders/${id}/convert-invoice`,
      {
        method: 'POST',
        body: JSON.stringify({ paymentMode }),
      },
    );
  }

  getAiInsights() {
    return this.request<AiInsightDto[]>('/ai/insights');
  }

  askAi(query: string) {
    return this.request<AiQueryResponseDto>('/ai/query', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  }

  getPolicySettings() {
    return this.request<ErpPolicySettingsDto>('/ai/policy');
  }

  updatePolicySettings(patch: Partial<ErpPolicySettingsDto>) {
    return this.request<ErpPolicySettingsDto>('/ai/policy', {
      method: 'POST',
      body: JSON.stringify(patch),
    });
  }
}

export function createSyncEngine(api: ErpApiClient) {
  const storage = new LocalStorageOutbox();
  const engine = new SyncEngine(storage, (batch) => api.syncBatch(batch));
  return { storage, engine };
}
