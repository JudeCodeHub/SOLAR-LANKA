import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { appUsers } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';
import { Role } from '../permissions/permissions.js';
import type { VerifiedIdentity } from './verified-identity.js';

export type AppUser = typeof appUsers.$inferSelect;

/**
 * Idempotent local user provisioning from server-verified identity, ported
 * from the FastAPI backend's `app/services/users.py::provision_user`.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async provisionUser(identity: VerifiedIdentity): Promise<AppUser> {
    if (!identity.subject.trim() || identity.subject.length > 255) {
      throw new Error('Invalid identity subject');
    }
    await this.db
      .insert(appUsers)
      .values({
        id: randomUUID(),
        clerkSubject: identity.subject,
        role: Role.CUSTOMER,
      })
      .onConflictDoNothing({ target: appUsers.clerkSubject });
    const [user] = await this.db
      .select()
      .from(appUsers)
      .where(eq(appUsers.clerkSubject, identity.subject))
      .limit(1);
    if (!user) throw new Error('Failed to provision user');
    return user;
  }
}
