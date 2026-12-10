import { Global, Module } from '@nestjs/common';
import { OidcAuthGuard } from './auth.guard';
import { ErpStateService } from './erp-state.service';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService, ErpStateService, OidcAuthGuard],
  exports: [PrismaService, ErpStateService, OidcAuthGuard],
})
export class SharedModule {}
