import { randomUUID } from 'node:crypto';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { auditEvents } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

/** Ported from the FastAPI backend's `app/services/audit.py`. */
export enum AuditAction {
  MEMBERSHIP_ASSIGNED = 'membership.assigned',
  MEMBERSHIP_REMOVED = 'membership.removed',
  INVITE_CREATED = 'invite.created',
  INVITE_REVOKED = 'invite.revoked',
  COMPANY_CREATED = 'company.created',
  COMPANY_UPDATED = 'company.updated',
  COMPANY_SUBMITTED = 'company.submitted',
  COMPANY_APPROVED = 'company.approved',
  COMPANY_REJECTED = 'company.rejected',
  USER_SUSPENDED = 'user.suspended',
  USER_RESTORED = 'user.restored',
  INSTALLATION_TECHNICIAN_ASSIGNED = 'installation.technician_assigned',
  INSTALLATION_TECHNICIAN_UNASSIGNED = 'installation.technician_unassigned',
}

/** Joins the caller's transaction; never commits independently. */
export async function recordAudit(
  db: NodePgDatabase<typeof schema>,
  params: {
    actorId: string;
    companyId: string | null;
    targetId: string;
    action: AuditAction;
  },
): Promise<void> {
  await db.insert(auditEvents).values({
    id: randomUUID(),
    actorId: params.actorId,
    companyId: params.companyId,
    targetId: params.targetId,
    action: params.action,
  });
}
