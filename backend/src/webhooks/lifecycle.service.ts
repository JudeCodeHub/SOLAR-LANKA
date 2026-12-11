import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { appUsers, clerkLifecycleEvents } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import {
  applyProviderState,
  ProviderAccountState,
} from './account-lifecycle.js';

type Tx = NodePgDatabase<typeof schema>;

/**
 * Atomic lifecycle updates; called only after webhook signature verification.
 * Ported from the FastAPI backend's `app/services/lifecycle.py`.
 */
export async function synchronizeAccount(
  tx: Tx,
  eventId: string,
  subject: string,
  timestamp: number,
  incoming: ProviderAccountState,
): Promise<void> {
  const receipt = await tx
    .insert(clerkLifecycleEvents)
    .values({ id: eventId })
    .onConflictDoNothing()
    .returning({ id: clerkLifecycleEvents.id });
  if (receipt.length === 0) return;

  // Insert tombstones even when deletion arrives before first sign-in.
  await tx
    .insert(appUsers)
    .values({ id: randomUUID(), clerkSubject: subject, role: 'customer' })
    .onConflictDoNothing({ target: appUsers.clerkSubject });

  const [user] = await tx
    .select()
    .from(appUsers)
    .where(eq(appUsers.clerkSubject, subject))
    .for('update');
  if (!user) throw new Error('Tombstone user row was not found');

  // Deletion is terminal; equal-time conflicting events favour revocation.
  if (incoming !== ProviderAccountState.DELETED) {
    if (timestamp < user.providerEventTimestamp) return;
    if (
      timestamp === user.providerEventTimestamp &&
      incoming === ProviderAccountState.ACTIVE
    ) {
      return;
    }
  }
  const state = applyProviderState(
    {
      providerState: user.providerState as ProviderAccountState,
      locallySuspended: user.isSuspended,
    },
    incoming,
  );
  await tx
    .update(appUsers)
    .set({
      providerState: state.providerState,
      providerEventTimestamp: Math.max(timestamp, user.providerEventTimestamp),
    })
    .where(eq(appUsers.id, user.id));
}
