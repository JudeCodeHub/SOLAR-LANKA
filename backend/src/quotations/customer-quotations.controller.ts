import {
  Controller,
  Get,
  Header,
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
import { CustomerQuotationsService } from './customer-quotations.service.js';

/** Ported from the FastAPI backend's `app/api/routes/customer_quotations.py`. */
@Controller('users/me/requests/:requestId/quotations')
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class CustomerQuotationsController {
  constructor(private readonly customerQuotations: CustomerQuotationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async listRequestOffers(
    @Param('requestId') requestId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.customerQuotations.listRequestOffers(user.id, requestId);
  }

  @Get('compare')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_COMPARE, Scope.OWNER)
  async compareCurrentOffers(
    @Param('requestId') requestId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.customerQuotations.compareCurrentOffers(user.id, requestId);
  }

  @Get(':quotationId/revisions')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async customerRevisionHistory(
    @Param('requestId') requestId: string,
    @Param('quotationId') quotationId: string,
    @CurrentUser() user: AppUser,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.customerQuotations.customerRevisionHistory(
      user.id,
      requestId,
      quotationId,
      pagination,
    );
  }

  @Get(':quotationId/revisions/:revisionId')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_READ, Scope.OWNER)
  async customerRevisionDetail(
    @Param('requestId') requestId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.customerQuotations.customerRevisionDetail(
      user.id,
      requestId,
      quotationId,
      revisionId,
    );
  }

  @Post(':quotationId/revisions/:revisionId/decline')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.QUOTATION_DECLINE, Scope.OWNER)
  async declineQuotationRevision(
    @Param('requestId') requestId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.customerQuotations.declineQuotationRevision(
      user.id,
      requestId,
      quotationId,
      revisionId,
    );
  }

  @Post(':quotationId/revisions/:revisionId/accept')
  @Header('Cache-Control', 'no-store')
  @HttpCode(201)
  @RequireAction(Action.QUOTATION_ACCEPT, Scope.OWNER)
  async acceptQuotationRevision(
    @Param('requestId') requestId: string,
    @Param('quotationId') quotationId: string,
    @Param('revisionId') revisionId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { body, alreadyExisted } =
      await this.customerQuotations.acceptQuotationRevision(
        user.id,
        requestId,
        quotationId,
        revisionId,
      );
    if (alreadyExisted) response.status(200);
    return body;
  }
}
