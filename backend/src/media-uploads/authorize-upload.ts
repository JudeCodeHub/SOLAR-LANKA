import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { AppUser } from '../auth/users.service.js';
import * as schema from '../db/schema/index.js';
import { companies, companyMemberships, products } from '../db/schema/index.js';
import type { AssetPolicy } from '../common/media-policy.js';
import {
  AssetCategory,
  ParentKind,
  policyFor,
} from '../common/media-policy.js';

type Tx = NodePgDatabase<typeof schema>;

/** The company roles each company-owned upload category is restricted to. */
const COMPANY_ROLES: Partial<Record<AssetCategory, string[]>> = {
  [AssetCategory.COMPANY_LOGO]: ['company_admin'],
  [AssetCategory.COMPANY_CREDENTIAL_DOCUMENT]: ['company_admin'],
  // Matches who may publish promotions.
  [AssetCategory.PROMOTION_IMAGE]: ['company_admin', 'sales'],
};

/**
 * Authorize upload requests against persisted actors and target records.
 * Ported from the FastAPI backend's `app/services/media_uploads.py`. Only
 * product- and company-owned categories are supported here, matching the
 * original: other parent kinds need their own ownership checks and 403 for now.
 */
export async function authorizeUpload(
  tx: Tx,
  user: AppUser,
  category: AssetCategory,
  parentId: string,
): Promise<AssetPolicy> {
  if (user.isSuspended || user.providerState !== 'active') {
    throw new ForbiddenException();
  }
  const policy = policyFor(category);
  if (policy.parentKind === ParentKind.PRODUCT) {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, parentId));
    if (!product || product.isArchived) throw new NotFoundException();
    if (user.role === 'platform_admin') {
      // platform admin may manage any product's media
    } else {
      const [membership] = await tx
        .select()
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.companyId, product.ownerCompanyId),
            eq(companyMemberships.userId, user.id),
            eq(companyMemberships.status, 'active'),
          ),
        );
      if (
        !membership ||
        (membership.role !== 'company_admin' && membership.role !== 'sales')
      ) {
        throw new ForbiddenException();
      }
    }
  } else if (policy.parentKind === ParentKind.COMPANY) {
    const [company] = await tx
      .select()
      .from(companies)
      .where(eq(companies.id, parentId));
    if (!company) throw new NotFoundException();
    const [membership] = await tx
      .select()
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.companyId, parentId),
          eq(companyMemberships.userId, user.id),
          eq(companyMemberships.status, 'active'),
        ),
      );
    if (!membership || !COMPANY_ROLES[category]?.includes(membership.role)) {
      throw new ForbiddenException();
    }
  } else {
    // Future parent types need their own persisted ownership/assignment checks.
    throw new ForbiddenException();
  }
  return policy;
}
