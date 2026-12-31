import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Res,
  UseGuards,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { evidenceStorage } from '../common/evidence-storage.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  CompanyCompleteBodySchema,
  NoteBodySchema,
} from './site-visit-work.schemas.js';
import type {
  CompanyCompleteBody,
  NoteBody,
} from './site-visit-work.schemas.js';
import { SiteVisitWorkService } from './site-visit-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/site_visit_work.py` (`company_router`). */
@Controller(
  'companies/:companyId/installations/:installationId/site-visits/:visitId',
)
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanySiteVisitWorkController {
  constructor(private readonly work: SiteVisitWorkService) {}

  @Get('work')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async work_(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.companyWork(installationId, visitId, membership.companyId);
  }

  @Post('complete')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async complete(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: CompanyCompleteBodySchema }) body: CompanyCompleteBody,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.companyComplete(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post('notes')
  @RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
  async addNote(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: NoteBodySchema }) body: NoteBody,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.work.companyNote(
      installationId,
      visitId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Get('evidence/:assetId')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async download(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Param('assetId') assetId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.work.companyDownload(
      installationId,
      visitId,
      membership.companyId,
      assetId,
      evidenceStorage(),
    );
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="visit-photo.${result.extension}"`,
      'Content-Type': result.mimeType,
    });
    // A bare Buffer would be sent as JSON.
    return new StreamableFile(result.content);
  }
}
