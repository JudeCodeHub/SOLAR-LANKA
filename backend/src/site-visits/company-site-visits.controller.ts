import {
  Body,
  Controller,
  Header,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  BookSchema,
  ConfirmSchema,
  MoveSchema,
  ProposeSchema,
  StaffCancelSchema,
} from './site-visits.schemas.js';
import type {
  Book,
  Cancel,
  Confirm,
  Move,
  Propose,
} from './site-visits.schemas.js';
import { SiteVisitsService } from './site-visits.service.js';

/** Ported from the FastAPI backend's `app/api/routes/site_visits.py` (`company_router`). */
@Controller('companies/:companyId/installations/:installationId/site-visits')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanySiteVisitsController {
  constructor(private readonly siteVisits: SiteVisitsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async list(
    @Param('installationId') installationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.companyVisits(installationId, membership.companyId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async book(
    @Param('installationId') installationId: string,
    @Body({ schema: BookSchema }) body: Book,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.bookVisit(
      installationId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':visitId/move')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async move(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: MoveSchema }) body: Move,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.moveVisit(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':visitId/confirm')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async confirm(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: ConfirmSchema }) body: Confirm,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.confirmVisit(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':visitId/propose')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async propose(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: ProposeSchema }) body: Propose,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.proposeAlternatives(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':visitId/cancel')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async cancel(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: StaffCancelSchema }) body: Cancel,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.siteVisits.companyCancel(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }
}
