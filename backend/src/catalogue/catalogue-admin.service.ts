import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { inverters, panels, products } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type {
  InverterEdit,
  PanelEdit,
  ProductEdit,
} from './catalogue-admin.schemas.js';

type Tx = NodePgDatabase<typeof schema>;
type ProductRow = typeof products.$inferSelect;

async function lockedProduct(db: Tx, productId: string): Promise<ProductRow> {
  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .for('update');
  if (!product) throw new NotFoundException();
  if (product.isArchived) throw new ConflictException();
  return product;
}

/** Ported from the FastAPI backend's `app/api/routes/catalogue_admin.py`. */
@Injectable()
export class CatalogueAdminService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async editProduct(
    productId: string,
    body: ProductEdit,
  ): Promise<{ id: string }> {
    return this.db.transaction(async (tx) => {
      const product = await lockedProduct(tx, productId);
      await tx.update(products).set(body).where(eq(products.id, product.id));
      return { id: product.id };
    });
  }

  async editPanel(productId: string, body: PanelEdit): Promise<{ id: string }> {
    return this.db.transaction(async (tx) => {
      const product = await lockedProduct(tx, productId);
      if (product.kind !== 'panel') throw new NotFoundException();
      const [panel] = await tx
        .select({ productId: panels.productId })
        .from(panels)
        .where(eq(panels.productId, productId));
      if (!panel) throw new NotFoundException();
      await tx.update(panels).set(body).where(eq(panels.productId, productId));
      return { id: product.id };
    });
  }

  async editInverter(
    productId: string,
    body: InverterEdit,
  ): Promise<{ id: string }> {
    return this.db.transaction(async (tx) => {
      const product = await lockedProduct(tx, productId);
      if (product.kind !== 'inverter') throw new NotFoundException();
      const [inverter] = await tx
        .select()
        .from(inverters)
        .where(eq(inverters.productId, productId));
      if (!inverter) throw new NotFoundException();

      const notes =
        'compatibilityNotes' in body
          ? body.compatibilityNotes
          : inverter.compatibilityNotes;
      const source =
        'compatibilitySourceUrl' in body
          ? body.compatibilitySourceUrl
          : inverter.compatibilitySourceUrl;
      if (
        notes !== null &&
        notes !== undefined &&
        (!source || !source.trim())
      ) {
        throw new UnprocessableEntityException();
      }

      await tx
        .update(inverters)
        .set(body)
        .where(eq(inverters.productId, productId));
      return { id: product.id };
    });
  }

  async archiveProduct(productId: string): Promise<{ id: string }> {
    return this.db.transaction(async (tx) => {
      const product = await lockedProduct(tx, productId);
      await tx
        .update(products)
        .set({ isArchived: true })
        .where(eq(products.id, product.id));
      return { id: product.id };
    });
  }
}
