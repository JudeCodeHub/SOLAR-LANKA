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
import { evidenceStorage } from '../common/evidence-storage.js';
import { policyFor } from '../common/media-policy.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  SUPPORT_EVIDENCE,
  SupportCasesService,
} from './support-cases.service.js';
import { SupportCaseCreateSchema } from './support-cases.schemas.js';
import type { SupportCaseCreate } from './support-cases.schemas.js';

const SUPPORT_EVIDENCE_MAX_BYTES = policyFor(SUPPORT_EVIDENCE).maxBytes;

/** Ported from the FastAPI backend's `app/api/routes/support.py` (`customer_router`). */
@Controller('users/me/support-cases')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.INSTALLATION_READ, Scope.OWNER)
export class CustomerSupportCasesController {
  constructor(private readonly support: SupportCasesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async myCases(@CurrentUser() user: AppUser) {
    return this.support.myCases(user.id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async openCase(
    @Body({ schema: SupportCaseCreateSchema }) body: SupportCaseCreate,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.status(201);
    return this.support.openCase(user.id, body);
  }

  @Get(':caseId')
  @Header('Cache-Control', 'no-store')
  async myCase(@Param('caseId') caseId: string, @CurrentUser() user: AppUser) {
    return this.support.myCase(user.id, caseId);
  }

  @Post(':caseId/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: SUPPORT_EVIDENCE_MAX_BYTES + 1 },
    }),
  )
  async attachPhoto(
    @Param('caseId') caseId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.status(201);
    return this.support.attachPhoto(
      user.id,
      caseId,
      { content: file.buffer, mimeType: file.mimetype },
      evidenceStorage(),
    );
  }

  @Get(':caseId/attachments/:assetId')
  async myPhoto(
    @Param('caseId') caseId: string,
    @Param('assetId') assetId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.support.myPhoto(
      user.id,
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
