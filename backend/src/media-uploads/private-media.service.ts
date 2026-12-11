import { randomUUID } from 'node:crypto';

import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { AppUser } from '../auth/users.service.js';
import { AssetCategory, Visibility } from '../common/media-policy.js';
import { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import { mediaAssets } from '../db/schema/index.js';
import { authorizeUpload } from './authorize-upload.js';

const CATEGORY = AssetCategory.COMPANY_CREDENTIAL_DOCUMENT;

/** Ported from the FastAPI backend's `app/api/routes/private_media.py`. */
@Injectable()
export class PrivateMediaService {
  private readonly logger = new Logger(PrivateMediaService.name);

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  storage(): LocalPrivateStorage {
    try {
      return new LocalPrivateStorage({
        environment: process.env.NODE_ENV ?? 'development',
      });
    } catch {
      throw new ServiceUnavailableException(
        'Private storage is not configured',
      );
    }
  }

  private companyPolicy(user: AppUser, companyId: string) {
    return authorizeUpload(this.db, user, CATEGORY, companyId);
  }

  private async privateAsset(user: AppUser, assetId: string, lock: boolean) {
    const query = this.db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId));
    const [asset] = await (lock ? query.for('update') : query);
    if (
      !asset ||
      asset.category !== CATEGORY ||
      asset.parentKind !== 'company' ||
      asset.visibility !== Visibility.PRIVATE ||
      asset.provider !== 'local_private' ||
      asset.publicUrl !== null
    ) {
      throw new NotFoundException();
    }
    try {
      await this.companyPolicy(user, asset.parentId);
    } catch {
      throw new NotFoundException();
    }
    return asset;
  }

  private saveFile(
    storage: LocalPrivateStorage,
    content: Buffer,
    mimeType: string,
  ): string {
    try {
      return storage.save({ category: CATEGORY, content, mimeType });
    } catch {
      throw new UnprocessableEntityException('Unsupported private file');
    }
  }

  async uploadCredentialDocument(
    user: AppUser,
    companyId: string,
    file: { buffer: Buffer; mimetype: string },
  ) {
    const policy = await this.companyPolicy(user, companyId);
    const storage = this.storage();
    const fileId = this.saveFile(storage, file.buffer, file.mimetype);
    const id = randomUUID();
    try {
      await this.db.insert(mediaAssets).values({
        id,
        provider: 'local_private',
        providerFileId: fileId,
        ownerUserId: user.id,
        category: CATEGORY,
        parentKind: policy.parentKind,
        parentId: companyId,
        visibility: Visibility.PRIVATE,
      });
    } catch (error) {
      storage.delete(fileId);
      throw error;
    }
    return { id };
  }

  async downloadPrivateAttachment(user: AppUser, assetId: string) {
    const asset = await this.privateAsset(user, assetId, true);
    const storage = this.storage();
    try {
      return storage.read(asset.providerFileId);
    } catch {
      throw new NotFoundException();
    }
  }

  async replacePrivateAttachment(
    user: AppUser,
    assetId: string,
    file: { buffer: Buffer; mimetype: string },
  ) {
    const asset = await this.privateAsset(user, assetId, true);
    const storage = this.storage();
    const newFileId = this.saveFile(storage, file.buffer, file.mimetype);
    const oldFileId = asset.providerFileId;
    try {
      await this.db
        .update(mediaAssets)
        .set({ providerFileId: newFileId, ownerUserId: user.id })
        .where(eq(mediaAssets.id, assetId));
    } catch (error) {
      storage.delete(newFileId);
      throw error;
    }
    try {
      storage.delete(oldFileId);
    } catch {
      this.logger.warn('Obsolete private file could not be removed');
    }
    return { id: asset.id };
  }
}
