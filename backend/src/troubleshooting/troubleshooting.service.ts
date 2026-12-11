import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';
import { products, troubleshootingReferences } from '../db/schema/index.js';
import type { LookupQuery, ReferenceWrite } from './troubleshooting.schemas.js';

const SUGGESTIONS = 5;

type ProductRow = typeof products.$inferSelect;
type ReferenceRow = typeof troubleshootingReferences.$inferSelect;

function productRef(product: ProductRow) {
  return {
    id: product.id,
    kind: product.kind,
    brand: product.brand,
    model: product.model,
  };
}

function referenceView(row: ReferenceRow) {
  return {
    id: row.id,
    productId: row.productId,
    code: row.code,
    title: row.title,
    steps: row.steps as string[],
    safetyLevel: row.safetyLevel,
    hazardWarning: row.hazardWarning,
    sourceTitle: row.sourceTitle,
    sourceUrl: row.sourceUrl,
    sourcePage: row.sourcePage,
    verifiedOn: row.verifiedOn,
    isSample: row.isSample,
  };
}

function adminReferenceView(row: ReferenceRow) {
  return {
    ...referenceView(row),
    status: row.status,
    createdAt: row.createdAt,
  };
}

/** Ported from the FastAPI backend's `app/api/routes/troubleshooting.py`. */
@Injectable()
export class TroubleshootingService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  // ---- public lookup ----

  /** Published references for exactly one product. A similar model never stands in for it. */
  async lookUp(query: LookupQuery) {
    const hasModel = query.model !== undefined && query.model !== '';
    const hasProductId = query.productId !== undefined;
    if (hasModel === hasProductId) {
      throw new BadRequestException('Give either a model or a product id.');
    }
    const text = (query.model ?? '').trim();

    let matches: ProductRow[];
    if (hasProductId) {
      const [product] = await this.db
        .select()
        .from(products)
        .where(
          and(
            eq(products.id, query.productId!),
            eq(products.isArchived, false),
          ),
        );
      if (!product) throw new NotFoundException();
      matches = [product];
    } else {
      if (!text) throw new BadRequestException('Give a model name.');
      const lowered = text.toLowerCase();
      matches = await this.db
        .select()
        .from(products)
        .where(
          and(
            eq(products.isArchived, false),
            sql`(lower(${products.model}) = ${lowered} or lower(${products.brand} || ' ' || ${products.model}) = ${lowered})`,
          ),
        )
        .orderBy(products.brand, products.model)
        .limit(10);
    }

    if (matches.length > 1) {
      return {
        match: 'ambiguous' as const,
        product: null,
        references: [],
        suggestions: matches.map(productRef),
        notice:
          'More than one product has that name. Choose the exact one; ' +
          'nothing is shown until you do.',
      };
    }
    if (matches.length === 0) {
      const like = `%${text.toLowerCase()}%`;
      const near = await this.db
        .select()
        .from(products)
        .where(
          and(
            eq(products.isArchived, false),
            sql`lower(${products.brand} || ' ' || ${products.model}) like ${like}`,
          ),
        )
        .orderBy(products.brand, products.model)
        .limit(SUGGESTIONS);
      return {
        match: 'none' as const,
        product: null,
        references: [],
        suggestions: near.map(productRef),
        notice:
          'No product has exactly that name, so no instructions are shown. ' +
          'Instructions for a different model may not apply to yours.',
      };
    }

    const product = matches[0]!;
    const conditions = [
      eq(troubleshootingReferences.productId, product.id),
      eq(troubleshootingReferences.status, 'published'),
    ];
    const code = query.code?.trim();
    if (code) {
      conditions.push(
        sql`lower(${troubleshootingReferences.code}) = ${code.toLowerCase()}`,
      );
    }
    const rows = await this.db
      .select()
      .from(troubleshootingReferences)
      .where(and(...conditions))
      .orderBy(
        desc(sql`${troubleshootingReferences.safetyLevel} = 'hazard'`),
        troubleshootingReferences.title,
      );
    const notice = rows.length
      ? ''
      : 'There is no published reference for this exact model' +
        (code ? ' and code' : '') +
        '. Contact the manufacturer or a qualified technician.';
    return {
      match: 'exact' as const,
      product: productRef(product),
      references: rows.map(referenceView),
      suggestions: [],
      notice,
    };
  }

  // ---- platform administrators ----

  async listReferences(productId?: string) {
    const conditions = productId
      ? [eq(troubleshootingReferences.productId, productId)]
      : [];
    const rows = await this.db
      .select()
      .from(troubleshootingReferences)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(
        desc(troubleshootingReferences.createdAt),
        desc(troubleshootingReferences.id),
      )
      .limit(200);
    return rows.map(adminReferenceView);
  }

  private async activeProduct(productId: string): Promise<ProductRow> {
    const [product] = await this.db
      .select()
      .from(products)
      .where(eq(products.id, productId));
    if (!product || product.isArchived) throw new NotFoundException();
    return product;
  }

  private applyFields(body: ReferenceWrite) {
    if (body.safetyLevel === 'hazard' && !body.hazardWarning) {
      throw new ConflictException('A hazard reference needs its warning text.');
    }
    return {
      productId: body.productId,
      code: body.code,
      title: body.title,
      steps: body.steps,
      safetyLevel: body.safetyLevel,
      hazardWarning: body.hazardWarning,
      sourceTitle: body.sourceTitle.trim(),
      sourceUrl: body.sourceUrl,
      sourcePage: body.sourcePage,
      verifiedOn: body.verifiedOn ? `${body.verifiedOn}T00:00:00.000Z` : null,
      isSample: body.isSample,
    };
  }

  async createReference(editorId: string, body: ReferenceWrite) {
    await this.activeProduct(body.productId);
    const id = randomUUID();
    await this.db.insert(troubleshootingReferences).values({
      id,
      createdBy: editorId,
      status: 'draft',
      ...this.applyFields(body),
    });
    const [row] = await this.db
      .select()
      .from(troubleshootingReferences)
      .where(eq(troubleshootingReferences.id, id));
    return adminReferenceView(row!);
  }

  async editReference(referenceId: string, body: ReferenceWrite) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.status !== 'draft') {
        throw new ConflictException(
          'Only a draft can be edited. Archive it and write a new one.',
        );
      }
      await this.activeProduct(body.productId);
      await tx
        .update(troubleshootingReferences)
        .set(this.applyFields(body))
        .where(eq(troubleshootingReferences.id, referenceId));
      const [updated] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId));
      return adminReferenceView(updated!);
    });
  }

  async publishReference(referenceId: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.status !== 'draft') {
        throw new ConflictException('Only a draft can be published.');
      }
      if (row.verifiedOn === null) {
        throw new ConflictException(
          'Say when this was checked against its source before publishing.',
        );
      }
      await this.activeProduct(row.productId);
      await tx
        .update(troubleshootingReferences)
        .set({ status: 'published' })
        .where(eq(troubleshootingReferences.id, referenceId));
      const [updated] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId));
      return adminReferenceView(updated!);
    });
  }

  async archiveReference(referenceId: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId))
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.status === 'archived') {
        throw new ConflictException('This reference is already archived.');
      }
      await tx
        .update(troubleshootingReferences)
        .set({ status: 'archived' })
        .where(eq(troubleshootingReferences.id, referenceId));
      const [updated] = await tx
        .select()
        .from(troubleshootingReferences)
        .where(eq(troubleshootingReferences.id, referenceId));
      return adminReferenceView(updated!);
    });
  }
}
