import { StreamableFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';

import { AssetCategory, policyFor } from '../common/media-policy.js';
import type { Upload } from './messages.service.js';

export const OneFile = () =>
  UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: policyFor(AssetCategory.MESSAGE_ATTACHMENT).maxBytes + 1,
      },
    }),
  );

export const uploadOf = (file?: Express.Multer.File): Upload | null =>
  file
    ? {
        content: file.buffer,
        mimeType: file.mimetype,
        // Multer reads the name as Latin-1.
        name: Buffer.from(file.originalname, 'latin1').toString('utf8'),
      }
    : null;

export function sendFile(
  res: Response,
  file: { content: Buffer; mimeType: string },
): StreamableFile {
  res.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'attachment',
    'Content-Type': file.mimeType,
  });
  return new StreamableFile(file.content);
}
