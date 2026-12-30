import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { ValidationException } from '../common/errors/validation.exception.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { mediaAssets, promotions } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type {
  PromotionCreate,
  PromotionStatus,
  PromotionUpdate,
  PromotionView,
} from './company-promotions.schemas.js';

type Tx = NodePgDatabase<typeof schema>;
type PromotionRow = typeof promotions.$inferSelect;

function statusOf(promotion: PromotionRow): PromotionStatus {
  const now = Date.now();
  if (promotion.isArchived) return 'archived';
  if (promotion.endsAt && Date.parse(promotion.endsAt) <= now) return 'ended';
  if (promotion.startsAt && Date.parse(promotion.startsAt) > now) {
    return 'scheduled';
  }
  return 'live';
}

/** Carries the message through to the screen, unlike a plain HTTP exception. */
const invalid = (field: string, message: string) =>
  new ValidationException([
    { location: [field], code: 'invalid_value', message },
  ]);

/** Only a picture this company uploaded for a promotion may be shown. */
async function assertOwnPicture(tx: Tx, companyId: string, url: string) {
  const [asset] = await tx
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.publicUrl, url),
        eq(mediaAssets.category, 'promotion_image'),
        eq(mediaAssets.parentId, companyId),
      ),
    )
    .limit(1);
  if (!asset) {
    throw invalid('imageUrl', 'Upload a picture for this promotion.');
  }
}

function assertOrder(startsAt: string | null, endsAt: string | null) {
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    throw invalid('endsAt', 'The end date must be after the start date.');
  }
}

function toView(promotion: PromotionRow): PromotionView {
  return {
    id: promotion.id,
    title: promotion.title,
    description: promotion.description,
    imageUrl: promotion.imageUrl,
    startsAt: promotion.startsAt,
    endsAt: promotion.endsAt,
    isArchived: promotion.isArchived,
    createdAt: promotion.createdAt,
    status: statusOf(promotion),
  };
}

async function ownedPromotion(
  tx: Tx,
  companyId: string,
  promotionId: string,
): Promise<PromotionRow> {
  const [promotion] = await tx
    .select()
    .from(promotions)
    .where(
      and(eq(promotions.id, promotionId), eq(promotions.companyId, companyId)),
    )
    .for('update');
  if (!promotion) throw new NotFoundException();
  return promotion;
}

/**
 * Company-owned promotions: a commercial claim like a price, not a
 * verifiable technical fact, so it goes live immediately with no admin
 * review — same self-service model as company product listings.
 */
@Injectable()
export class CompanyPromotionsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async listOwnPromotions(companyId: string, pagination: PaginationParams) {
    const where = eq(promotions.companyId, companyId);
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(promotions)
      .where(where);
    const rows = await this.db
      .select()
      .from(promotions)
      .where(where)
      .orderBy(desc(promotions.createdAt), desc(promotions.id))
      .limit(pagination.limit)
      .offset(pagination.offset);
    return pageResponse(pagination, Number(count), rows.map(toView));
  }

  async createPromotion(companyId: string, body: PromotionCreate) {
    await assertOwnPicture(this.db, companyId, body.imageUrl);
    const startsAt = (body.startsAt ?? new Date()).toISOString();
    const endsAt = body.endsAt.toISOString();
    assertOrder(startsAt, endsAt);
    const [promotion] = await this.db
      .insert(promotions)
      .values({
        id: randomUUID(),
        companyId,
        title: body.title,
        description: body.description ?? null,
        imageUrl: body.imageUrl,
        startsAt,
        endsAt,
      })
      .returning();
    return toView(promotion!);
  }

  async updatePromotion(
    companyId: string,
    promotionId: string,
    body: PromotionUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      const promotion = await ownedPromotion(tx, companyId, promotionId);
      if (body.imageUrl && body.imageUrl !== promotion.imageUrl) {
        await assertOwnPicture(tx, companyId, body.imageUrl);
      }
      const startsAt = body.startsAt?.toISOString();
      const endsAt = body.endsAt?.toISOString();
      assertOrder(startsAt ?? promotion.startsAt, endsAt ?? promotion.endsAt);
      const [updated] = await tx
        .update(promotions)
        .set({ ...body, startsAt, endsAt })
        .where(eq(promotions.id, promotion.id))
        .returning();
      return toView(updated!);
    });
  }

  async archivePromotion(companyId: string, promotionId: string) {
    return this.db.transaction(async (tx) => {
      const promotion = await ownedPromotion(tx, companyId, promotionId);
      const [updated] = await tx
        .update(promotions)
        .set({ isArchived: true })
        .where(eq(promotions.id, promotion.id))
        .returning();
      return toView(updated!);
    });
  }
}
