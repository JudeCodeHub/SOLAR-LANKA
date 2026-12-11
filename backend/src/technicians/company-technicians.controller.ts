import { Controller, Get, Header, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { TechniciansService } from './technicians.service.js';

/** Ported from the FastAPI backend's `app/api/routes/technician.py` (`roster_router`). */
@Controller('companies/:companyId/technicians')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
export class CompanyTechniciansController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentMembership() membership: CompanyMembership) {
    return this.technicians.companyTechnicians(membership.companyId);
  }
}
