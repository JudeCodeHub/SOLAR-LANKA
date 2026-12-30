import {
  Controller,
  Get,
  Header,
  Param,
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
import { SupportCasesService } from './support-cases.service.js';

/** Ported from the FastAPI backend's `app/api/routes/support.py` (`company_router`). */
@Controller('companies/:companyId/support-cases')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
export class CompanySupportCasesController {
  constructor(private readonly support: SupportCasesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async companyCases(@CurrentMembership() membership: CompanyMembership) {
    return this.support.companyCases(membership.companyId);
  }

  @Get(':caseId')
  @Header('Cache-Control', 'no-store')
  async companyCase(
    @Param('caseId') caseId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.support.companyCaseView(membership.companyId, caseId);
  }

  @Get(':caseId/attachments/:assetId')
  async companyPhoto(
    @Param('caseId') caseId: string,
    @Param('assetId') assetId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.support.companyPhoto(
      membership.companyId,
      caseId,
      assetId,
      evidenceStorage(),
    );
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="support-photo.${result.extension}"`,
      'Content-Type': result.mimeType,
    });
    // A bare Buffer would be sent as JSON.
    return new StreamableFile(result.content);
  }
}
