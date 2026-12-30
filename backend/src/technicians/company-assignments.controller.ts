import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { AssignmentCreateSchema } from './technicians.schemas.js';
import type { AssignmentCreate } from './technicians.schemas.js';
import { TechniciansService } from './technicians.service.js';

/** Ported from the FastAPI backend's `app/api/routes/technician.py` (`company_router`). */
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

  @Post()
  async assign(
    @Param('installationId') installationId: string,
    @Body({ schema: AssignmentCreateSchema }) body: AssignmentCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.technicians.assignTechnician(
      installationId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Put(':technicianId/supervisor')
  @HttpCode(204)
  async makeSupervisor(
    @Param('installationId') installationId: string,
    @Param('technicianId') technicianId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.technicians.makeSupervisor(
      installationId,
      technicianId,
      membership.companyId,
    );
  }

  @Delete(':technicianId')
  @HttpCode(204)
  async unassign(
    @Param('installationId') installationId: string,
    @Param('technicianId') technicianId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.technicians.unassignTechnician(
      installationId,
      technicianId,
      membership.companyId,
      membership.userId,
    );
  }
}
