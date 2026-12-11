import {
  Body,
  Controller,
  Header,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { AccountStatusUpdateSchema } from './admin-users.schemas.js';
import type { AccountStatusUpdate } from './admin-users.schemas.js';
import { AdminUsersService } from './admin-users.service.js';

/** Ported from the FastAPI backend's `app/api/routes/admin_users.py`. */
@Controller('admin/users')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.USER_STATUS_MANAGE, Scope.PLATFORM)
export class AdminUsersController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @Patch(':userId/status')
  @Header('Cache-Control', 'no-store')
  async updateStatus(
    @CurrentUser() actor: AppUser,
    @Param('userId') userId: string,
    @Body({ schema: AccountStatusUpdateSchema }) body: AccountStatusUpdate,
  ) {
    return this.adminUsers.updateStatus(actor.id, userId, body);
  }
}
