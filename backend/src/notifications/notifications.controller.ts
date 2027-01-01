import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { AppSchema, NotificationQuerySchema } from './notifications.schemas.js';
import type { AppInput, NotificationQuery } from './notifications.schemas.js';
import { NotificationsService } from './notifications.service.js';

/** Ported from the FastAPI backend's `app/api/routes/notifications.py` (`router`). */
@Controller('users/me/notifications')
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_READ, Scope.SELF)
  async list(
    @CurrentUser() user: AppUser,
    @Query({ schema: NotificationQuerySchema }) query: NotificationQuery,
  ) {
    return this.notifications.list(user.id, query);
  }

  @Get('unread-count')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_READ, Scope.SELF)
  async unreadCount(
    @CurrentUser() user: AppUser,
    @Query({ schema: AppSchema }) query: AppInput,
  ) {
    return this.notifications.unreadCount(user.id, query.app);
  }

  @Post('read-all')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_MARK_READ, Scope.SELF)
  async markAllRead(
    @CurrentUser() user: AppUser,
    @Body({ schema: AppSchema }) body: AppInput,
  ) {
    return this.notifications.markAllRead(user.id, body.app);
  }

  @Get(':notificationId')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_READ, Scope.SELF)
  async get(
    @CurrentUser() user: AppUser,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.get(user.id, notificationId);
  }

  @Put(':notificationId/read')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_MARK_READ, Scope.SELF)
  async markRead(
    @CurrentUser() user: AppUser,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.markRead(user.id, notificationId);
  }

  @Put(':notificationId/unread')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.NOTIFICATION_MARK_READ, Scope.SELF)
  async markUnread(
    @CurrentUser() user: AppUser,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.markUnread(user.id, notificationId);
  }
}
