import { z } from 'zod';

import { AssetCategory } from '../common/media-policy.js';

const FILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,255}$/;

export const UploadRequestSchema = z
  .object({
    category: z.nativeEnum(AssetCategory),
    parentId: z.string().uuid(),
    sizeBytes: z.number().int().positive(),
    mimeType: z.string(),
  })
  .strict();
export type UploadRequest = z.infer<typeof UploadRequestSchema>;

export const CompletedUploadSchema = z
  .object({
    category: z.nativeEnum(AssetCategory),
    parentId: z.string().uuid(),
    fileId: z.string().regex(FILE_ID_PATTERN),
    token: z.string().uuid(),
    expire: z.number().int(),
    attachmentProof: z.string(),
  })
  .strict();
export type CompletedUpload = z.infer<typeof CompletedUploadSchema>;
