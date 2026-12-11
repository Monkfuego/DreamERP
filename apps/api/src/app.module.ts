import { Controller, Get, Module } from '@nestjs/common';
import { SharedModule } from './shared/shared.module';
import { IdentityModule } from './modules/identity/identity.module';
import { MastersModule } from './modules/masters/masters.module';
import { ProcurementModule } from './modules/procurement/procurement.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { LandedCostModule } from './modules/landed-cost/landed-cost.module';
import { AccountingModule } from './modules/accounting/accounting.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { SalesModule } from './modules/sales/sales.module';
import { SyncModule } from './modules/sync/sync.module';
import { CrmModule } from './modules/crm/crm.module';
import { AiModule } from './modules/ai/ai.module';
import { OpsModule } from './modules/ops/ops.module';

@Controller('health')
class HealthController {
  @Get()
  check() {
    return { status: 'ok', service: 'dreamerp-api', timestamp: new Date().toISOString() };
  }
}

@Module({
  imports: [
    SharedModule,
    IdentityModule,
    MastersModule,
    ProcurementModule,
    InventoryModule,
    LandedCostModule,
    AccountingModule,
    ReportingModule,
    SalesModule,
    SyncModule,
    CrmModule,
    AiModule,
    OpsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
