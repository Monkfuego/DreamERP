import { Body, Controller, Get, Module, Post, Req, UseGuards } from '@nestjs/common';
import type { CreateSalesInvoiceRequest, CustomerDto } from '@dream-erp/api-contracts';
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

  @Get('invoices')
  listSalesInvoices(@Req() req: { auth: AuthContext }) {
    return this.erp.listSalesInvoices(req.auth.tenantId);
  }

  @Post('invoices')
  createSalesInvoice(@Req() req: { auth: AuthContext }, @Body() body: CreateSalesInvoiceRequest) {
    return this.erp.createSalesInvoice(req.auth, body);
  }
}

@Module({
  controllers: [SalesController],
})
export class SalesModule {}
