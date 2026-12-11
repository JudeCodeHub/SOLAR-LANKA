import { Body, Controller, Post, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action } from '../permissions/permissions.js';
import { MembershipCreateSchema } from './memberships.schemas.js';
import type { MembershipCreate } from './memberships.schemas.js';
import { MembershipsService } from './memberships.service.js';

@Controller('companies/:companyId/memberships')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.MEMBERSHIP_MANAGE)
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Post()
  async assignMembership(
    @Body({ schema: MembershipCreateSchema }) body: MembershipCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.memberships.assignMembership(
      membership.companyId,
      membership.userId,
      body,
    );
  }
}
