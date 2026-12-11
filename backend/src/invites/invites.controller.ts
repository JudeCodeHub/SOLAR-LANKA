import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action } from '../permissions/permissions.js';
import { InvitesService } from './invites.service.js';

@Controller('companies/:companyId')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.MEMBERSHIP_MANAGE)
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Post('invites')
  @Header('Cache-Control', 'no-store')
  async createInvite(@CurrentMembership() membership: CompanyMembership) {
    return this.invites.createInvite(membership.companyId, membership.userId);
  }

  @Get('invites')
  @Header('Cache-Control', 'no-store')
  async listInvites(@CurrentMembership() membership: CompanyMembership) {
    return this.invites.listInvites(membership.companyId);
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

  @Get('members')
  @Header('Cache-Control', 'no-store')
  async listMembers(@CurrentMembership() membership: CompanyMembership) {
    return this.invites.listMembers(membership.companyId);
  }
}
