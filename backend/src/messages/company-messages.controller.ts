import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import { evidenceStorage } from '../common/evidence-storage.js';
import { Action, Scope } from '../permissions/permissions.js';
import { OneFile, sendFile, uploadOf } from './attachment.js';
import { MessageSchema, PeopleQuerySchema } from './messages.schemas.js';
import type { MessageBody, PeopleQuery } from './messages.schemas.js';
import { MessagesService } from './messages.service.js';

/** The office's chats with customers and technicians. */
@Controller('companies/:companyId/messages')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_UPDATE, Scope.COMPANY)
export class CompanyMessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async people(
    @Query({ schema: PeopleQuerySchema }) query: PeopleQuery,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.messages.people(membership.companyId, query.kind);
  }

  @Get('unread')
  @Header('Cache-Control', 'no-store')
  async unread(@CurrentMembership() membership: CompanyMembership) {
    return this.messages.unread(membership.companyId);
  }

  @Get(':personId')
  @Header('Cache-Control', 'no-store')
  async thread(
    @Param('personId', ParseUUIDPipe) personId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.messages.thread(membership.companyId, personId);
  }

  @Post(':personId')
  @Header('Cache-Control', 'no-store')
  @OneFile()
  async send(
    @Param('personId', ParseUUIDPipe) personId: string,
    @Body({ schema: MessageSchema }) body: MessageBody,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    return this.messages.send(
      membership.companyId,
      personId,
      membership.userId,
      body.body,
      uploadOf(file),
      evidenceStorage(),
    );
  }

  @Get(':personId/files/:messageId')
  async file(
    @Param('personId', ParseUUIDPipe) personId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @CurrentMembership() membership: CompanyMembership,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendFile(
      res,
      await this.messages.attachment(
        membership.companyId,
        personId,
        messageId,
        evidenceStorage(),
      ),
    );
  }
}
