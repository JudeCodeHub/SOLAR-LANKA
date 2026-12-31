import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { evidenceStorage } from '../common/evidence-storage.js';
import { OneFile, sendFile, uploadOf } from './attachment.js';
import { MessageSchema } from './messages.schemas.js';
import type { MessageBody } from './messages.schemas.js';
import { MessagesService } from './messages.service.js';

/** What the customer and technician apps call: their own chat with a company. */
@Controller('users/me/messages/:companyId')
@UseGuards(RequireLocalUserGuard)
export class MyMessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.messages.myMessages(companyId, user.id);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @OneFile()
  async send(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body({ schema: MessageSchema }) body: MessageBody,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AppUser,
  ) {
    return this.messages.myMessage(
      companyId,
      user.id,
      body.body,
      uploadOf(file),
      evidenceStorage(),
    );
  }

  @Get('files/:messageId')
  async file(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @CurrentUser() user: AppUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendFile(
      res,
      await this.messages.attachment(
        companyId,
        user.id,
        messageId,
        evidenceStorage(),
      ),
    );
  }
}
