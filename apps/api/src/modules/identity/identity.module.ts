import { Body, Controller, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type {
  CreateIamUserRequest,
  UpdateIamUserRequest,
  UserRole,
  WorkspaceManifest,
} from '@dream-erp/api-contracts';
import { OidcAuthGuard, type AuthContext } from '../../shared/auth.guard';
import { ErpStateService } from '../../shared/erp-state.service';

const ROLE_MODULES: Record<UserRole, string[]> = {
  owner: ['cockpit', 'procurement', 'inventory', 'landed-cost', 'accounts', 'iam'],
  procurement_manager: ['procurement', 'landed-cost', 'inventory'],
  warehouse_manager: ['inventory'],
  accounts_manager: ['accounts', 'landed-cost'],
  salesperson: ['sales'],
  external_ca: ['ca-review', 'accounts-export'],
};

@Controller('identity')
@UseGuards(OidcAuthGuard)
export class IdentityController {
  constructor(private readonly erp: ErpStateService) {}

  @Get('manifest')
  getWorkspaceManifest(@Req() req: { auth: AuthContext }): WorkspaceManifest {
    const { auth } = req;
    return {
      tenantId: auth.tenantId,
      tenantName: 'Apex MedSupply Distributors Pvt Ltd',
      userId: auth.userId,
      fullName: 'Authenticated User',
      role: auth.role,
      branchId: auth.branchId,
      approvalLimitPaise: auth.approvalLimitPaise.toString(),
      enabledModules: ROLE_MODULES[auth.role] ?? [],
      permissions: ROLE_MODULES[auth.role] ?? [],
    };
  }

  @Get('users')
  listUsers(@Req() req: { auth: AuthContext }) {
    return this.erp.listUsers(req.auth.tenantId);
  }

  @Post('users')
  createUser(@Req() req: { auth: AuthContext }, @Body() body: CreateIamUserRequest) {
    return this.erp.createUser(req.auth, body);
  }

  @Post('users/:id/update')
  updateUser(
    @Req() req: { auth: AuthContext },
    @Param('id') id: string,
    @Body() body: UpdateIamUserRequest,
  ) {
    return this.erp.updateUser(req.auth, id, body);
  }
}

@Module({
  controllers: [IdentityController],
})
export class IdentityModule {}
