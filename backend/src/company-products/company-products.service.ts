import { randomUUID } from 'node:crypto';

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { ValidationException } from '../common/errors/validation.exception.js';
import { pgError } from '../common/pg-error.js';
import { publicMediaFor } from '../common/public-media.js';
import type { PaginationParams } from '../common/pagination.js';
import { pageResponse } from '../common/pagination.js';
import {
  companies,
  inverters,
  mediaAssets,
  panels,
  products,
} from '../db/schema/index.js';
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
    return panel
      ? { panel: stripProductId(panel), inverter: null }
      : { panel: null, inverter: null };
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

const invalid = (field: string, message: string) =>
  new ValidationException([
    { location: [field], code: 'invalid_value', message },
  ]);

async function saveSpecs(
  tx: Tx,
  product: ProductRow,
  { panel, inverter }: Pick<ProductListingUpdate, 'panel' | 'inverter'>,
) {
  if (panel) {
    if (product.kind !== 'panel') {
      throw invalid(
        'panel',
        'Panel specifications do not apply to an inverter.',
      );
    }
    await tx
      .insert(panels)
      .values({ productId: product.id, ...panel })
      .onConflictDoUpdate({ target: panels.productId, set: panel });
  }
  if (inverter) {
    if (product.kind !== 'inverter') {
      throw invalid(
        'inverter',
        'Inverter specifications do not apply to a panel.',
      );
    }
    const [current] = await tx
      .select()
      .from(inverters)
      .where(eq(inverters.productId, product.id));
    // The same rule the platform catalogue applies: a claim needs its source.
    const merged = { ...current, ...inverter };
    if (merged.compatibilityNotes && !merged.compatibilitySourceUrl?.trim()) {
      throw invalid(
        'compatibilitySourceUrl',
        'Compatibility notes need a source address.',
      );
    }
    await tx
      .insert(inverters)
      .values({ productId: product.id, ...inverter })
      .onConflictDoUpdate({ target: inverters.productId, set: inverter });
  }
}

/** An address without the version the image service appends to it. */
const bare = (url: string) => url.split('?')[0];

/**
 * The address lists are what the company chose to show, so an upload that is no
 * longer listed is dropped too; otherwise it would still reach customers.
 */
async function dropUnlisted(
  tx: Tx,
  productId: string,
  category: (typeof PRODUCT_MEDIA_CATEGORIES)[number],
  listed: string[] | null | undefined,
) {
  if (listed === undefined) return;
  const keep = new Set((listed ?? []).map(bare));
  const assets = await tx
    .select({ id: mediaAssets.id, url: mediaAssets.publicUrl })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.parentKind, 'product'),
        eq(mediaAssets.parentId, productId),
        eq(mediaAssets.category, category),
      ),
    );
  const gone = assets.filter((a) => a.url && !keep.has(bare(a.url)));
  if (gone.length === 0) return;
  await tx.delete(mediaAssets).where(
    inArray(
      mediaAssets.id,
      gone.map((a) => a.id),
    ),
  );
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

      if (
        body.inverter?.compatibilityNotes &&
        !body.inverter.compatibilitySourceUrl
      ) {
        throw invalid(
          'compatibilitySourceUrl',
          'Compatibility notes need a source address.',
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
      const { panel, inverter, ...listing } = body;
      await saveSpecs(tx, product, { panel, inverter });
      await dropUnlisted(tx, product.id, 'product_image', listing.imageUrls);
      await dropUnlisted(
        tx,
        product.id,
        'product_datasheet',
        listing.datasheetUrls,
      );
      if (Object.keys(listing).length === 0) return toView(tx, product);
      const [updated] = await tx
        .update(products)
        .set(listing)
        .where(eq(products.id, product.id))
        .returning();
      return toView(tx, updated!);
    });
  }

  /**
   * Removes a product for good. The database refuses while anything else, such
   * as a quotation or a support case, still refers to it.
   */
  async deleteProduct(companyId: string, productId: string) {
    try {
      await this.db.transaction(async (tx) => {
        const product = await ownedProduct(tx, companyId, productId);
        await tx.delete(panels).where(eq(panels.productId, product.id));
        await tx.delete(inverters).where(eq(inverters.productId, product.id));
        await tx
          .delete(mediaAssets)
          .where(
            and(
              eq(mediaAssets.parentKind, 'product'),
              eq(mediaAssets.parentId, product.id),
            ),
          );
        await tx.delete(products).where(eq(products.id, product.id));
      });
    } catch (error) {
      const code = pgError(error)?.code;
      // 23001 and 23503: a restricting or ordinary foreign key is in the way.
      if (code === '23001' || code === '23503') {
        throw new BusinessConflict(
          'This product is in use and cannot be deleted. Archive it instead.',
        );
      }
      throw error;
    }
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
