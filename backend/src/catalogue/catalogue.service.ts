import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { publicMediaFor } from '../common/public-media.js';
import { companies, inverters, panels, products } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

const PRODUCT_MEDIA_CATEGORIES = [
  'product_image',
  'product_datasheet',
] as const;

/** Public catalogue reads: only approved companies' listings, same rule as the FastAPI backend. */
@Injectable()
export class CatalogueService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async listPanels() {
    const rows = await this.db
      .select({
        id: products.id,
        brand: products.brand,
        model: products.model,
        ownerCompanyId: products.ownerCompanyId,
        ownerCompanyName: companies.name,
        indicativePrice: products.indicativePrice,
        currency: products.currency,
        isDemoPrice: products.isDemoPrice,
        companyClaim: products.companyClaim,
        wattageW: panels.wattageW,
        efficiencyPercent: panels.efficiencyPercent,
      })
      .from(products)
      .innerJoin(panels, eq(panels.productId, products.id))
      .innerJoin(companies, eq(companies.id, products.ownerCompanyId))
      .where(
        and(
          eq(products.kind, 'panel'),
          eq(products.isArchived, false),
          eq(companies.publicationStatus, 'approved'),
        ),
      )
      .orderBy(products.brand, products.model, products.id);
    const media = await publicMediaFor(this.db, {
      parentKind: 'product',
      parentIds: rows.map((row) => row.id),
      categories: PRODUCT_MEDIA_CATEGORIES,
    });
    return rows.map((row) => ({ ...row, media: media.get(row.id) ?? [] }));
  }

  async listInverters() {
    const rows = await this.db
      .select({
        id: products.id,
        brand: products.brand,
        model: products.model,
        ownerCompanyId: products.ownerCompanyId,
        ownerCompanyName: companies.name,
        indicativePrice: products.indicativePrice,
        currency: products.currency,
        isDemoPrice: products.isDemoPrice,
        companyClaim: products.companyClaim,
        category: inverters.category,
        capacityKw: inverters.capacityKw,
      })
      .from(products)
      .innerJoin(inverters, eq(inverters.productId, products.id))
      .innerJoin(companies, eq(companies.id, products.ownerCompanyId))
      .where(
        and(
          eq(products.kind, 'inverter'),
          eq(products.isArchived, false),
          eq(companies.publicationStatus, 'approved'),
        ),
      )
      .orderBy(products.brand, products.model, products.id);
    const media = await publicMediaFor(this.db, {
      parentKind: 'product',
      parentIds: rows.map((row) => row.id),
      categories: PRODUCT_MEDIA_CATEGORIES,
    });
    return rows.map((row) => ({ ...row, media: media.get(row.id) ?? [] }));
  }
}
