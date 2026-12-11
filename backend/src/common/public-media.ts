import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { mediaAssets } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

export interface PublicMedia {
  id: string;
  category: string;
  url: string;
}

/**
 * Read-only verified public media for approved public records.
 * Ported from the FastAPI backend's `app/services/public_media.py`.
 */
export async function publicMediaFor(
  db: NodePgDatabase<typeof schema>,
  params: {
    parentKind: string;
    parentIds: string[];
    categories: readonly string[];
  },
): Promise<Map<string, PublicMedia[]>> {
  const result = new Map<string, PublicMedia[]>();
  if (params.parentIds.length === 0) return result;

  const assets = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.provider, 'imagekit'),
        eq(mediaAssets.visibility, 'public'),
        eq(mediaAssets.parentKind, params.parentKind),
        inArray(mediaAssets.parentId, params.parentIds),
        inArray(mediaAssets.category, [...params.categories]),
        isNotNull(mediaAssets.publicUrl),
      ),
    )
    .orderBy(asc(mediaAssets.createdAt), asc(mediaAssets.id));

  for (const asset of assets) {
    const list = result.get(asset.parentId) ?? [];
    list.push({
      id: asset.id,
      category: asset.category,
      url: asset.publicUrl!,
    });
    result.set(asset.parentId, list);
  }
  return result;
}
