import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';

/**
 * Process liveness and readiness. Ported from the FastAPI backend's
 * `app/api/routes/health.py` and `app/api/routes/readiness.py`.
 */
@Controller()
export class HealthController {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /** Confirm that the API process can handle a request. */
  @Get('health')
  getHealth() {
    return { status: 'ok' };
  }

  /** Readiness checks dependencies without changing database state. */
  @Get('health/ready')
  async getReadiness() {
    try {
      await this.db.execute(sql`SELECT 1`);
    } catch {
      throw new ServiceUnavailableException('Database is unavailable');
    }
    return { status: 'ok', database: 'ok' };
  }
}
