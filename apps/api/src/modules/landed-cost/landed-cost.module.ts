import { Body, Controller, Get, Module, Post, Req, UseGuards } from '@nestjs/common';
import type { AllocateLandedCostRequest } from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('landed-cost')
@UseGuards(OidcAuthGuard)
export class LandedCostController {
  constructor(private readonly erp: ErpStateService) {}

  @Get()
  list(@Req() req: { auth: AuthContext }) {
    return this.erp.listLandedCosts(req.auth.tenantId);
  }

  @Post('allocate')
  allocate(@Req() req: { auth: AuthContext }, @Body() body: AllocateLandedCostRequest) {
    return this.erp.allocateLandedCostForGrn(req.auth, body);
  }
}

@Module({
  controllers: [LandedCostController],
})
export class LandedCostModule {}
