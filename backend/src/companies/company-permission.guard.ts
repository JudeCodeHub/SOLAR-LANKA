import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Reflector } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Request } from 'express';

import type { AppUser } from '../auth/users.service.js';
import { companyMemberships } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { requiredScopes } from '../permissions/permissions.js';
import type { Action, Scope } from '../permissions/permissions.js';
import { COMPANY_PERMISSION_KEY } from './company-permission.decorator.js';

export type CompanyMembership = typeof companyMemberships.$inferSelect;

/**
 * Ported from the FastAPI backend's `app/api/company_access.py`: resolve the
 * active membership for this request's `:companyId` and the already-verified
 * user (from `RequireLocalUserGuard`, which must run first), then check the
 * action-specific scope.
 */
@Injectable()
export class CompanyPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // A method's own @RequireCompanyPermission wins; otherwise fall back to the controller class's.
    const { action, scope } = this.reflector.getAllAndOverride<{
      action: Action;
      scope: Scope;
    }>(COMPANY_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    const request = context
      .switchToHttp()
      .getRequest<
        Request & { user: AppUser; membership?: CompanyMembership }
      >();
    const companyId = String(request.params.companyId);

    const [membership] = await this.db
      .select()
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.userId, request.user.id),
          eq(companyMemberships.companyId, companyId!),
          eq(companyMemberships.status, 'active'),
        ),
      )
      .limit(1);
    if (!membership) throw new ForbiddenException();
    if (!requiredScopes(action, membership.role).has(scope)) {
      throw new ForbiddenException();
    }
    request.membership = membership;
    return true;
  }
}
