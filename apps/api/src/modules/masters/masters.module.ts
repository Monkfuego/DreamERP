import { Body, Controller, Delete, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { ItemDto, SupplierDto } from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

@Controller('masters')
@UseGuards(OidcAuthGuard)
export class MastersController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('branches')
  listBranches(@Req() req: { auth: AuthContext }) {
    return this.erp.listBranches(req.auth.tenantId);
  }

  @Get('suppliers')
  listSuppliers(@Req() req: { auth: AuthContext }) {
    return this.erp.listSuppliers(req.auth.tenantId);
  }

  @Post('suppliers')
  createSupplier(@Req() req: { auth: AuthContext }, @Body() body: Omit<SupplierDto, 'id'>) {
    return this.erp.createSupplier(req.auth, body);
  }

  @Get('items')
  listItems(@Req() req: { auth: AuthContext }) {
    return this.erp.listItems(req.auth.tenantId);
  }

  @Post('items')
  createItem(@Req() req: { auth: AuthContext }, @Body() body: Omit<ItemDto, 'id'>) {
    return this.erp.createItem(req.auth, body);
  }

  @Delete('items/:id')
  deleteItem(@Req() req: { auth: AuthContext }, @Param('id') id: string) {
    return this.erp.deleteItem(req.auth, id);
  }
}

@Module({
  controllers: [MastersController],
})
export class MastersModule {}
