import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, arrayContains, desc, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { pageResponse } from '../common/pagination.js';
import * as schema from '../db/schema/index.js';
import { LiveGateway } from '../live/live.gateway.js';
import {
  emailDeliveries,
  notificationPreferences,
  notifications,
} from '../db/schema/index.js';
import { preferencesFor } from './notification-preferences.js';
import type {
  AppInput,
  NotificationQuery,
  PreferencesInput,
} from './notifications.schemas.js';

/** Ported from the FastAPI backend's `app/api/routes/notifications.py`. */
@Injectable()
export class NotificationsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
    private readonly live: LiveGateway,
  ) {}

  private async owned(userId: string, notificationId: string, lock = false) {
    const query = this.db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.recipientId, userId),
        ),
      );
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw new NotFoundException();
    return row;
  }

  /** This person's items, and only those an app shows when one is named. */
  private mine(userId: string, app?: AppInput['app']) {
    return and(
      eq(notifications.recipientId, userId),
      app ? arrayContains(notifications.targetApps, [app]) : undefined,
    );
  }

  /** Newest first. Pass `cursor` to continue after the last item shown. */
  async list(userId: string, query: NotificationQuery) {
    const scope = and(
      this.mine(userId, query.app),
      query.unreadOnly ? isNull(notifications.readAt) : undefined,
    );
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(scope);
    const after = query.cursor
      ? sql`(${notifications.createdAt}, ${notifications.id}) < (select created_at, id from notifications where id = ${query.cursor} and recipient_id = ${userId})`
      : undefined;
    const rows = await this.db
      .select()
      .from(notifications)
      .where(and(scope, after))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(query.limit)
      .offset(query.offset);
    return pageResponse(query, Number(count), rows);
  }

  async unreadCount(userId: string, app: AppInput['app']) {
    const [{ count }] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(and(this.mine(userId, app), isNull(notifications.readAt)));
    return { count: Number(count) };
  }

  /** Marks only what this app shows. */
  async markAllRead(userId: string, app: AppInput['app']) {
    const rows = await this.db
      .update(notifications)
      .set({ readAt: new Date().toISOString() })
      .where(and(this.mine(userId, app), isNull(notifications.readAt)))
      .returning({ id: notifications.id });
    const ids = rows.map((row) => row.id);
    // Saved first, then the other open screens are told.
    this.live.emit(userId, 'notification.read_all', { app, ids });
    return { ids };
  }

  async get(userId: string, notificationId: string) {
    return this.owned(userId, notificationId);
  }

  async markRead(userId: string, notificationId: string) {
    const saved = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.recipientId, userId),
          ),
        )
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.readAt !== null) return row;
      const [updated] = await tx
        .update(notifications)
        .set({ readAt: new Date().toISOString() })
        .where(eq(notifications.id, notificationId))
        .returning();
      return updated!;
    });
    this.live.emit(userId, 'notification.read', { id: saved.id });
    return saved;
  }

  async markUnread(userId: string, notificationId: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.recipientId, userId),
          ),
        )
        .for('update');
      if (!row) throw new NotFoundException();
      if (row.readAt === null) return row;
      const [updated] = await tx
        .update(notifications)
        .set({ readAt: null })
        .where(eq(notifications.id, notificationId))
        .returning();
      return updated!;
    });
  }

  /** Anyone without a saved row has everything on. */
  async readPreferences(userId: string) {
    return preferencesFor(this.db, userId);
  }

  /** Only the signed-in person's own row is ever written. */
  async savePreferences(userId: string, body: PreferencesInput) {
    await this.db
      .insert(notificationPreferences)
      .values({
        userId,
        remindersEnabled: body.remindersEnabled,
        emailEnabled: body.emailEnabled,
        mutedKinds: body.mutedKinds,
        mutedScreenKinds: body.mutedScreenKinds,
      })
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: {
          remindersEnabled: body.remindersEnabled,
          emailEnabled: body.emailEnabled,
          mutedKinds: body.mutedKinds,
          mutedScreenKinds: body.mutedScreenKinds,
          updatedAt: new Date().toISOString(),
        },
      });
    return preferencesFor(this.db, userId);
  }

  /** The last emails sent to this person. */
  async sentEmails(userId: string) {
    return this.db
      .select({
        id: emailDeliveries.id,
        kind: emailDeliveries.kind,
        createdAt: emailDeliveries.createdAt,
      })
      .from(emailDeliveries)
      .where(eq(emailDeliveries.recipientId, userId))
      .orderBy(desc(emailDeliveries.createdAt), desc(emailDeliveries.id))
      .limit(8);
  }
}
