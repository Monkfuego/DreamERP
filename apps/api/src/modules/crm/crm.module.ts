import { Body, Controller, Delete, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  CreateCrmLeadDealRequest,
  CreateSalesQuoteOrderRequest,
  UpdateCrmLeadDealStageRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('crm')
@UseGuards(OidcAuthGuard)
export class CrmController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('leads')
  listLeads(@Req() req: { auth: AuthContext }) {
    return this.erp.listCrmLeads(req.auth.tenantId);
  }

  @Post('leads')
  createLead(@Req() req: { auth: AuthContext }, @Body() body: CreateCrmLeadDealRequest) {
    return this.erp.createCrmLead(req.auth, body);
  }

  @Post('leads/:id/stage')
  updateStage(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: UpdateCrmLeadDealStageRequest,
  ) {
    return this.erp.updateCrmLeadStage(req.auth, id, body);
  }

  @Post('leads/:id')
  updateLead(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: Partial<CreateCrmLeadDealRequest> & { stage?: 'NEW' | 'QUALIFIED' | 'QUOTED' | 'NEGOTIATION' | 'WON' | 'LOST' },
  ) {
    return this.erp.updateCrmLead(req.auth, id, body);
  }

  @Post('leads/:id/convert')
  convertToCustomer(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.convertCrmLeadToCustomer(req.auth, id);
  }

  @Delete('leads/:id')
  deleteLead(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.deleteCrmLead(req.auth, id);
  }

  @Get('quotes-orders')
  listQuotesOrders(@Req() req: { auth: AuthContext }) {
    return this.erp.listSalesQuotesOrders(req.auth.tenantId);
  }

  @Post('quotes-orders')
  createQuoteOrder(@Req() req: { auth: AuthContext }, @Body() body: CreateSalesQuoteOrderRequest) {
    return this.erp.createSalesQuoteOrder(req.auth, body);
  }

  @Post('quotes-orders/:id/confirm')
  confirmOrder(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.confirmSalesOrder(req.auth, id);
  }

  @Post('quotes-orders/:id')
  updateQuoteOrder(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: { validUntil?: string; deliveryDate?: string; notes?: string },
  ) {
    return this.erp.updateSalesQuoteOrder(req.auth, id, body);
  }

  @Post('quotes-orders/:id/convert-invoice')
  convertToInvoice(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: { paymentMode?: 'CREDIT' | 'CASH' | 'UPI' },
  ) {
    return this.erp.convertSalesOrderToInvoice(req.auth, id, body?.paymentMode ?? 'CREDIT');
  }
}

@Module({
  controllers: [CrmController],
})
export class CrmModule {}
