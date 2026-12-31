import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { SavedReplySchema } from './messages.schemas.js';
import type { SavedReply } from './messages.schemas.js';
import { SavedRepliesService } from './saved-replies.service.js';

@Controller('companies/:companyId/saved-replies')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
export class SavedRepliesController {
  constructor(private readonly replies: SavedRepliesService) {}

  @Get()
  async list(@CurrentMembership() membership: CompanyMembership) {
    return this.replies.list(membership.companyId);
  }

  @Post()
  async create(
    @Body({ schema: SavedReplySchema }) body: SavedReply,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.replies.create(membership.companyId, body);
  }

  @Patch(':replyId')
  async update(
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @Body({ schema: SavedReplySchema }) body: SavedReply,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.replies.update(membership.companyId, replyId, body);
  }

  @Delete(':replyId')
  @HttpCode(204)
  async remove(
    @Param('replyId', ParseUUIDPipe) replyId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await this.replies.remove(membership.companyId, replyId);
  }
}
