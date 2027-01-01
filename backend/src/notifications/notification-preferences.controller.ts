import { Body, Controller, Get, Header, Put, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { PreferencesInputSchema } from './notifications.schemas.js';
import type { PreferencesInput } from './notifications.schemas.js';
import { NotificationsService } from './notifications.service.js';

/** Ported from the FastAPI backend's `app/api/routes/notifications.py` (`preferences_router`). */
@Controller('users/me/notification-preferences')
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class NotificationPreferencesController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_READ, Scope.SELF)
  async read(@CurrentUser() user: AppUser) {
    return this.notifications.readPreferences(user.id);
  }

  @Get('sent')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_READ, Scope.SELF)
  async sent(@CurrentUser() user: AppUser) {
    return this.notifications.sentEmails(user.id);
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_MARK_READ, Scope.SELF)
  async save(
    @CurrentUser() user: AppUser,
    @Body({ schema: PreferencesInputSchema }) body: PreferencesInput,
  ) {
    return this.notifications.savePreferences(user.id, body);
  }
}
