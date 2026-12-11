import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const FILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,255}$/;

export interface ImageKitSettings {
  privateKey: string;
  publicKey: string;
  urlEndpoint: string;
}

/** Reads `SOLAR_IMAGEKIT_*` from the environment; throws if unset or malformed. */
export function loadImageKitSettings(): ImageKitSettings {
  const privateKey = process.env.SOLAR_IMAGEKIT_PRIVATE_KEY;
  const publicKey = process.env.SOLAR_IMAGEKIT_PUBLIC_KEY;
  const urlEndpoint = process.env.SOLAR_IMAGEKIT_URL_ENDPOINT;
  if (!privateKey || !privateKey.startsWith('private_')) {
    throw new Error('Expected an ImageKit private API key');
  }
  if (!publicKey || !publicKey.startsWith('public_')) {
    throw new Error('Expected an ImageKit public API key');
  }
  if (!urlEndpoint) throw new Error('Missing ImageKit delivery URL');
  let parsed: URL;
  try {
    parsed = new URL(urlEndpoint);
  } catch {
    throw new Error('Invalid ImageKit delivery URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('ImageKit delivery URL must use HTTPS');
  }
  return { privateKey, publicKey, urlEndpoint };
}

export interface ImageKitFileDetails {
  fileId: string;
  filePath: string;
  url: string;
  mime: string;
  size: number;
  fileType: string;
  isPrivateFile: boolean;
  isPublished: boolean;
}

/** Authenticated ImageKit REST client; never serialize this object to an API response. */
export class ImageKitServerAdapter {
  readonly urlEndpoint: string;
  private readonly privateKey: string;

  constructor(settings: ImageKitSettings) {
    this.urlEndpoint = settings.urlEndpoint.replace(/\/+$/, '');
    this.privateKey = settings.privateKey;
  }

  /** Retrieve authoritative metadata by provider ID, never by a client URL. */
  async getFileDetails(fileId: string): Promise<ImageKitFileDetails> {
    if (!FILE_ID_PATTERN.test(fileId)) {
      throw new Error('Invalid ImageKit file ID');
    }
    const response = await fetch(
      `https://api.imagekit.io/v1/files/${fileId}/details`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.privateKey}:`).toString('base64')}`,
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      const error = new Error(`ImageKit request failed: ${response.status}`);
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }
    const body = (await response.json()) as Record<string, unknown>;
    return {
      fileId: body.fileId as string,
      filePath: body.filePath as string,
      url: body.url as string,
      mime: body.mime as string,
      size: body.size as number,
      fileType: body.fileType as string,
      isPrivateFile: body.isPrivateFile as boolean,
      isPublished: body.isPublished as boolean,
    };
  }
}

export interface UploadAuth {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
}

/** Issue ImageKit Upload V1 parameters for one short-lived browser upload. */
export function issueUploadAuth(settings: ImageKitSettings): UploadAuth {
  const token = randomUUID();
  const expire = Math.floor(Date.now() / 1000) + 300;
  const signature = createHmac('sha1', settings.privateKey)
    .update(`${token}${expire}`)
    .digest('hex');
  return { token, expire, signature, publicKey: settings.publicKey };
}

/** Bind an upload folder to one actor, category, target, and expiry. */
export function signUploadIntent(
  settings: ImageKitSettings,
  params: {
    token: string;
    expire: number;
    ownerId: string;
    category: string;
    parentId: string;
  },
): string {
  const message = `attachment:v1:${params.token}:${params.expire}:${params.ownerId}:${params.category}:${params.parentId}`;
  return createHmac('sha256', settings.privateKey)
    .update(message)
    .digest('hex');
}

export function verifyUploadIntent(
  settings: ImageKitSettings,
  params: {
    token: string;
    expire: number;
    signature: string;
    ownerId: string;
    category: string;
    parentId: string;
  },
): boolean {
  const now = Math.floor(Date.now() / 1000);
  if (params.expire <= now || params.expire > now + 3600) return false;
  const expected = signUploadIntent(settings, params);
  const a = Buffer.from(expected);
  const b = Buffer.from(params.signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
