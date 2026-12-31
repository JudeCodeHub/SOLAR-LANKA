import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  AvailabilityQuerySchema,
  CalendarQuerySchema,
} from './site-visits.schemas.js';
import type {
  AvailabilityQuery,
  CalendarQuery,
} from './site-visits.schemas.js';
import { SiteVisitsService } from './site-visits.service.js';

/**
 * The company-wide dispatch calendar. Actions on one visit sit under its
 * installation, in CompanySiteVisitsController.
 */
@Controller('companies/:companyId/site-visits')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanySiteVisitsListController {
  constructor(private readonly siteVisits: SiteVisitsService) {}

  @Get('calendar')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async calendar(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: CalendarQuerySchema }) query: CalendarQuery,
  ) {
    return this.siteVisits.calendar(membership.companyId, query);
  }

  @Get('availability')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async availability(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: AvailabilityQuerySchema }) query: AvailabilityQuery,
  ) {
    return this.siteVisits.busyTechnicians(membership.companyId, query);
  }
}
