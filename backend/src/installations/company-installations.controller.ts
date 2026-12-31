import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  StreamableFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import {
  EVIDENCE_MAX_BYTES,
  evidenceStorage,
} from '../common/evidence-storage.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  InternalNoteCreateSchema,
  SubmissionReturnSchema,
  MilestoneScheduleUpdateSchema,
  MilestoneTransitionSchema,
} from './installations.schemas.js';
import type {
  InternalNoteCreate,
  MilestoneScheduleUpdate,
  MilestoneTransition,
  SubmissionReturn,
} from './installations.schemas.js';
import { InstallationSubmissionsService } from './installation-submissions.service.js';
import { InstallationsService } from './installations.service.js';

/** Ported from the FastAPI backend's `app/api/routes/installations.py` (`company_router`). */
@Controller('companies/:companyId/installations')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
export class CompanyInstallationsController {
  constructor(
    private readonly installations: InstallationsService,
    private readonly submissions: InstallationSubmissionsService,
  ) {}

  @Post(':installationId/submissions/:submissionId/approve')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  async approveSubmission(
    @Param('installationId') installationId: string,
    @Param('submissionId') submissionId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.submissions.approve(
      installationId,
      submissionId,
      membership.companyId,
      membership.userId,
    );
  }

  @Post(':installationId/submissions/:submissionId/return')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  async returnSubmission(
    @Param('installationId') installationId: string,
    @Param('submissionId') submissionId: string,
    @Body({ schema: SubmissionReturnSchema }) body: SubmissionReturn,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.submissions.giveBack(
      installationId,
      submissionId,
      membership.companyId,
      membership.userId,
      body.reason,
    );
  }

  @Post(':installationId/cancel')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  async cancelJob(
    @Param('installationId') installationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.cancelJob(
      installationId,
      membership.companyId,
      membership.userId,
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async list(
    @CurrentMembership() membership: CompanyMembership,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.installations.listCompanyInstallations(
      membership.companyId,
      pagination,
    );
  }

  @Get(':installationId')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async progress(
    @Param('installationId') installationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.companyInstallationProgress(
      installationId,
      membership.companyId,
    );
  }

  @Put(':installationId/milestones/:milestoneId')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  async transitionMilestone(
    @Param('installationId') installationId: string,
    @Param('milestoneId') milestoneId: string,
    @Body({ schema: MilestoneTransitionSchema }) body: MilestoneTransition,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.transitionMilestone(
      installationId,
      milestoneId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':installationId/milestones/:milestoneId/updates')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  async recordMilestoneUpdate(
    @Param('installationId') installationId: string,
    @Param('milestoneId') milestoneId: string,
    @Body({ schema: MilestoneScheduleUpdateSchema })
    body: MilestoneScheduleUpdate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.recordMilestoneUpdate(
      installationId,
      milestoneId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Post(':installationId/internal-notes')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_INTERNAL_NOTE, Scope.COMPANY)
  async createInternalNote(
    @Param('installationId') installationId: string,
    @Body({ schema: InternalNoteCreateSchema }) body: InternalNoteCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.createInternalNote(
      installationId,
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Get(':installationId/internal-notes')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_INTERNAL_NOTE, Scope.COMPANY)
  async listInternalNotes(
    @Param('installationId') installationId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.listInternalNotes(
      installationId,
      membership.companyId,
      50,
    );
  }

  @Post(':installationId/evidence')
  @Header('Cache-Control', 'no-store')
  @RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: EVIDENCE_MAX_BYTES + 1 },
    }),
  )
  async uploadEvidence(
    @Param('installationId') installationId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.installations.uploadEvidence(
      installationId,
      membership.companyId,
      membership.userId,
      { content: file.buffer, mimeType: file.mimetype },
      evidenceStorage(),
    );
  }

  @Get(':installationId/evidence/:assetId')
  @RequireCompanyPermission(Action.INSTALLATION_READ, Scope.COMPANY)
  async downloadEvidence(
    @Param('installationId') installationId: string,
    @Param('assetId') assetId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.installations.downloadEvidence(
      installationId,
      membership.companyId,
      assetId,
      evidenceStorage(),
    );
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="evidence.${result.extension}"`,
      'Content-Type': result.mimeType,
    });
    // A bare Buffer would be sent as JSON.
    return new StreamableFile(result.content);
  }
}
