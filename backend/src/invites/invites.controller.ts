import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action } from '../permissions/permissions.js';
import { InviteCreateSchema } from './invites.schemas.js';
import type { InviteCreate } from './invites.schemas.js';
import { InvitesService } from './invites.service.js';
import { TeamService } from './team.service.js';

@Controller('companies/:companyId')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.MEMBERSHIP_MANAGE)
export class InvitesController {
  constructor(
    private readonly invites: InvitesService,
    private readonly team: TeamService,
  ) {}

  @Post('invites')
  @Header('Cache-Control', 'no-store')
  async createInvite(
    @Body({ schema: InviteCreateSchema }) body: InviteCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.invites.createInvite(
      membership.companyId,
      membership.userId,
      body,
    );
  }

  @Delete('invites/:inviteId')
  @HttpCode(204)
  async revokeInvite(
    @Param('inviteId') inviteId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.invites.revokeInvite(
      membership.companyId,
      inviteId,
      membership.userId,
    );
  }

  @Get('team')
  @Header('Cache-Control', 'no-store')
  async list(@CurrentMembership() membership: CompanyMembership) {
    return this.team.team(membership.companyId);
  }

  @Delete('members/:userId')
  @HttpCode(204)
  async removeTechnician(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.team.removeTechnician(
      membership.companyId,
      userId,
      membership.userId,
    );
  }
}
