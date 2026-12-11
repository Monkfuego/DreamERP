import { Body, Controller, Get, Module, Post, Req, UseGuards } from '@nestjs/common';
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
}

@Module({
  controllers: [AiController],
})
export class AiModule {}
