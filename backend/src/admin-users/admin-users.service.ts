import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { AuditAction, recordAudit } from '../common/audit.js';
import * as schema from '../db/schema/index.js';
import { appUsers } from '../db/schema/index.js';
import type { AccountStatusUpdate } from './admin-users.schemas.js';

/** Platform administrator changes to local application account access; ported from the FastAPI backend's `app/api/routes/admin_users.py`. */
@Injectable()
export class AdminUsersService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async updateStatus(
    actorId: string,
    userId: string,
    body: AccountStatusUpdate,
  ) {
    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select()
        .from(appUsers)
        .where(eq(appUsers.id, userId))
        .for('update');
      if (!target) throw new NotFoundException();
      if (target.id === actorId && body.isSuspended) {
        throw new ConflictException(
          'Administrators cannot suspend their own account.',
        );
      }
      if (!body.isSuspended && target.providerState !== 'active') {
        throw new ConflictException(
          'Provider-revoked accounts cannot be restored locally.',
        );
      }
      if (target.isSuspended !== body.isSuspended) {
        await tx
          .update(appUsers)
          .set({ isSuspended: body.isSuspended })
          .where(eq(appUsers.id, userId));
        await recordAudit(tx, {
          actorId,
          companyId: null,
          targetId: target.id,
          action: body.isSuspended
            ? AuditAction.USER_SUSPENDED
            : AuditAction.USER_RESTORED,
        });
      }
      return {
        id: target.id,
        isSuspended: body.isSuspended,
        providerState: target.providerState,
      };
    });
  }
}
