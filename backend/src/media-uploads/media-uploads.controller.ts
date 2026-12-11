import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import {
  CompletedUploadSchema,
  UploadRequestSchema,
} from './media-uploads.schemas.js';
import type {
  CompletedUpload,
  UploadRequest,
} from './media-uploads.schemas.js';
import { MediaUploadsService } from './media-uploads.service.js';

/** Ported from the FastAPI backend's `app/api/routes/media_uploads.py`. */
@Controller('media')
@UseGuards(RequireLocalUserGuard)
export class MediaUploadsController {
  constructor(private readonly mediaUploads: MediaUploadsService) {}

  @Post('upload-requests')
  async requestUpload(
    @CurrentUser() user: AppUser,
    @Body({ schema: UploadRequestSchema }) body: UploadRequest,
  ) {
    return this.mediaUploads.requestUpload(user, body);
  }

  @Post('attachments')
  @HttpCode(201)
  async attach(
    @CurrentUser() user: AppUser,
    @Body({ schema: CompletedUploadSchema }) body: CompletedUpload,
  ) {
    return this.mediaUploads.attachCompletedUpload(user, body);
  }
}
