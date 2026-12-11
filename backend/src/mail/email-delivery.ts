import { randomUUID } from 'node:crypto';

import { createClerkClient } from '@clerk/backend';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { appUsers, emailDeliveries } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { createMailSender } from './mail.js';
import type { Mail, MailConfig, MailSender } from './mail.js';
import { preferencesFor } from '../notifications/notification-preferences.js';

type Tx = NodePgDatabase<typeof schema>;

export interface EmailDirectory {
  addressFor(clerkSubject: string): Promise<string | null>;
}

/** Development and tests: a reserved, never-routable address derived from the subject. */
export class LocalEmailDirectory implements EmailDirectory {
  async addressFor(clerkSubject: string): Promise<string | null> {
    return `${clerkSubject}@example.test`;
  }
}

/** Production: the primary email address Clerk holds; this app never stores addresses. */
export class ClerkEmailDirectory implements EmailDirectory {
  private readonly client: ReturnType<typeof createClerkClient>;

  constructor(secretKey: string) {
    this.client = createClerkClient({ secretKey });
  }

  async addressFor(clerkSubject: string): Promise<string | null> {
    const user = await this.client.users.getUser(clerkSubject);
    for (const address of user.emailAddresses) {
      if (address.id === user.primaryEmailAddressId)
        return address.emailAddress;
    }
    return null;
  }
}

export interface Mailer {
  sender: MailSender;
  directory: EmailDirectory;
}

export function createMailer(
  config: MailConfig & { clerkSecretKey?: string },
): Mailer {
  const sender = createMailSender(config);
  if (config.mailBackend === 'smtp') {
    if (!config.clerkSecretKey) {
      throw new Error(
        'SOLAR_CLERK_SECRET_KEY is required to look up email addresses',
      );
    }
    return {
      sender,
      directory: new ClerkEmailDirectory(config.clerkSecretKey),
    };
  }
  return { sender, directory: new LocalEmailDirectory() };
}

/** Send at most one email per key; a failed send leaves no record so a retry sends it. */
export async function emailOnce(
  tx: Tx,
  mailer: Mailer,
  params: {
    recipientId: string;
    dedupeKey: string;
    kind: string;
    subject: string;
    body: string;
  },
): Promise<boolean> {
  const [user] = await tx
    .select()
    .from(appUsers)
    .where(eq(appUsers.id, params.recipientId));
  if (!user || user.isSuspended || user.providerState !== 'active')
    return false;
  const preferences = await preferencesFor(tx, params.recipientId);
  if (!preferences.emailEnabled) return false;
  const address = await mailer.directory.addressFor(user.clerkSubject);
  if (address === null) return false;

  return tx.transaction(async (nested) => {
    const recorded = await nested
      .insert(emailDeliveries)
      .values({
        id: randomUUID(),
        recipientId: params.recipientId,
        dedupeKey: params.dedupeKey,
        kind: params.kind,
      })
      .onConflictDoNothing({ target: emailDeliveries.dedupeKey })
      .returning({ id: emailDeliveries.id });
    if (recorded.length === 0) return false;
    const text = `${params.body}\n\nOpen Solar Lanka to see it. This is a fictional portfolio demo.`;
    const mail: Mail = { to: address, subject: params.subject, body: text };
    await mailer.sender.send(mail);
    return true;
  });
}
