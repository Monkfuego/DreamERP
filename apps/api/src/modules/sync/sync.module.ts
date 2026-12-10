import { Body, Controller, Module, Post, Req, UseGuards } from '@nestjs/common';
import type { SyncMutation } from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('sync')
@UseGuards(OidcAuthGuard)
export class SyncController {
  constructor(private readonly erp: ErpStateService) {}

  @Post('batch')
  syncBatch(@Req() req: { auth: AuthContext }, @Body() body: { mutations: SyncMutation[] }) {
    return this.erp.processSyncBatch(req.auth, body.mutations ?? []);
  }
}

@Module({
  controllers: [SyncController],
})
export class SyncModule {}
