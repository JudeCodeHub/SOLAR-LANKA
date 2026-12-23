import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action, Scope } from '../permissions/permissions.js';
import { SiteVisitsService } from './site-visits.service.js';

/**
 * Flat, company-wide site-visits list — backs the standalone Site visits page.
 * Distinct from CompanySiteVisitsController, which is scoped under a specific
 * installation and handles confirm/propose/cancel.
 */
@Controller('companies/:companyId/site-visits')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanySiteVisitsListController {
  constructor(private readonly siteVisits: SiteVisitsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async companySiteVisitsList(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.siteVisits.companyFlatList(membership.companyId, pagination);
  }
}
