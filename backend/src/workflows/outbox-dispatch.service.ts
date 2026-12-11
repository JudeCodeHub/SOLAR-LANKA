import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Interval } from '@nestjs/schedule';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Inngest } from 'inngest';

import * as schema from '../db/schema/index.js';
import { outboxEvents } from '../db/schema/index.js';
import { OUTBOX_EVENT } from './inngest-functions.js';
import { INNGEST_CLIENT } from './workflows.tokens.js';

const DISPATCH_LIMIT = 50;
const DISPATCH_INTERVAL_MS = 30_000;

/**
 * Pushes outbox rows into Inngest events; the Inngest function processes them.
 * Ported from the FastAPI backend's `app/services/outbox_dispatch.py`, run periodically
 * here with `@nestjs/schedule` since it is a one-shot pusher, not an Inngest function itself.
 */
export async function dispatchOutbox(
  db: NodePgDatabase<typeof schema>,
  client: Inngest,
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
        const { ids } = await client.send({
          id: event.eventKey,
          name: OUTBOX_EVENT,
          data: { eventKey: event.eventKey },
        });
        if (ids.length === 0) {
          throw new Error('Inngest did not acknowledge the event');
        }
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
    @Inject(INNGEST_CLIENT) private readonly client: Inngest,
  ) {}

  @Interval(DISPATCH_INTERVAL_MS)
  async dispatch(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await dispatchOutbox(this.db, this.client);
    } catch (error) {
      this.logger.error('Outbox dispatch failed', error);
    } finally {
      this.running = false;
    }
  }
}
