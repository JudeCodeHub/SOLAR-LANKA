import type { Inngest } from 'inngest';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { LocalPrivateStorage } from '../common/private-storage.js';
import * as schema from '../db/schema/index.js';
import type { Mailer } from '../mail/email-delivery.js';
import { cleanupExports } from './quotation-export.service.js';
import { runReminders } from './reminders.service.js';
import { processWorkflowEvent } from './workflow-notifications.service.js';

type Db = NodePgDatabase<typeof schema>;

export const OUTBOX_EVENT = 'solar/workflow.outbox';
const REMINDER_CRON = '0 * * * *';
const CLEANUP_CRON = '0 3 * * *';

/** Ported from the FastAPI backend's `app/services/inngest_workflow.py`. */
export function createNotificationFunction(
  client: Inngest,
  db: Db,
  options: { storage?: LocalPrivateStorage; mailer?: Mailer } = {},
) {
  return client.createFunction(
    {
      id: 'process-workflow-notification',
      triggers: [{ event: OUTBOX_EVENT }],
      retries: 4,
    },
    async ({ event, step }) => {
      const eventKey = (event.data as Record<string, unknown>).eventKey;
      if (typeof eventKey !== 'string' || !eventKey) {
        throw new Error('Missing outbox event key');
      }
      await step.run('persist-notifications', () =>
        processWorkflowEvent(db, eventKey, options),
      );
      return 'processed';
    },
  );
}

export function createReminderFunction(
  client: Inngest,
  db: Db,
  mailer?: Mailer,
) {
  return client.createFunction(
    { id: 'send-reminders', triggers: [{ cron: REMINDER_CRON }], retries: 2 },
    async ({ step }) =>
      step.run('run-reminders', () => runReminders(db, new Date(), mailer)),
  );
}

export function createCleanupFunction(
  client: Inngest,
  db: Db,
  storage: LocalPrivateStorage,
) {
  return client.createFunction(
    { id: 'cleanup-exports', triggers: [{ cron: CLEANUP_CRON }], retries: 2 },
    async ({ step }) =>
      step.run('cleanup-exports', () =>
        cleanupExports(db, storage, new Date()),
      ),
  );
}
