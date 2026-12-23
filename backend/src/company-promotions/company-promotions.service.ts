import { randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { promotions } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type {
  PromotionCreate,
  PromotionUpdate,
  PromotionView,
} from './company-promotions.schemas.js';

type Tx = NodePgDatabase<typeof schema>;
type PromotionRow = typeof promotions.$inferSelect;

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
    const [promotion] = await this.db
      .insert(promotions)
      .values({
        id: randomUUID(),
        companyId,
        title: body.title,
        description: body.description ?? null,
        imageUrl: body.imageUrl ?? null,
        startsAt: body.startsAt ? body.startsAt.toISOString() : null,
        endsAt: body.endsAt ? body.endsAt.toISOString() : null,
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
      const [updated] = await tx
        .update(promotions)
        .set({
          ...body,
          startsAt:
            body.startsAt !== undefined
              ? (body.startsAt ? body.startsAt.toISOString() : null)
              : undefined,
          endsAt:
            body.endsAt !== undefined
              ? (body.endsAt ? body.endsAt.toISOString() : null)
              : undefined,
        })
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
