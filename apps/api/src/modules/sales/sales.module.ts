import { Body, Controller, Get, Module, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type {
  CreateSalesInvoiceRequest,
  CreditNoteRequest,
  CustomerDto,
  RecordPaymentRequest,
  UpdateCustomerRequest,
  UpdateSalesInvoiceRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('sales')
@UseGuards(OidcAuthGuard)
export class SalesController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('customers')
  listCustomers(@Req() req: { auth: AuthContext }) {
    return this.erp.listCustomers(req.auth.tenantId);
  }

  @Post('customers')
  createCustomer(
    @Req() req: { auth: AuthContext },
    @Body() body: Omit<CustomerDto, 'id' | 'outstandingPaise'>,
  ) {
    return this.erp.createCustomer(req.auth, body);
  }

  @Post('customers/:id/update')
  updateCustomer(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: UpdateCustomerRequest,
  ) {
    return this.erp.updateCustomer(req.auth, id, body);
  }

  @Get('invoices')
  listSalesInvoices(@Req() req: { auth: AuthContext }) {
    return this.erp.listSalesInvoices(req.auth.tenantId);
  }

  @Post('invoices')
  createSalesInvoice(@Req() req: { auth: AuthContext }, @Body() body: CreateSalesInvoiceRequest) {
    return this.erp.createSalesInvoice(req.auth, body);
  }

  @Post('invoices/:id/update')
  updateSalesInvoice(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: UpdateSalesInvoiceRequest,
  ) {
    return this.erp.updateSalesInvoice(req.auth, id, body);
  }

  @Post('invoices/:id/payments')
  recordSalesPayment(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: RecordPaymentRequest,
  ) {
    return this.erp.recordSalesPayment(req.auth, id, body);
  }

  @Post('invoices/:id/cancel')
  cancelSalesInvoice(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.cancelSalesInvoice(req.auth, id);
  }

  @Get('credit-notes')
  listCreditNotes(@Req() req: { auth: AuthContext }) {
    return this.erp.listCreditNotes(req.auth.tenantId);
  }

  @Post('invoices/:id/credit-note')
  createCreditNote(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: CreditNoteRequest,
  ) {
    return this.erp.createCreditNote(req.auth, id, body);
  }

  @Get('price-history')
  getCustomerItemPriceHistory(
    @Req() req: { auth: AuthContext },
    @Query('customerId') customerId: string,
    @Query('itemId') itemId: string,
  ) {
    return this.erp.getCustomerItemPriceHistory(req.auth.tenantId, customerId, itemId);
  }
}

@Module({
  controllers: [SalesController],
})
export class SalesModule {}
