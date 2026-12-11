import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';
import { auditEvents } from '../db/schema/index.js';
import type { AuditQuery } from './audit.schemas.js';

/** Read-only audit API restricted by the platform audit permission; ported from the FastAPI backend's `app/api/routes/audit.py`. */
@Injectable()
export class AuditService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list(query: AuditQuery) {
    const rows = await this.db
      .select()
      .from(auditEvents)
      .where(
        query.companyId !== undefined
          ? eq(auditEvents.companyId, query.companyId)
          : undefined,
      )
      .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
      .limit(query.limit)
      .offset(query.offset);
    return rows;
  }

  async get(eventId: string) {
    const [row] = await this.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.id, eventId));
    if (!row) throw new NotFoundException();
    return row;
  }
}
