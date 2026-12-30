import {
  Body,
  Controller,
  Header,
  Param,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import {
  EVIDENCE_MAX_BYTES,
  evidenceStorage,
} from '../common/evidence-storage.js';
import {
  InstallationSubmissionsService,
  MAX_PHOTOS,
} from './installation-submissions.service.js';
import { SubmissionCreateSchema } from './installations.schemas.js';
import type { SubmissionCreate } from './installations.schemas.js';

/** What the technician app calls to send proof for a step. */
@Controller('technician/installations')
@UseGuards(RequireLocalUserGuard)
export class TechnicianSubmissionsController {
  constructor(private readonly submissions: InstallationSubmissionsService) {}

  @Post(':installationId/milestones/:milestoneId/submissions')
  @Header('Cache-Control', 'no-store')
  @UseInterceptors(
    FilesInterceptor('photos', MAX_PHOTOS, {
      storage: memoryStorage(),
      limits: { fileSize: EVIDENCE_MAX_BYTES + 1 },
    }),
  )
  async submit(
    @Param('installationId') installationId: string,
    @Param('milestoneId') milestoneId: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
    @Body({ schema: SubmissionCreateSchema }) body: SubmissionCreate,
    @CurrentUser() user: AppUser,
  ) {
    return this.submissions.submit(
      installationId,
      milestoneId,
      user.id,
      (files ?? []).map((file) => ({
        content: file.buffer,
        mimeType: file.mimetype,
      })),
      body.note || null,
      evidenceStorage(),
    );
  }
}
