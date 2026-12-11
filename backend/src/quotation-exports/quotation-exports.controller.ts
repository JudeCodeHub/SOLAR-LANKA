import {
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { QuotationExportsService } from './quotation-exports.service.js';

/** Ported from the FastAPI backend's `app/api/routes/quotation_exports.py`. */
@Controller()
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class QuotationExportsController {
  constructor(private readonly exports: QuotationExportsService) {}

  @Post(
    'users/me/requests/:requestId/quotations/:quotationId/revisions/:revisionId/export',
  )
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async requestExport(
    @Param('requestId') requestId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.exports.requestExport(
      user.id,
      requestId,
      quotationId,
      revisionId,
    );
  }

  @Get('users/me/exports/:exportId')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async exportStatus(
    @Param('exportId') exportId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.exports.exportStatus(user.id, exportId);
  }

  @Get('users/me/exports/:exportId/file')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async exportFile(
    @Param('exportId') exportId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { content, headers } = await this.exports.exportFile(
      user.id,
      exportId,
    );
    res.set({ ...headers, 'Content-Type': 'application/pdf' });
    return content;
  }
}
