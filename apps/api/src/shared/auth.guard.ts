import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { UserRole } from '@dream-erp/api-contracts';

export interface AuthContext {
  sub: string;
  tenantId: string;
  userId: string;
  role: UserRole;
  branchId?: string;
  approvalLimitPaise: bigint;
}

const VALID_ROLES: UserRole[] = [
  'owner',
  'procurement_manager',
  'warehouse_manager',
  'accounts_manager',
  'salesperson',
  'external_ca',
];

const DEFAULT_ROLE_LIMITS: Record<UserRole, bigint> = {
  owner: 1_000_000_000n, // ₹1,00,00,000
  procurement_manager: 5_000_000n, // ₹50,000
  warehouse_manager: 0n,
  accounts_manager: 2_500_000n, // ₹25,000
  salesperson: 0n,
  external_ca: 0n,
};

@Injectable()
export class OidcAuthGuard implements CanActivate {
  private jwks = process.env.OIDC_ISSUER_URL
    ? createRemoteJWKSet(
        new URL(`${process.env.OIDC_ISSUER_URL}/protocol/openid-connect/certs`),
      )
    : null;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const authHeader: string | undefined = req.headers['authorization'];
    const devBypassAllowed =
      process.env.NODE_ENV !== 'production' &&
      (process.env.DEV_AUTH_BYPASS === 'true' || !authHeader);

    if (devBypassAllowed && (!authHeader || authHeader === 'Bearer dev-token')) {
      const requestedRole = String(req.headers['x-dev-role'] ?? 'owner') as UserRole;
      const role: UserRole = VALID_ROLES.includes(requestedRole) ? requestedRole : 'owner';
      const tenantId = String(
        req.headers['x-dev-tenant'] ?? '00000000-0000-0000-0000-000000000001',
      );
      req.auth = {
        sub: `dev-${role}`,
        tenantId,
        userId: `00000000-0000-0000-0000-00000000010${VALID_ROLES.indexOf(role) + 1}`,
        role,
        branchId: '00000000-0000-0000-0000-000000000011',
        approvalLimitPaise: DEFAULT_ROLE_LIMITS[role],
      } satisfies AuthContext;
      return true;
    }

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }
    const token = authHeader.slice(7);

    if (!this.jwks) {
      throw new UnauthorizedException('OIDC_ISSUER_URL is not configured');
    }

    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: process.env.OIDC_ISSUER_URL,
      });
      req.auth = {
        sub: String(payload.sub),
        tenantId: String(payload['tenant_id'] ?? ''),
        userId: String(payload['user_id'] ?? ''),
        role: (payload['role'] as UserRole) ?? 'salesperson',
        branchId: payload['branch_id'] ? String(payload['branch_id']) : undefined,
        approvalLimitPaise: BigInt(String(payload['approval_limit_paise'] ?? '0')),
      } satisfies AuthContext;
      if (!req.auth.tenantId) {
        throw new UnauthorizedException('Token missing tenant_id claim');
      }
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
