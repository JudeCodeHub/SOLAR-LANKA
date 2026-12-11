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
} from '@nestjs/common';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { parseIdempotencyKey } from './idempotency-key.js';
import {
  StatusChangeSchema,
  UpdateCreateSchema,
} from './support-cases.schemas.js';
import type { StatusChange, UpdateCreate } from './support-cases.schemas.js';
import { SupportCaseWorkService } from './support-case-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/support_work.py` (`customer_router`). */
@Controller('users/me/support-cases/:caseId')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.INSTALLATION_READ, Scope.OWNER)
export class CustomerSupportCaseWorkController {
  constructor(private readonly work: SupportCaseWorkService) {}

  @Get('updates')
  @Header('Cache-Control', 'no-store')
  async updates(@Param('caseId') caseId: string, @CurrentUser() user: AppUser) {
    return this.work.customerUpdates(user.id, caseId);
  }

  @Post('updates')
  @Header('Cache-Control', 'no-store')
  async message(
    @Param('caseId') caseId: string,
    @Body({ schema: UpdateCreateSchema }) body: UpdateCreate,
    @CurrentUser() user: AppUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { view, created } = await this.work.customerMessage(
      user.id,
      caseId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
    res.status(created ? 201 : 200);
    return view;
  }

  @Post('status')
  @Header('Cache-Control', 'no-store')
  async status(
    @Param('caseId') caseId: string,
    @Body({ schema: StatusChangeSchema }) body: StatusChange,
    @CurrentUser() user: AppUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    return this.work.customerStatus(
      user.id,
      caseId,
      parseIdempotencyKey(idempotencyKey),
      body,
    );
  }
}
