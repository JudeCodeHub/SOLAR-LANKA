import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { companies, companyMemberships } from '../db/schema/index.js';
import * as schema from '../db/schema/index.js';

@Controller('users')
@UseGuards(RequireLocalUserGuard)
export class UsersController {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async getCurrentUser(@CurrentUser() user: AppUser) {
    const memberships = await this.db
      .select({
        companyId: companyMemberships.companyId,
        companyName: companies.name,
        role: companyMemberships.role,
      })
      .from(companyMemberships)
      .innerJoin(companies, eq(companies.id, companyMemberships.companyId))
      .where(
        and(
          eq(companyMemberships.userId, user.id),
          eq(companyMemberships.status, 'active'),
        ),
      )
      .orderBy(companies.name, companies.id);

    return {
      id: user.id,
      role: user.role,
      createdAt: user.createdAt,
      memberships,
    };
  }
}
