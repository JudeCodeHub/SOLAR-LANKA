import {
  Body,
  Controller,
  Header,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import {
  AcceptSchema,
  CancelSchema,
  RescheduleSchema,
  SiteVisitCreateSchema,
} from './site-visits.schemas.js';
import type {
  Accept,
  Cancel,
  Reschedule,
  SiteVisitCreate,
} from './site-visits.schemas.js';
import { SiteVisitsService } from './site-visits.service.js';

/** Ported from the FastAPI backend's `app/api/routes/site_visits.py` (`customer_router`). */
@Controller('users/me/installations/:installationId/site-visits')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.INSTALLATION_READ, Scope.OWNER)
export class CustomerSiteVisitsController {
  constructor(private readonly siteVisits: SiteVisitsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Param('installationId') installationId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.siteVisits.myVisits(installationId, user.id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async request(
    @Param('installationId') installationId: string,
    @Body({ schema: SiteVisitCreateSchema }) body: SiteVisitCreate,
    @CurrentUser() user: AppUser,
  ) {
    return this.siteVisits.requestVisit(installationId, user.id, body);
  }

  @Post(':visitId/accept')
  @Header('Cache-Control', 'no-store')
  async accept(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: AcceptSchema }) body: Accept,
    @CurrentUser() user: AppUser,
  ) {
    return this.siteVisits.acceptAlternative(
      installationId,
      visitId,
      user.id,
      body,
    );
  }

  @Post(':visitId/reschedule')
  @Header('Cache-Control', 'no-store')
  async reschedule(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: RescheduleSchema }) body: Reschedule,
    @CurrentUser() user: AppUser,
  ) {
    return this.siteVisits.customerReschedule(
      installationId,
      visitId,
      user.id,
      body,
    );
  }

  @Post(':visitId/cancel')
  @Header('Cache-Control', 'no-store')
  async cancel(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @Body({ schema: CancelSchema }) body: Cancel,
    @CurrentUser() user: AppUser,
  ) {
    return this.siteVisits.customerCancel(
      installationId,
      visitId,
      user.id,
      body,
    );
  }
}
