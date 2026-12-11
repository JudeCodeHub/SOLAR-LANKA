import { randomUUID } from 'node:crypto';

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
import { BusinessConflict } from '../common/errors/business-conflict.exception.js';
import { appUsers, companyMemberships } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

/** Ported from the FastAPI backend's `app/api/routes/memberships.py::assign_membership`. */
@Injectable()
export class MembershipsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async assignMembership(
    companyId: string,
    actorUserId: string,
    body: { userId: string; role: 'company_admin' | 'sales' | 'technician' },
  ) {
    if (body.userId === actorUserId) throw new ForbiddenException();
    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select()
        .from(appUsers)
        .where(eq(appUsers.id, body.userId));
      if (!target) throw new NotFoundException();
      if (target.isSuspended || target.providerState !== 'active') {
        throw new BusinessConflict(
          'Membership cannot be assigned to an inactive account.',
        );
      }
      const inserted = await tx
        .insert(companyMemberships)
        .values({
          id: randomUUID(),
          userId: target.id,
          companyId,
          role: body.role,
          status: 'active',
        })
        .onConflictDoNothing({
          target: [companyMemberships.userId, companyMemberships.companyId],
        })
        .returning({ id: companyMemberships.id });
      if (inserted.length === 0) {
        throw new BusinessConflict(
          'This user already has a membership in this company.',
        );
      }
      const membershipId = inserted[0]!.id;
      await recordAudit(tx, {
        actorId: actorUserId,
        companyId,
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
