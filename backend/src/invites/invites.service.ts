import { createHash, randomInt, randomUUID } from 'node:crypto';

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import {
  appUsers,
  companyInvites,
  companyMemberships,
  user as userTable,
} from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import type { InviteCreate } from './invites.schemas.js';

// No 0, O, 1, I or L, so a code read aloud or copied by hand is not misread.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;
const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_OPEN_INVITES = 25;

export type InviteStatus = 'active' | 'used' | 'revoked' | 'expired';
type Invite = typeof companyInvites.$inferSelect;

function normalise(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashCode(code: string): string {
  return createHash('sha256').update(normalise(code)).digest('hex');
}

function statusOf(invite: Invite, now: Date): InviteStatus {
  if (invite.usedAt !== null) return 'used';
  if (invite.revokedAt !== null) return 'revoked';
  return new Date(invite.expiresAt) <= now ? 'expired' : 'active';
}

/** Ported from the FastAPI backend's `app/api/routes/invites.py`. */
@Injectable()
export class InvitesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async createInvite(
    companyId: string,
    actorUserId: string,
    person?: InviteCreate,
  ) {
    const now = new Date();
    return this.db.transaction(async (tx) => {
      const [{ value: openInvites }] = await tx
        .select({ value: count() })
        .from(companyInvites)
        .where(
          and(
            eq(companyInvites.companyId, companyId),
            isNull(companyInvites.usedAt),
            isNull(companyInvites.revokedAt),
            gt(companyInvites.expiresAt, now.toISOString()),
          ),
        );
      if (openInvites >= MAX_OPEN_INVITES) {
        throw new BusinessConflict('Too many open invites. Revoke one first.');
      }
      if (person) await this.assertNewMobile(tx, companyId, person.mobile, now);
      const code = Array.from(
        { length: CODE_LENGTH },
        () => ALPHABET[randomInt(ALPHABET.length)],
      ).join('');
      const inviteId = randomUUID();
      const expiresAt = new Date(now.getTime() + LIFETIME_MS);
      await tx.insert(companyInvites).values({
        id: inviteId,
        companyId,
        codeHash: hashCode(code),
        codeHint: code.slice(-4),
        ...person,
        createdBy: actorUserId,
        expiresAt: expiresAt.toISOString(),
      });
      await recordAudit(tx, {
        actorId: actorUserId,
        companyId,
        targetId: inviteId,
        action: AuditAction.INVITE_CREATED,
      });
      return {
        id: inviteId,
        code: `${code.slice(0, 5)}-${code.slice(5)}`,
        expiresAt,
      };
    });
  }

  /** One open invitation or active technician per number. */
  private async assertNewMobile(
    tx: NodePgDatabase<typeof schema>,
    companyId: string,
    mobile: string,
    now: Date,
  ) {
    const [invited] = await tx
      .select({ id: companyInvites.id })
      .from(companyInvites)
      .where(
        and(
          eq(companyInvites.companyId, companyId),
          eq(companyInvites.mobile, mobile),
          isNull(companyInvites.usedAt),
          isNull(companyInvites.revokedAt),
          gt(companyInvites.expiresAt, now.toISOString()),
        ),
      );
    const [member] = await tx
      .select({ id: companyMemberships.id })
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.companyId, companyId),
          eq(companyMemberships.mobile, mobile),
          eq(companyMemberships.status, 'active'),
        ),
      );
    if (invited || member) {
      throw new BusinessConflict('This mobile number is already on the team.');
    }
  }

  async listInvites(companyId: string) {
    const now = new Date();
    const rows = await this.db
      .select()
      .from(companyInvites)
      .where(eq(companyInvites.companyId, companyId))
      .orderBy(desc(companyInvites.createdAt), companyInvites.id)
      .limit(50);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      mobile: row.mobile,
      codeHint: row.codeHint,
      status: statusOf(row, now),
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
    }));
  }

  async revokeInvite(
    companyId: string,
    inviteId: string,
    actorUserId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(companyInvites)
        .where(
          and(
            eq(companyInvites.id, inviteId),
            eq(companyInvites.companyId, companyId),
          ),
        );
      if (!invite) throw new NotFoundException();
      if (invite.usedAt !== null) {
        throw new BusinessConflict('This invite has already been used.');
      }
      if (invite.revokedAt === null) {
        await tx
          .update(companyInvites)
          .set({ revokedAt: new Date().toISOString() })
          .where(eq(companyInvites.id, inviteId));
        await recordAudit(tx, {
          actorId: actorUserId,
          companyId,
          targetId: inviteId,
          action: AuditAction.INVITE_REVOKED,
        });
      }
    });
  }

  async listMembers(companyId: string) {
    const rows = await this.db
      .select({
        userId: companyMemberships.userId,
        role: companyMemberships.role,
        status: companyMemberships.status,
        mobile: companyMemberships.mobile,
        createdAt: companyMemberships.createdAt,
        name: userTable.name,
        email: userTable.email,
      })
      .from(companyMemberships)
      .innerJoin(appUsers, eq(appUsers.id, companyMemberships.userId))
      .leftJoin(userTable, eq(userTable.id, appUsers.clerkSubject))
      .where(eq(companyMemberships.companyId, companyId))
      .orderBy(companyMemberships.createdAt, companyMemberships.id);
    return rows.map((row) => ({
      userId: row.userId,
      role: row.role,
      status: row.status,
      mobile: row.mobile,
      createdAt: row.createdAt,
      name: row.name ?? null,
      email: row.email ?? null,
    }));
  }

  /** Apply a code to the signed-in account; any unusable code gives the same 404. */
  async acceptInvite(userId: string, code: string) {
    return this.db.transaction(async (tx) => {
      const [invite] = await tx
        .select()
        .from(companyInvites)
        .where(eq(companyInvites.codeHash, hashCode(code)));
      if (!invite || statusOf(invite, new Date()) !== 'active') {
        throw new NotFoundException('This invite code is not valid.');
      }
      const [existing] = await tx
        .select()
        .from(companyMemberships)
        .where(eq(companyMemberships.userId, userId));
      if (
        existing &&
        (existing.companyId !== invite.companyId ||
          existing.status === 'active')
      ) {
        throw new BusinessConflict(
          'This account already belongs to a company.',
        );
      }
      const membershipId = existing?.id ?? randomUUID();
      const joined = {
        role: invite.role,
        status: 'active',
        mobile: invite.mobile,
      };
      if (existing) {
        await tx
          .update(companyMemberships)
          .set(joined)
          .where(eq(companyMemberships.id, membershipId));
      } else {
        await tx.insert(companyMemberships).values({
          id: membershipId,
          userId,
          companyId: invite.companyId,
          ...joined,
        });
      }
      await tx
        .update(companyInvites)
        .set({ usedAt: new Date().toISOString(), usedBy: userId })
        .where(eq(companyInvites.id, invite.id));
      await recordAudit(tx, {
        actorId: userId,
        companyId: invite.companyId,
        targetId: membershipId,
        action: AuditAction.MEMBERSHIP_ASSIGNED,
      });
      const [membership] = await tx
        .select()
        .from(companyMemberships)
        .where(eq(companyMemberships.id, membershipId));
      return membership!;
    });
  }
}
