import { randomUUID } from 'node:crypto';
import {
  constants as fsConstants,
  closeSync,
  fsyncSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { chmodSync, existsSync, lstatSync, mkdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import type { AssetCategory } from './media-policy.js';
import { Visibility, validateUploadMetadata } from './media-policy.js';

const DEFAULT_PRIVATE_ROOT = resolve(process.cwd(), 'storage', 'private');

function matchesMime(content: Buffer, mimeType: string): boolean {
  if (mimeType === 'application/pdf')
    return content.subarray(0, 5).toString('latin1') === '%PDF-';
  if (mimeType === 'image/jpeg')
    return content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (mimeType === 'image/png') {
    return content
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/webp') {
    return (
      content.subarray(0, 4).toString('latin1') === 'RIFF' &&
      content.subarray(8, 12).toString('latin1') === 'WEBP'
    );
  }
  return false;
}

/** Ported from the FastAPI backend's `app/core/private_storage.py`: local development storage for private documents and evidence; no URL builder or public-serving operation exists. */
export class LocalPrivateStorage {
  readonly root: string;

  constructor(params: { environment: string; root?: string }) {
    if (params.environment !== 'development' && params.environment !== 'test') {
      throw new Error(
        'Local private storage is for development and tests only',
      );
    }
    const root = resolve(params.root ?? DEFAULT_PRIVATE_ROOT);
    if (existsSync(root) && lstatSync(root).isSymbolicLink()) {
      throw new Error('Private storage root cannot be a symlink');
    }
    mkdirSync(root, { recursive: true, mode: 0o700 });
    chmodSync(root, 0o700);
    this.root = root;
  }

  private name(fileId: string): string {
    if (!/^[0-9a-f]{32}$/.test(fileId))
      throw new Error('Invalid private file ID');
    return fileId;
  }

  save(params: {
    category: AssetCategory;
    content: Buffer;
    mimeType: string;
    fileId?: string;
  }): string {
    const policy = validateUploadMetadata(params.category, {
      sizeBytes: params.content.length,
      mimeType: params.mimeType,
    });
    if (
      policy.visibility !== Visibility.PRIVATE ||
      !matchesMime(params.content, params.mimeType)
    ) {
      throw new Error('Unsupported private file');
    }
    const fileId =
      params.fileId === undefined
        ? randomUUID().replaceAll('-', '')
        : this.name(params.fileId);
    const path = resolve(this.root, fileId);
    const fd = openSync(
      path,
      fsConstants.O_WRONLY |
        fsConstants.O_CREAT |
        fsConstants.O_EXCL |
        fsConstants.O_NOFOLLOW,
      0o600,
    );
    try {
      writeSync(fd, params.content);
      fsyncSync(fd);
    } catch (error) {
      closeSync(fd);
      unlinkSync(path);
      throw error;
    }
    closeSync(fd);
    return fileId;
  }

  read(fileId: string): Buffer {
    const path = resolve(this.root, this.name(fileId));
    return readFileSync(path);
  }

  exists(fileId: string): boolean {
    const path = resolve(this.root, this.name(fileId));
    return existsSync(path) && statSync(path).isFile();
  }

  delete(fileId: string): void {
    unlinkSync(resolve(this.root, this.name(fileId)));
  }
}
