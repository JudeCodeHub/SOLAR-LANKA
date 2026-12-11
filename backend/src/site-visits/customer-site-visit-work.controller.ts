import { Controller, Get, Header, Param, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { SiteVisitWorkService } from './site-visit-work.service.js';

/** Ported from the FastAPI backend's `app/api/routes/site_visit_work.py` (`customer_router`). */
@Controller('users/me/installations/:installationId/site-visits/:visitId')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.INSTALLATION_READ, Scope.OWNER)
export class CustomerSiteVisitWorkController {
  constructor(private readonly work: SiteVisitWorkService) {}

  @Get('history')
  @Header('Cache-Control', 'no-store')
  async history(
    @Param('installationId') installationId: string,
    @Param('visitId') visitId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.work.customerHistory(installationId, visitId, user.id);
  }
}
