import { randomUUID } from 'node:crypto';

import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { AppUser } from '../auth/users.service.js';
import { Visibility, validateUploadMetadata } from '../common/media-policy.js';
import { pgError } from '../common/pg-error.js';
import * as schema from '../db/schema/index.js';
import { mediaAssets } from '../db/schema/index.js';
import { authorizeUpload } from './authorize-upload.js';
import {
  ImageKitServerAdapter,
  issueUploadAuth,
  loadImageKitSettings,
  signUploadIntent,
  verifyUploadIntent,
} from './imagekit.js';
import type {
  CompletedUpload,
  UploadRequest,
} from './media-uploads.schemas.js';

/** Ported from the FastAPI backend's `app/api/routes/media_uploads.py`. */
@Injectable()
export class MediaUploadsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private settings() {
    try {
      return loadImageKitSettings();
    } catch {
      throw new ServiceUnavailableException('ImageKit is not configured');
    }
  }

  async requestUpload(user: AppUser, body: UploadRequest) {
    const policy = await authorizeUpload(
      this.db,
      user,
      body.category,
      body.parentId,
    );
    try {
      validateUploadMetadata(body.category, {
        sizeBytes: body.sizeBytes,
        mimeType: body.mimeType,
      });
    } catch {
      throw new UnprocessableEntityException('Unsupported upload size or type');
    }
    if (policy.visibility !== Visibility.PUBLIC) throw new ForbiddenException();
    const settings = this.settings();
    const auth = issueUploadAuth(settings);
    return {
      category: body.category,
      parentId: body.parentId,
      visibility: policy.visibility,
      maxBytes: policy.maxBytes,
      allowedMimeTypes: [...policy.mimeTypes].sort(),
      ...auth,
      uploadFolder: `/pending/${auth.token}`,
      attachmentProof: signUploadIntent(settings, {
        token: auth.token,
        expire: auth.expire,
        ownerId: user.id,
        category: body.category,
        parentId: body.parentId,
      }),
    };
  }

  async attachCompletedUpload(user: AppUser, body: CompletedUpload) {
    const policy = await authorizeUpload(
      this.db,
      user,
      body.category,
      body.parentId,
    );
    if (policy.visibility !== Visibility.PUBLIC) throw new ForbiddenException();
    const settings = this.settings();
    if (
      !verifyUploadIntent(settings, {
        token: body.token,
        expire: body.expire,
        signature: body.attachmentProof,
        ownerId: user.id,
        category: body.category,
        parentId: body.parentId,
      })
    ) {
      throw new ForbiddenException();
    }
    const adapter = new ImageKitServerAdapter(settings);
    let details;
    try {
      details = await adapter.getFileDetails(body.fileId);
    } catch (error) {
      const status = (error as Error & { status?: number }).status;
      if (status === 404) {
        throw new UnprocessableEntityException('Invalid uploaded file');
      }
      throw new BadGatewayException('ImageKit verification failed');
    }

    const expectedFolder = `/pending/${body.token}/`;
    const expectedUrl = new URL(
      `${settings.urlEndpoint.replace(/\/+$/, '')}${details.filePath}`,
    );
    const deliveredUrl = new URL(details.url);
    const invalid =
      details.fileId !== body.fileId ||
      !details.filePath.startsWith(expectedFolder) ||
      details.filePath.split('/').includes('..') ||
      decodeURIComponent(deliveredUrl.pathname) !==
        decodeURIComponent(expectedUrl.pathname) ||
      deliveredUrl.protocol !== expectedUrl.protocol ||
      deliveredUrl.host !== expectedUrl.host ||
      details.isPrivateFile ||
      !details.isPublished ||
      !policy.mimeTypes.has(details.mime) ||
      !Number.isInteger(details.size) ||
      details.size <= 0 ||
      details.size > policy.maxBytes ||
      details.fileType !==
        (details.mime === 'application/pdf' ? 'non-image' : 'image');
    if (invalid)
      throw new UnprocessableEntityException('Invalid uploaded file');

    const [existing] = await this.db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.provider, 'imagekit'),
          eq(mediaAssets.providerFileId, body.fileId),
        ),
      );
    if (existing)
      throw new ConflictException('Uploaded file is already attached');

    const id = randomUUID();
    try {
      await this.db.insert(mediaAssets).values({
        id,
        provider: 'imagekit',
        providerFileId: body.fileId,
        ownerUserId: user.id,
        category: body.category,
        parentKind: policy.parentKind,
        parentId: body.parentId,
        visibility: policy.visibility,
        publicUrl: details.url,
      });
    } catch (error) {
      if (pgError(error)?.code === '23505') {
        throw new ConflictException('Uploaded file is already attached');
      }
      throw error;
    }
    return {
      id,
      category: body.category,
      parentId: body.parentId,
      visibility: policy.visibility,
      // The stored address, which the browser's own copy may not match exactly.
      url: details.url,
    };
  }
}
