import { Body, Controller, Delete, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  BusinessTargetDto,
  CreateDispatchChallanRequest,
  CreateOperatingExpenseRequest,
  CreatePinboardNoteRequest,
  CreatePurchaseReturnRequest,
  UpdatePinboardNoteRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('ops')
@UseGuards(OidcAuthGuard)
export class OpsController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('desk')
  getDesk(@Req() req: { auth: AuthContext }) {
    return this.erp.getUnifiedOperationsDesk(req.auth.tenantId);
  }

  @Get('expenses')
  listExpenses(@Req() req: { auth: AuthContext }) {
    return this.erp.listOperatingExpenses(req.auth.tenantId);
  }

  @Post('expenses')
  createExpense(@Req() req: { auth: AuthContext }, @Body() body: CreateOperatingExpenseRequest) {
    return this.erp.createOperatingExpense(req.auth, body);
  }

  @Post('expenses/:id')
  updateExpense(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: Partial<CreateOperatingExpenseRequest>,
  ) {
    return this.erp.updateOperatingExpense(req.auth, id, body);
  }

  @Get('purchase-returns')
  listPurchaseReturns(@Req() req: { auth: AuthContext }) {
    return this.erp.listPurchaseReturns(req.auth.tenantId);
  }

  @Post('purchase-returns')
  createPurchaseReturn(
    @Req() req: { auth: AuthContext },
    @Body() body: CreatePurchaseReturnRequest,
  ) {
    return this.erp.createPurchaseReturn(req.auth, body);
  }

  @Get('dispatch')
  listDispatch(@Req() req: { auth: AuthContext }) {
    return this.erp.listDispatchChallans(req.auth.tenantId);
  }

  @Post('dispatch')
  createDispatch(@Req() req: { auth: AuthContext }, @Body() body: CreateDispatchChallanRequest) {
    return this.erp.createDispatchChallan(req.auth, body);
  }

  @Post('dispatch/:id/deliver')
  markDelivered(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: { podNotes?: string },
  ) {
    return this.erp.markChallanDelivered(req.auth, id, body?.podNotes);
  }

  @Get('profitability')
  getProfitability(@Req() req: { auth: AuthContext }) {
    return this.erp.getProfitabilityReport(req.auth.tenantId);
  }

  @Get('forecast')
  getForecast(@Req() req: { auth: AuthContext }) {
    return this.erp.getForecastAnalytics(req.auth.tenantId);
  }

  @Post('targets')
  updateTargets(@Req() req: { auth: AuthContext }, @Body() body: Partial<BusinessTargetDto>) {
    return this.erp.updateBusinessTargets(req.auth, body);
  }

  @Get('pinboard')
  listPinboard(@Req() req: { auth: AuthContext }) {
    return this.erp.listPinboardNotes(req.auth.tenantId);
  }

  @Post('pinboard')
  createPinboard(@Req() req: { auth: AuthContext }, @Body() body: CreatePinboardNoteRequest) {
    return this.erp.createPinboardNote(req.auth, body);
  }

  @Post('pinboard/:id')
  updatePinboard(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: UpdatePinboardNoteRequest,
  ) {
    return this.erp.updatePinboardNote(req.auth, id, body);
  }

  @Delete('pinboard/:id')
  deletePinboard(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.deletePinboardNote(req.auth, id);
  }
}

@Module({
  controllers: [OpsController],
})
export class OpsModule {}
