import { Body, Controller, Get, Module, Post, Req, UseGuards } from '@nestjs/common';
import type {
  CreateGrnRequest,
  QuickStockMovementRequest,
  TransferStockRequest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('inventory')
@UseGuards(OidcAuthGuard)
export class InventoryController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('grns')
  listGrns(@Req() req: { auth: AuthContext }) {
    return this.erp.listGoodsReceipts(req.auth.tenantId);
  }

  @Post('grns')
  createGrn(@Req() req: { auth: AuthContext }, @Body() body: CreateGrnRequest) {
    return this.erp.createGrn(req.auth, body);
  }

  @Get('movements')
  listMovements(@Req() req: { auth: AuthContext }) {
    return this.erp.listStockMovements(req.auth.tenantId);
  }

  @Get('valuation')
  getValuation(@Req() req: { auth: AuthContext }) {
    return this.erp.getStockValuation(req.auth.tenantId);
  }

  @Get('batches')
  listBatches(@Req() req: { auth: AuthContext }) {
    return this.erp.listBatchLots(req.auth.tenantId);
  }

  @Post('transfer')
  transferStock(@Req() req: { auth: AuthContext }, @Body() body: TransferStockRequest) {
    return this.erp.transferStock(req.auth, body);
  }

  @Post('adjust')
  quickStockMovement(
    @Req() req: { auth: AuthContext },
    @Body() body: QuickStockMovementRequest,
  ) {
    return this.erp.quickStockMovement(req.auth, body);
  }
}

@Module({
  controllers: [InventoryController],
})
export class InventoryModule {}
