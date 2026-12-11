import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { QuotationRequestCreateSchema } from './quotation-requests.schemas.js';
import type { QuotationRequestCreate } from './quotation-requests.schemas.js';
import { QuotationRequestsService } from './quotation-requests.service.js';

/** Ported from the FastAPI backend's `app/api/routes/quotation_requests.py`. */
@Controller('users/me/requests')
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class QuotationRequestsController {
  constructor(private readonly requests: QuotationRequestsService) {}

  @Post(':requestId/withdraw')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.REQUEST_WITHDRAW, Scope.OWNER)
  async withdrawRequest(
    @Param('requestId') requestId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.requests.withdrawRequest(user.id, requestId);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.REQUEST_READ, Scope.OWNER)
  async listRequests(
    @CurrentUser() user: AppUser,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.requests.listRequests(user.id, pagination);
  }

  @Get(':requestId')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.REQUEST_READ, Scope.OWNER)
  async requestDetail(
    @Param('requestId') requestId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.requests.requestDetail(user.id, requestId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @HttpCode(201)
  @RequireAction(Action.REQUEST_CREATE, Scope.OWNER)
  async submitRequest(
    @Body({ schema: QuotationRequestCreateSchema })
    body: QuotationRequestCreate,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const UUID_PATTERN =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!idempotencyKey || !UUID_PATTERN.test(idempotencyKey)) {
      throw new BadRequestException(
        'Idempotency-Key header must be a valid UUID.',
      );
    }
    const { body: result, alreadyExisted } = await this.requests.submitRequest(
      user.id,
      idempotencyKey,
      body,
    );
    if (alreadyExisted) response.status(200);
    return result;
  }
}
