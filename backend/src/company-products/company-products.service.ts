import { randomUUID } from 'node:crypto';

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { publicMediaFor } from '../common/public-media.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import { companies, inverters, panels, products } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type {
  ProductCreate,
  ProductListingUpdate,
} from './company-products.schemas.js';

const PRODUCT_MEDIA_CATEGORIES = [
  'product_image',
  'product_datasheet',
] as const;

type Tx = NodePgDatabase<typeof schema>;
type ProductRow = typeof products.$inferSelect;
type PanelRow = typeof panels.$inferSelect;
type InverterRow = typeof inverters.$inferSelect;

async function specFor(tx: Tx, product: ProductRow) {
  if (product.kind === 'panel') {
    const [panel] = await tx
      .select()
      .from(panels)
      .where(eq(panels.productId, product.id));
    return panel ? { panel: stripProductId(panel), inverter: null } : { panel: null, inverter: null };
  }
  const [inverter] = await tx
    .select()
    .from(inverters)
    .where(eq(inverters.productId, product.id));
  return inverter
    ? { panel: null, inverter: stripProductId(inverter) }
    : { panel: null, inverter: null };
}

function stripProductId<T extends { productId: string }>(
  row: T,
): Omit<T, 'productId'> {
  const { productId: _productId, ...rest } = row;
  return rest;
}

async function toView(
  tx: Tx,
  product: ProductRow,
): Promise<{
  id: string;
  kind: 'panel' | 'inverter';
  brand: string;
  model: string;
  isArchived: boolean;
  imageUrls: string[] | null;
  datasheetUrls: string[] | null;
  sourceUrl: string | null;
  indicativePrice: string | null;
  currency: string | null;
  isDemoPrice: boolean;
  companyClaim: string | null;
  createdAt: string;
  panel: Omit<PanelRow, 'productId'> | null;
  inverter: Omit<InverterRow, 'productId'> | null;
  media: Array<{ id: string; category: string; url: string }>;
}> {
  const [spec, mediaByProduct] = await Promise.all([
    specFor(tx, product),
    publicMediaFor(tx, {
      parentKind: 'product',
      parentIds: [product.id],
      categories: PRODUCT_MEDIA_CATEGORIES,
    }),
  ]);
  return {
    id: product.id,
    kind: product.kind as 'panel' | 'inverter',
    brand: product.brand,
    model: product.model,
    isArchived: product.isArchived,
    imageUrls: product.imageUrls as string[] | null,
    datasheetUrls: product.datasheetUrls as string[] | null,
    sourceUrl: product.sourceUrl,
    indicativePrice: product.indicativePrice,
    currency: product.currency,
    isDemoPrice: product.isDemoPrice,
    companyClaim: product.companyClaim,
    createdAt: product.createdAt,
    ...spec,
    media: mediaByProduct.get(product.id) ?? [],
  };
}

async function ownedProduct(
  tx: Tx,
  companyId: string,
  productId: string,
): Promise<ProductRow> {
  const [product] = await tx
    .select()
    .from(products)
    .where(
      and(eq(products.id, productId), eq(products.ownerCompanyId, companyId)),
    )
    .for('update');
  if (!product) throw new NotFoundException();
  return product;
}

/** Ported from the FastAPI backend's `app/api/routes/company_products.py`. */
@Injectable()
export class CompanyProductsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async listOwnProducts(companyId: string, pagination: PaginationParams) {
    const where = eq(products.ownerCompanyId, companyId);
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(products)
      .where(where);
    const rows = await this.db
      .select()
      .from(products)
      .where(where)
      .orderBy(desc(products.createdAt), desc(products.id))
      .limit(pagination.limit)
      .offset(pagination.offset);
    const items = await Promise.all(rows.map((row) => toView(this.db, row)));
    return pageResponse(pagination, Number(count), items);
  }

  async getOwnProduct(companyId: string, productId: string) {
    const product = await ownedProduct(this.db, companyId, productId);
    return toView(this.db, product);
  }

  async createProduct(companyId: string, body: ProductCreate) {
    return this.db.transaction(async (tx) => {
      const [company] = await tx
        .select({ publicationStatus: companies.publicationStatus })
        .from(companies)
        .where(eq(companies.id, companyId));
      if (!company || company.publicationStatus !== 'approved') {
        throw new ForbiddenException(
          'Only an approved company can list products.',
        );
      }

      const id = randomUUID();
      const [product] = await tx
        .insert(products)
        .values({
          id,
          ownerCompanyId: companyId,
          kind: body.kind,
          brand: body.brand,
          model: body.model,
          imageUrls: body.imageUrls ?? null,
          datasheetUrls: body.datasheetUrls ?? null,
          sourceUrl: body.sourceUrl ?? null,
          indicativePrice: body.indicativePrice ?? null,
          currency: body.currency ?? null,
          isDemoPrice: body.isDemoPrice,
          companyClaim: body.companyClaim ?? null,
        })
        .returning();
      if (body.kind === 'panel') {
        await tx.insert(panels).values({ productId: id, ...body.panel });
      } else {
        await tx.insert(inverters).values({ productId: id, ...body.inverter });
      }
      return toView(tx, product!);
    });
  }

  async updateProduct(
    companyId: string,
    productId: string,
    body: ProductListingUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      const product = await ownedProduct(tx, companyId, productId);
      const [updated] = await tx
        .update(products)
        .set(body)
        .where(eq(products.id, product.id))
        .returning();
      return toView(tx, updated!);
    });
  }

  async archiveProduct(companyId: string, productId: string) {
    return this.db.transaction(async (tx) => {
      const product = await ownedProduct(tx, companyId, productId);
      const [updated] = await tx
        .update(products)
        .set({ isArchived: true })
        .where(eq(products.id, product.id))
        .returning();
      return toView(tx, updated!);
    });
  }
}
