import { Body, Controller, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { InviteAcceptSchema } from './invites.schemas.js';
import type { InviteAccept } from './invites.schemas.js';
import { InvitesService } from './invites.service.js';

@Controller('invites')
@UseGuards(RequireLocalUserGuard)
export class InviteAcceptController {
  constructor(private readonly invites: InvitesService) {}

  @Post('accept')
  async acceptInvite(
    @Body({ schema: InviteAcceptSchema }) body: InviteAccept,
    @CurrentUser() user: AppUser,
  ) {
    return this.invites.acceptInvite(user.id, body.code);
  }
}
