import { Body, Controller, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AiQueryRequest, ErpPolicySettingsDto } from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('ai')
@UseGuards(OidcAuthGuard)
export class AiController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('insights')
  getInsights(@Req() req: { auth: AuthContext }) {
    return this.erp.getAiInsights(req.auth.tenantId);
  }

  @Post('query')
  query(@Req() req: { auth: AuthContext }, @Body() body: AiQueryRequest) {
    return this.erp.answerAiQuery(req.auth.tenantId, body?.query ?? '');
  }

  @Get('policy')
  getPolicy(@Req() req: { auth: AuthContext }) {
    return this.erp.getPolicySettings(req.auth.tenantId);
  }

  @Post('policy')
  updatePolicy(@Req() req: { auth: AuthContext }, @Body() body: Partial<ErpPolicySettingsDto>) {
    return this.erp.updatePolicySettings(req.auth, body);
  }

  @Get('runs')
  listRuns(@Req() req: { auth: AuthContext }) {
    return this.erp.listAiRuns(req.auth.tenantId);
  }

  @Get('runs/stats')
  getRunStats(@Req() req: { auth: AuthContext }) {
    return this.erp.getAiRunStats(req.auth.tenantId);
  }

  @Post('runs/propose')
  proposeAction(
    @Req() req: { auth: AuthContext },
    @Body() body: { prompt: string; autoExecute?: boolean },
  ) {
    return this.erp.proposeAiAction(req.auth, body?.prompt ?? '', Boolean(body?.autoExecute));
  }

  @Post('runs/:id/edit')
  editRun(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: { payload: Record<string, string | number> },
  ) {
    return this.erp.updateAiRunPayload(req.auth, id, body?.payload ?? {});
  }

  @Post('runs/:id/execute')
  executeRun(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.executeAiRun(req.auth, id);
  }

  @Post('runs/:id/reject')
  rejectRun(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.rejectAiRun(req.auth, id);
  }

  @Get('notifications')
  listNotifications(@Req() req: { auth: AuthContext }) {
    return this.erp.listNotifications(req.auth.tenantId);
  }
}

@Module({
  controllers: [AiController],
})
export class AiModule {}
