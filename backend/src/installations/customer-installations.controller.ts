import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { InstallationsService } from './installations.service.js';

/** Ported from the FastAPI backend's `app/api/routes/installations.py` (`customer_router`). */
@Controller('users/me/installations')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.INSTALLATION_READ, Scope.OWNER)
export class CustomerInstallationsController {
  constructor(private readonly installations: InstallationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @CurrentUser() user: AppUser,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.installations.listCustomerInstallations(user.id, pagination);
  }

  @Get(':installationId')
  @Header('Cache-Control', 'no-store')
  async progress(
    @Param('installationId') installationId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.installations.customerInstallationProgress(
      installationId,
      user.id,
    );
  }
}
