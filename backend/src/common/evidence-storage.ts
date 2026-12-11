import { ServiceUnavailableException } from '@nestjs/common';

import { AssetCategory, policyFor } from './media-policy.js';
import { LocalPrivateStorage } from './private-storage.js';

export const EVIDENCE_MAX_BYTES = policyFor(
  AssetCategory.INSTALLATION_EVIDENCE,
).maxBytes;

/** The private evidence category shared by installations and site visits. */
export function evidenceStorage(): LocalPrivateStorage {
  try {
    return new LocalPrivateStorage({
      environment: process.env.NODE_ENV ?? 'development',
    });
  } catch {
    throw new ServiceUnavailableException('Private storage is not configured');
  }
}
