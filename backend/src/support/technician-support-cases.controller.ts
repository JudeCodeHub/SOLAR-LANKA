import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Res,
  UseGuards,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { evidenceStorage } from '../common/evidence-storage.js';
import { parseIdempotencyKey } from './idempotency-key.js';
import { UpdateCreateSchema } from './support-cases.schemas.js';
import type { UpdateCreate } from './support-cases.schemas.js';
import { SupportCaseWorkService } from './support-case-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/support_work.py` (`technician_router`). */
@Controller('technician/support-cases')
@UseGuards(RequireLocalUserGuard)
export class TechnicianSupportCasesController {
  constructor(private readonly work: SupportCaseWorkService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async myCases(@CurrentUser() user: AppUser) {
    return this.work.myCases(user.id);
  }

  @Get(':caseId')
  @Header('Cache-Control', 'no-store')
  async myCase(@Param('caseId') caseId: string, @CurrentUser() user: AppUser) {
    return this.work.myCase(user.id, caseId);
  }

  @Post(':caseId/updates')
  @Header('Cache-Control', 'no-store')
  async update(
    @Param('caseId') caseId: string,
    @Body({ schema: UpdateCreateSchema }) body: UpdateCreate,
    @CurrentUser() user: AppUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { view, created } = await this.work.technicianUpdate(
      user.id,
      caseId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
    res.status(created ? 201 : 200);
    return view;
  }

  @Get(':caseId/attachments/:assetId')
  async photo(
    @Param('caseId') caseId: string,
    @Param('assetId') assetId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.work.technicianPhoto(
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
