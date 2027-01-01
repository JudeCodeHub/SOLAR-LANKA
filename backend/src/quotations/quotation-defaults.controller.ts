import { Body, Controller, Get, Header, Put, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  QuotationDefaultsSchema,
  QuotationDefaultsService,
} from './quotation-defaults.service.js';
import type { QuotationDefaults } from './quotation-defaults.service.js';

@Controller('companies/:companyId/quotation-defaults')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class QuotationDefaultsController {
  constructor(private readonly defaults: QuotationDefaultsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.COMPANY_READ_PRIVATE, Scope.COMPANY)
  async read(@CurrentMembership() membership: CompanyMembership) {
    return this.defaults.read(membership.companyId);
  }

  @Put()
  @RequireCompanyPermission(Action.COMPANY_UPDATE, Scope.COMPANY)
  async save(
    @CurrentMembership() membership: CompanyMembership,
    @Body({ schema: QuotationDefaultsSchema }) body: QuotationDefaults,
  ) {
    return this.defaults.save(membership.companyId, body);
  }
}
