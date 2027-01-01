import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Interval } from '@nestjs/schedule';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Queue } from 'bullmq';

import * as schema from '../db/schema/index.js';
import { outboxEvents } from '../db/schema/index.js';
import { JOBS } from './jobs.js';

const DISPATCH_LIMIT = 50;
// Short, so that an open screen hears of a change within a moment.
const DISPATCH_INTERVAL_MS = 2_000;
// An unreachable Redis must not hold the database row locked.
const QUEUE_TIMEOUT_MS = 5_000;

/**
 * Moves outbox rows onto the job queue; `JobsProcessor` does the work, and
 * retries it with growing pauses when it fails.
 */
export async function dispatchOutbox(
  db: NodePgDatabase<typeof schema>,
  queue: Pick<Queue, 'add'>,
  limit: number = DISPATCH_LIMIT,
): Promise<number> {
  let sent = 0;
  for (let i = 0; i < limit; i++) {
    const dispatched = await db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(outboxEvents)
        .where(
          and(
            isNull(outboxEvents.dispatchedAt),
            inArray(outboxEvents.status, ['pending', 'failed']),
          ),
        )
        .orderBy(asc(outboxEvents.createdAt), asc(outboxEvents.id))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!event) return 'empty' as const;

      try {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([
          queue.add(
            'deliver',
            { eventKey: event.eventKey },
            {
              // The same event is queued once. BullMQ ids cannot hold a colon.
              jobId: event.eventKey.replaceAll(':', '_'),
              attempts: 5,
              backoff: { type: 'exponential', delay: 5_000 },
              removeOnComplete: 1_000,
              removeOnFail: 1_000,
            },
          ),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('The queue did not answer')),
              QUEUE_TIMEOUT_MS,
            );
          }),
        ]).finally(() => clearTimeout(timer));
      } catch (error) {
        await tx
          .update(outboxEvents)
          .set({
            status: 'failed',
            attempts: sql`${outboxEvents.attempts} + 1`,
            lastError:
              error instanceof Error ? error.constructor.name : 'Error',
          })
          .where(eq(outboxEvents.id, event.id));
        return 'failed' as const;
      }

      await tx
        .update(outboxEvents)
        .set({
          status: 'processing',
          dispatchedAt: new Date().toISOString(),
          attempts: sql`${outboxEvents.attempts} + 1`,
          lastError: null,
        })
        .where(eq(outboxEvents.id, event.id));
      return 'sent' as const;
    });

    if (dispatched === 'empty' || dispatched === 'failed') break;
    sent += 1;
  }
  return sent;
}

@Injectable()
export class OutboxDispatchService {
  private readonly logger = new Logger(OutboxDispatchService.name);
  private running = false;

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    @InjectQueue(JOBS) private readonly queue: Queue,
  ) {}

  @Interval(DISPATCH_INTERVAL_MS)
  async dispatch(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await dispatchOutbox(this.db, this.queue);
    } catch (error) {
      this.logger.error('Outbox dispatch failed', error);
    } finally {
      this.running = false;
    }
  }
}
