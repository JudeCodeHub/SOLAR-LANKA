const MIB = 1024 * 1024;
const IMAGE_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const PDF_TYPES: ReadonlySet<string> = new Set(['application/pdf']);

export enum Visibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
}

export enum AssetCategory {
  PRODUCT_IMAGE = 'product_image',
  COMPANY_LOGO = 'company_logo',
  PROMOTION_IMAGE = 'promotion_image',
  INSTALLATION_GALLERY = 'installation_gallery',
  PRODUCT_DATASHEET = 'product_datasheet',
  COMPANY_CREDENTIAL_DOCUMENT = 'company_credential_document',
  QUOTATION_DOCUMENT = 'quotation_document',
  INSTALLATION_EVIDENCE = 'installation_evidence',
  MESSAGE_ATTACHMENT = 'message_attachment',
}

export enum ParentKind {
  PRODUCT = 'product',
  COMPANY = 'company',
  QUOTATION_REVISION = 'quotation_revision',
  INSTALLATION = 'installation',
  CONVERSATION = 'conversation',
}

export interface AssetPolicy {
  parentKind: ParentKind;
  visibility: Visibility;
  maxBytes: number;
  mimeTypes: ReadonlySet<string>;
}

/** Ported from the FastAPI backend's `app/core/media_policy.py` (role grants omitted; enforced by route guards instead). */
export const POLICIES: Readonly<Record<AssetCategory, AssetPolicy>> = {
  [AssetCategory.PRODUCT_IMAGE]: {
    parentKind: ParentKind.PRODUCT,
    visibility: Visibility.PUBLIC,
    maxBytes: 8 * MIB,
    mimeTypes: IMAGE_TYPES,
  },
  [AssetCategory.COMPANY_LOGO]: {
    parentKind: ParentKind.COMPANY,
    visibility: Visibility.PUBLIC,
    maxBytes: 4 * MIB,
    mimeTypes: IMAGE_TYPES,
  },
  [AssetCategory.PROMOTION_IMAGE]: {
    parentKind: ParentKind.COMPANY,
    visibility: Visibility.PUBLIC,
    maxBytes: 5 * MIB,
    mimeTypes: IMAGE_TYPES,
  },
  [AssetCategory.INSTALLATION_GALLERY]: {
    parentKind: ParentKind.INSTALLATION,
    visibility: Visibility.PUBLIC,
    maxBytes: 8 * MIB,
    mimeTypes: IMAGE_TYPES,
  },
  [AssetCategory.PRODUCT_DATASHEET]: {
    parentKind: ParentKind.PRODUCT,
    visibility: Visibility.PUBLIC,
    maxBytes: 15 * MIB,
    mimeTypes: PDF_TYPES,
  },
  [AssetCategory.COMPANY_CREDENTIAL_DOCUMENT]: {
    parentKind: ParentKind.COMPANY,
    visibility: Visibility.PRIVATE,
    maxBytes: 15 * MIB,
    mimeTypes: PDF_TYPES,
  },
  [AssetCategory.QUOTATION_DOCUMENT]: {
    parentKind: ParentKind.QUOTATION_REVISION,
    visibility: Visibility.PRIVATE,
    maxBytes: 15 * MIB,
    mimeTypes: PDF_TYPES,
  },
  [AssetCategory.INSTALLATION_EVIDENCE]: {
    parentKind: ParentKind.INSTALLATION,
    visibility: Visibility.PRIVATE,
    maxBytes: 8 * MIB,
    // Designs and permits are attached as documents.
    mimeTypes: new Set([...IMAGE_TYPES, ...PDF_TYPES]),
  },
  [AssetCategory.MESSAGE_ATTACHMENT]: {
    parentKind: ParentKind.CONVERSATION,
    visibility: Visibility.PRIVATE,
    maxBytes: 8 * MIB,
    mimeTypes: new Set([...IMAGE_TYPES, ...PDF_TYPES]),
  },
};

/** Rejects unknown categories rather than assigning a default public policy. */
export function policyFor(category: AssetCategory | string): AssetPolicy {
  const policy = POLICIES[category as AssetCategory];
  if (!policy) throw new Error('Unsupported asset category');
  return policy;
}

/** Checks declared metadata; completed-upload checks must also inspect actual bytes. */
export function validateUploadMetadata(
  category: AssetCategory | string,
  params: { sizeBytes: number; mimeType: string },
): AssetPolicy {
  const policy = policyFor(category);
  if (
    !Number.isInteger(params.sizeBytes) ||
    params.sizeBytes <= 0 ||
    params.sizeBytes > policy.maxBytes
  ) {
    throw new Error('File size is outside the permitted range');
  }
  if (!policy.mimeTypes.has(params.mimeType)) {
    throw new Error('Unsupported file type');
  }
  return policy;
}
