import { Controller, Get, Header, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { OverviewService } from './overview.service.js';

@Controller('companies/:companyId/overview')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class OverviewController {
  constructor(private readonly overview: OverviewService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.COMPANY_READ_PRIVATE, Scope.COMPANY)
  async summary(@CurrentMembership() membership: CompanyMembership) {
    return this.overview.summary(membership.companyId);
  }
}
