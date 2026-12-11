import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { parseIdempotencyKey } from './idempotency-key.js';
import {
  AssignmentCreateSchema,
  StatusChangeSchema,
  UpdateCreateSchema,
} from './support-cases.schemas.js';
import type {
  AssignmentCreate,
  StatusChange,
  UpdateCreate,
} from './support-cases.schemas.js';
import { SupportCaseWorkService } from './support-case-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/support_work.py` (`company_router`). */
@Controller('companies/:companyId/support-cases/:caseId')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanySupportCaseWorkController {
  constructor(private readonly work: SupportCaseWorkService) {}

  @Get('updates')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async updates(
    @Param('caseId') caseId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.companyUpdates(membership.companyId, caseId);
  }

  @Post('updates')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async message(
    @Param('caseId') caseId: string,
    @Body({ schema: UpdateCreateSchema }) body: UpdateCreate,
    @CurrentMembership() membership: CompanyMembership,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { view, created } = await this.work.companyMessage(
      membership.companyId,
      caseId,
      membership.userId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
    res.status(created ? 201 : 200);
    return view;
  }

  @Post('status')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async status(
    @Param('caseId') caseId: string,
    @Body({ schema: StatusChangeSchema }) body: StatusChange,
    @CurrentMembership() membership: CompanyMembership,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    return this.work.companyStatus(
      membership.companyId,
      caseId,
      membership.userId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
  }

  @Get('assignments')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async assignments(
    @Param('caseId') caseId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.companyAssignments(membership.companyId, caseId);
  }

  @Post('assignments')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async assign(
    @Param('caseId') caseId: string,
    @Body({ schema: AssignmentCreateSchema }) body: AssignmentCreate,
    @CurrentMembership() membership: CompanyMembership,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { view, created } = await this.work.assign(
      membership.companyId,
      caseId,
      membership.userId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
    res.status(created ? 201 : 200);
    return view;
  }

  @Delete('assignments/:technicianId')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async unassign(
    @Param('caseId') caseId: string,
    @Param('technicianId') technicianId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.unassign(
      membership.companyId,
      caseId,
      technicianId,
      membership.userId,
    );
  }
}
