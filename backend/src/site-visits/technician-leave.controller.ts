import { randomUUID } from 'node:crypto';

import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { RequireCompanyPermission } from '../companies/company-permission.decorator.js';
import { CompanyPermissionGuard } from '../companies/company-permission.guard.js';
import type { CompanyMembership } from '../companies/company-permission.guard.js';
import { CurrentMembership } from '../companies/current-membership.decorator.js';
import * as schema from '../db/schema/index.js';
import { technicianLeave } from '../db/schema/index.js';
import { Action, Scope } from '../permissions/permissions.js';
import { eligibleTechnician } from '../technicians/technicians.service.js';
import { localDay } from './site-visit-attention.js';
import { DEFAULT_TIMEZONE } from './site-visit-rules.js';
import { LeaveSchema } from './site-visits.schemas.js';
import type { LeaveCreate } from './site-visits.schemas.js';
import { companyLeave } from './technician-leave.js';

/** Days a technician is away. Visits they are booked on then need attention. */
@Controller('companies/:companyId/technician-leave')
@UseGuards(RequireLocalUserGuard, CompanyPermissionGuard)
@RequireCompanyPermission(Action.INSTALLATION_ASSIGN, Scope.COMPANY)
export class TechnicianLeaveController {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@CurrentMembership() membership: CompanyMembership) {
    const today = localDay(Date.now(), DEFAULT_TIMEZONE);
    return companyLeave(this.db, membership.companyId, today);
  }

  @Post()
  async add(
    @Body({ schema: LeaveSchema }) body: LeaveCreate,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    await eligibleTechnician(this.db, membership.companyId, body.technicianId);
    const [row] = await this.db
      .insert(technicianLeave)
      .values({
        id: randomUUID(),
        companyId: membership.companyId,
        createdBy: membership.userId,
        ...body,
      })
      .returning({ id: technicianLeave.id });
    return row;
  }

  @Delete(':leaveId')
  @HttpCode(204)
  async remove(
    @Param('leaveId', ParseUUIDPipe) leaveId: string,
    @CurrentMembership() membership: CompanyMembership,
  ) {
    const rows = await this.db
      .delete(technicianLeave)
      .where(
        and(
          eq(technicianLeave.id, leaveId),
          eq(technicianLeave.companyId, membership.companyId),
        ),
      )
      .returning({ id: technicianLeave.id });
    if (!rows.length) throw new NotFoundException();
  }
}
