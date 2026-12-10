import { Controller, Get, Module, Req, UseGuards } from '@nestjs/common';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('reporting')
@UseGuards(OidcAuthGuard)
export class ReportingController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('owner-dashboard')
  getOwnerDashboard(@Req() req: { auth: AuthContext }) {
    return this.erp.getOwnerDashboard(req.auth.tenantId);
  }

  @Get('audit-logs')
  listAuditLogs(@Req() req: { auth: AuthContext }) {
    return this.erp.listAuditLogs(req.auth.tenantId);
  }
}

@Module({
  controllers: [ReportingController],
})
export class ReportingModule {}
