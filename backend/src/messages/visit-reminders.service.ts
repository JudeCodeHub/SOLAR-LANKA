import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Interval } from '@nestjs/schedule';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';
import { siteVisits } from '../db/schema/index.js';
import { localDay } from '../site-visits/site-visit-attention.js';
import { announceVisit } from './auto-messages.js';

const EVERY_MS = 15 * 60_000;
const ZONE = 'Asia/Colombo';

/** The day before a visit, from 8 am, the customer and crew are reminded once. */
@Injectable()
export class VisitRemindersService {
  private readonly logger = new Logger(VisitRemindersService.name);

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  @Interval(EVERY_MS)
  async run(): Promise<void> {
    try {
      await this.remind(new Date());
    } catch (error) {
      this.logger.error('Visit reminders failed', error);
    }
  }

  async remind(now: Date): Promise<void> {
    const hour = Number(
      now.toLocaleString('en-GB', {
        timeZone: ZONE,
        hour: '2-digit',
        hourCycle: 'h23',
      }),
    );
    if (hour < 8 || hour >= 20) return;
    const tomorrow = localDay(now.getTime() + 24 * 3600_000, ZONE);
    const soon = await this.db
      .select()
      .from(siteVisits)
      .where(
        and(
          eq(siteVisits.status, 'confirmed'),
          gt(siteVisits.confirmedStartsAt, now.toISOString()),
          lt(
            siteVisits.confirmedStartsAt,
            new Date(now.getTime() + 48 * 3600_000).toISOString(),
          ),
        ),
      );
    for (const visit of soon) {
      if (localDay(visit.confirmedStartsAt!, ZONE) !== tomorrow) continue;
      await this.db.transaction((tx) =>
        announceVisit(tx, visit.id, 'reminder'),
      );
    }
  }
}
