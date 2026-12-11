import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { favourites, products } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

// Favourites are bounded so the "which products are mine?" lookup never grows without limit.
export const MAX_FAVOURITES = 100;

/** Ported from the FastAPI backend's `app/api/routes/favourites.py`. */
@Injectable()
export class FavouritesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  private publishedOwn(userId: string) {
    return and(eq(favourites.userId, userId), eq(products.isArchived, false));
  }

  async listFavouriteIds(userId: string) {
    const rows = await this.db
      .select({ productId: favourites.productId })
      .from(favourites)
      .innerJoin(products, eq(products.id, favourites.productId))
      .where(this.publishedOwn(userId))
      .orderBy(desc(favourites.createdAt), desc(favourites.productId))
      .limit(MAX_FAVOURITES);
    return {
      productIds: rows.map((row) => row.productId),
      maxFavourites: MAX_FAVOURITES,
    };
  }

  async listFavourites(userId: string, pagination: PaginationParams) {
    const scope = this.publishedOwn(userId);
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(favourites)
      .innerJoin(products, eq(products.id, favourites.productId))
      .where(scope);
    const items = await this.db
      .select()
      .from(products)
      .innerJoin(favourites, eq(favourites.productId, products.id))
      .where(scope)
      .orderBy(desc(favourites.createdAt), desc(favourites.productId))
      .limit(pagination.limit)
      .offset(pagination.offset);
    return pageResponse(
      pagination,
      total,
      items.map((row) => row.products),
    );
  }

  async addFavourite(userId: string, productId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, productId), eq(products.isArchived, false)));
      if (!product) throw new NotFoundException();
      const [existing] = await tx
        .select()
        .from(favourites)
        .where(
          and(
            eq(favourites.userId, userId),
            eq(favourites.productId, productId),
          ),
        );
      if (existing) return;
      const [{ value: saved }] = await tx
        .select({ value: count() })
        .from(favourites)
        .innerJoin(products, eq(products.id, favourites.productId))
        .where(this.publishedOwn(userId));
      if (saved >= MAX_FAVOURITES) {
        throw new BusinessConflict(
          `You can save up to ${MAX_FAVOURITES} favourites. Remove one to add another.`,
        );
      }
      await tx.insert(favourites).values({ userId, productId });
    });
  }

  async removeFavourite(userId: string, productId: string): Promise<void> {
    await this.db
      .delete(favourites)
      .where(
        and(eq(favourites.userId, userId), eq(favourites.productId, productId)),
      );
  }
}
