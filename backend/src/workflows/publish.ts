import { randomUUID } from 'node:crypto';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import * as schema from '../db/schema/index.js';
import { outboxEvents } from '../db/schema/index.js';
import {
  OFFICE_EVENTS,
  type OfficeEvent,
} from '../notifications/office-events.js';
import { EXPORT_EVENT } from './quotation-export.service.js';
import { saveNotifications } from './workflow-notifications.service.js';

type Tx = NodePgDatabase<typeof schema>;

/**
 * Record that something happened. Call it inside the transaction that made the
 * change: the notifications are saved with it, and email and live delivery
 * follow from the queue. A key used before records nothing.
 */
export async function publishEvent(
  tx: Tx,
  values: typeof outboxEvents.$inferInsert,
): Promise<void> {
  const [event] = await tx
    .insert(outboxEvents)
    .values(values)
    .onConflictDoNothing({ target: outboxEvents.eventKey })
    .returning();
  if (event && event.eventType !== EXPORT_EVENT) {
    await saveNotifications(tx, event);
  }
}

/** One event for a company's office. */
export async function officeEvent(
  tx: Tx,
  event: {
    type: OfficeEvent;
    companyId: string;
    aggregateId: string;
    /** Whoever caused it is not told. */
    actorId: string;
    key: string;
  },
): Promise<void> {
  await publishEvent(tx, {
    id: randomUUID(),
    eventKey: `${event.type}:${event.key}`,
    eventType: event.type,
    aggregateKind: OFFICE_EVENTS[event.type].target,
    aggregateId: event.aggregateId,
    payload: {
      version: 1,
      companyId: event.companyId,
      actorId: event.actorId,
    },
  });
}
