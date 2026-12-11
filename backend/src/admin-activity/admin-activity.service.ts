import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import {
  appUsers,
  auditEvents,
  companies,
  products,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

/** Platform-wide counts for the administration dashboard; ported from the FastAPI backend's `app/api/routes/admin_activity.py`. */
@Injectable()
export class AdminActivityService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async summary() {
    const [
      [{ count: users }],
      [{ count: approvedCompanies }],
      [{ count: activeProducts }],
      [{ count: auditEventCount }],
    ] = await Promise.all([
      this.db.select({ count: sql<number>`count(*)` }).from(appUsers),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(companies)
        .where(eq(companies.publicationStatus, 'approved')),
      this.db
        .select({ count: sql<number>`count(*)` })
        .from(products)
        .where(eq(products.isArchived, false)),
      this.db.select({ count: sql<number>`count(*)` }).from(auditEvents),
    ]);
    return {
      users: Number(users),
      approvedCompanies: Number(approvedCompanies),
      activeProducts: Number(activeProducts),
      auditEvents: Number(auditEventCount),
    };
  }
}
