import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type { VerifiedIdentity } from '../auth/verified-identity.js';
import * as schema from '../db/schema/index.js';
import { session } from '../db/schema/index.js';

/**
 * The signed-in devices of one person. Better Auth's own list is limited to
 * sessions less than a day old because it returns every session token; this
 * one never returns a token, so it needs no such limit.
 */
@Injectable()
export class SessionsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async list({ subject, sessionId }: VerifiedIdentity) {
    const rows = await this.db
      .select({
        id: session.id,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
      })
      .from(session)
      .where(
        and(eq(session.userId, subject), gt(session.expiresAt, new Date())),
      )
      .orderBy(desc(session.createdAt));
    return rows.map((row) => ({ ...row, current: row.id === sessionId }));
  }

  /** Ends one other session. Signing out of this one is what Sign out is for. */
  async revoke({ subject, sessionId }: VerifiedIdentity, id: string) {
    const removed = await this.db
      .delete(session)
      .where(
        and(
          eq(session.id, id),
          eq(session.userId, subject),
          ne(session.id, sessionId),
        ),
      )
      .returning({ id: session.id });
    if (removed.length === 0) throw new NotFoundException('Device not found.');
  }

  async revokeOthers({ subject, sessionId }: VerifiedIdentity) {
    await this.db
      .delete(session)
      .where(and(eq(session.userId, subject), ne(session.id, sessionId)));
  }
}
