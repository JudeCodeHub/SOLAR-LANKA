import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { notificationPreferences } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

type Tx = NodePgDatabase<typeof schema>;

/** Anyone without a saved row has everything on. Ported from the FastAPI backend's `app/services/notification_preferences.py`. */
export async function preferencesFor(
  tx: Tx,
  userId: string,
): Promise<{ remindersEnabled: boolean; emailEnabled: boolean }> {
  const [row] = await tx
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  return row
    ? { remindersEnabled: row.remindersEnabled, emailEnabled: row.emailEnabled }
    : { remindersEnabled: true, emailEnabled: true };
}
