import { Body, Controller, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  CreatePoFromQuoteRequest,
  CreateQuoteRequest,
  DocumentExtractionRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('procurement')
@UseGuards(OidcAuthGuard)
export class ProcurementController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('quotes')
  listQuotes(@Req() req: { auth: AuthContext }) {
    return this.erp.listQuotes(req.auth.tenantId);
  }

  @Post('quotes')
  createQuote(@Req() req: { auth: AuthContext }, @Body() body: CreateQuoteRequest) {
    return this.erp.createQuote(req.auth, body);
  }

  @Post('quotes/:id/approve')
  approveQuote(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.approveQuote(req.auth, id);
  }

  @Get('purchase-orders')
  listPurchaseOrders(@Req() req: { auth: AuthContext }) {
    return this.erp.listPurchaseOrders(req.auth.tenantId);
  }

  @Post('purchase-orders')
  createPo(@Req() req: { auth: AuthContext }, @Body() body: CreatePoFromQuoteRequest) {
    return this.erp.createPoFromQuote(req.auth, body);
  }

  @Post('purchase-orders/:id/approve')
  approvePo(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.approvePo(req.auth, id);
  }

  @Post('extract-document')
  extractDocument(@Req() req: { auth: AuthContext }, @Body() body: DocumentExtractionRequest) {
    return this.erp.extractDocument(req.auth, body);
  }
}

@Module({
  controllers: [ProcurementController],
})
export class ProcurementModule {}
