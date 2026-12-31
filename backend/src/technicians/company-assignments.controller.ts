import { Controller, Get, Param, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { TechniciansService } from './technicians.service.js';

/** Who goes to a job. The list fills itself from the visits booked. */
@Controller('companies/:companyId/installations/:installationId/assignments')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
export class CompanyAssignmentsController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  async list(
    @Param('installationId') installationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.technicians.listAssignments(
      installationId,
      membership.companyId,
    );
  }
}
