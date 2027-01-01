import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { z } from 'zod';

import { companyQuotationDefaults } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

const terms = z
  .string()
  .trim()
  .max(2000)
  .nullable()
  .transform((value) => value || null);

export const QuotationDefaultsSchema = z
  .object({ warrantyTerms: terms, exclusions: terms })
  .strict();
export type QuotationDefaults = z.infer<typeof QuotationDefaultsSchema>;

@Injectable()
export class QuotationDefaultsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async read(companyId: string): Promise<QuotationDefaults> {
    const [row] = await this.db
      .select()
      .from(companyQuotationDefaults)
      .where(eq(companyQuotationDefaults.companyId, companyId));
    return {
      warrantyTerms: row?.warrantyTerms ?? null,
      exclusions: row?.exclusions ?? null,
    };
  }

  async save(
    companyId: string,
    body: QuotationDefaults,
  ): Promise<QuotationDefaults> {
    await this.db
      .insert(companyQuotationDefaults)
      .values({ companyId, ...body })
      .onConflictDoUpdate({
        target: companyQuotationDefaults.companyId,
        set: { ...body, updatedAt: new Date().toISOString() },
      });
    return body;
  }
}
