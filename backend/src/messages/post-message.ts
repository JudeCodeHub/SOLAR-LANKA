import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { conversations, messages } from '../db/schema/index.js';
import type { Tx } from '../installations/installation-scope.js';

export type ChatWith = {
  companyId: string;
  personId: string;
  kind: 'customer' | 'technician';
};

export async function conversationFor(tx: Tx, who: ChatWith) {
  await tx
    .insert(conversations)
    .values({ id: randomUUID(), ...who })
    .onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.companyId, who.companyId),
        eq(conversations.personId, who.personId),
      ),
    );
  return row!;
}

/** Add one message to a person's chat. An event key already used adds nothing. */
export async function postMessage(
  tx: Tx,
  who: ChatWith,
  message: Omit<typeof messages.$inferInsert, 'id' | 'conversationId'>,
): Promise<void> {
  const conversation = await conversationFor(tx, who);
  await tx
    .insert(messages)
    .values({
      id: randomUUID(),
      conversationId: conversation.id,
      ...message,
    })
    .onConflictDoNothing({ target: messages.eventKey });
}
