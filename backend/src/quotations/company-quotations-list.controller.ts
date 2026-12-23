import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action, Scope } from '../permissions/permissions.js';
import { CompanyQuotationsService } from './company-quotations.service.js';

/**
 * Flat, company-wide quotations list — backs the standalone Offers page.
 * Distinct from CompanyQuotationsController, which is scoped under a
 * specific enquiry/delivery and handles the draft/send/revise lifecycle.
 */
@Controller('companies/:companyId/quotations')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanyQuotationsListController {
  constructor(private readonly quotations: CompanyQuotationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.QUOTATION_READ, Scope.DELIVERY_COMPANY)
  async companyQuotationsList(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.quotations.companyQuotationsList(
      membership.companyId,
      pagination,
    );
  }
}
