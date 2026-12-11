import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { MediaUploadsController } from './media-uploads.controller.js';
import { MediaUploadsService } from './media-uploads.service.js';
import { PrivateMediaController } from './private-media.controller.js';
import { PrivateMediaService } from './private-media.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MediaUploadsController, PrivateMediaController],
  providers: [MediaUploadsService, PrivateMediaService],
})
export class MediaUploadsModule {}
