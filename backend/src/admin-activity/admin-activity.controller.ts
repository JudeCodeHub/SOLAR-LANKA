import { Controller, Get, Header, UseGuards } from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { AdminActivityService } from './admin-activity.service.js';

/** Ported from the FastAPI backend's `app/api/routes/admin_activity.py`. */
@Controller('admin/activity')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.PLATFORM_ACTIVITY_READ, Scope.PLATFORM)
export class AdminActivityController {
  constructor(private readonly adminActivity: AdminActivityService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async read() {
    return this.adminActivity.summary();
  }
}
