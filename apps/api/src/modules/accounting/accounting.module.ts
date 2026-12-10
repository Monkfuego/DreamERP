import { Body, Controller, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  CreateInvoiceRequest,
  CreateManualJournalRequest,
  RecordPaymentRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('accounting')
@UseGuards(OidcAuthGuard)
export class AccountingController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('invoices')
  listInvoices(@Req() req: { auth: AuthContext }) {
    return this.erp.listInvoices(req.auth.tenantId);
  }

  @Post('invoices')
  createInvoice(@Req() req: { auth: AuthContext }, @Body() body: CreateInvoiceRequest) {
    return this.erp.createInvoice(req.auth, body);
  }

  @Post('invoices/:id/payments')
  recordPayment(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: RecordPaymentRequest,
  ) {
    return this.erp.recordPayment(req.auth, id, body);
  }

  @Get('journals')
  listJournals(@Req() req: { auth: AuthContext }) {
    return this.erp.listJournals(req.auth.tenantId);
  }

  @Post('journals')
  createManualJournal(
    @Req() req: { auth: AuthContext },
    @Body() body: CreateManualJournalRequest,
  ) {
    return this.erp.createManualJournal(req.auth, body);
  }

  @Get('reports')
  getReports(@Req() req: { auth: AuthContext }) {
    return this.erp.getAccountingReports(req.auth.tenantId);
  }

  @Get('tally-export')
  exportTally(@Req() req: { auth: AuthContext }) {
    return this.erp.exportTallyPrimeJson(req.auth.tenantId);
  }

  @Get('tally-xml')
  exportTallyXml(@Req() req: { auth: AuthContext }) {
    return { xml: this.erp.exportTallyPrimeXml(req.auth.tenantId) };
  }

  @Get('gst-summary')
  getGstSummary(@Req() req: { auth: AuthContext }) {
    return this.erp.getGstSummary(req.auth.tenantId);
  }
}

@Module({
  controllers: [AccountingController],
})
export class AccountingModule {}
