import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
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
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import {
  EVIDENCE_MAX_BYTES,
  evidenceStorage,
} from '../common/evidence-storage.js';
import {
  CompleteBodySchema,
  NoteBodySchema,
} from './site-visit-work.schemas.js';
import type { CompleteBody, NoteBody } from './site-visit-work.schemas.js';
import { SiteVisitWorkService } from './site-visit-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/site_visit_work.py` (`technician_router`). */
@Controller('technician/site-visits')
@UseGuards(RequireLocalUserGuard)
export class TechnicianSiteVisitsController {
  constructor(private readonly work: SiteVisitWorkService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async myVisits(@CurrentUser() user: AppUser) {
    return this.work.myVisits(user.id);
  }

  @Get(':visitId')
  @Header('Cache-Control', 'no-store')
  async myVisit(
    @Param('visitId') visitId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.work.myVisit(user.id, visitId);
  }

  @Post(':visitId/complete')
  @Header('Cache-Control', 'no-store')
  async complete(
    @Param('visitId') visitId: string,
    @Body({ schema: CompleteBodySchema }) body: CompleteBody,
    @CurrentUser() user: AppUser,
  ) {
    return this.work.technicianComplete(user.id, visitId, body);
  }

  @Post(':visitId/notes')
  async addNote(
    @Param('visitId') visitId: string,
    @Body({ schema: NoteBodySchema }) body: NoteBody,
    @CurrentUser() user: AppUser,
  ) {
    return this.work.technicianNote(user.id, visitId, body);
  }

  @Post(':visitId/evidence')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: EVIDENCE_MAX_BYTES + 1 },
    }),
  )
  async upload(
    @Param('visitId') visitId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AppUser,
  ) {
    return this.work.technicianUpload(
      user.id,
      visitId,
      { content: file.buffer, mimeType: file.mimetype },
      evidenceStorage(),
    );
  }

  @Get(':visitId/evidence/:assetId')
  async download(
    @Param('visitId') visitId: string,
    @Param('assetId') assetId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.work.technicianDownload(
      user.id,
      visitId,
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
