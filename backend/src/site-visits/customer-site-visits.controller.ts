import { Controller, Header, Get, Param, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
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
}
