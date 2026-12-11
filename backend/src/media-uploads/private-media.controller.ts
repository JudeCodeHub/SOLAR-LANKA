import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { AssetCategory } from '../common/media-policy.js';
import { policyFor } from '../common/media-policy.js';
import { PrivateMediaService } from './private-media.service.js';

const MAX_BYTES = policyFor(AssetCategory.COMPANY_CREDENTIAL_DOCUMENT).maxBytes;

/** Ported from the FastAPI backend's `app/api/routes/private_media.py`. */
@Controller('media')
@UseGuards(RequireLocalUserGuard)
export class PrivateMediaController {
  constructor(private readonly privateMedia: PrivateMediaService) {}

  @Post('companies/:companyId/credential-documents')
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_BYTES + 1 },
    }),
  )
  async upload(
    @CurrentUser() user: AppUser,
    @Param('companyId') companyId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.privateMedia.uploadCredentialDocument(user, companyId, {
      buffer: file.buffer,
      mimetype: file.mimetype,
    });
  }

  @Get('private-attachments/:assetId')
  async download(
    @CurrentUser() user: AppUser,
    @Param('assetId') assetId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const content = await this.privateMedia.downloadPrivateAttachment(
      user,
      assetId,
    );
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'attachment; filename="credential.pdf"',
      'Content-Type': 'application/pdf',
    });
    return content;
  }

  @Put('private-attachments/:assetId')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_BYTES + 1 },
    }),
  )
  async replace(
    @CurrentUser() user: AppUser,
    @Param('assetId') assetId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.privateMedia.replacePrivateAttachment(user, assetId, {
      buffer: file.buffer,
      mimetype: file.mimetype,
    });
  }
}
