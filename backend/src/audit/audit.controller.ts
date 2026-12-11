import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { AuditQuerySchema } from './audit.schemas.js';
import type { AuditQuery } from './audit.schemas.js';
import { AuditService } from './audit.service.js';

/** Ported from the FastAPI backend's `app/api/routes/audit.py`. */
@Controller('audit-events')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.AUDIT_READ, Scope.PLATFORM)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Query({ schema: AuditQuerySchema }) query: AuditQuery) {
    return this.audit.list(query);
  }

  @Get(':eventId')
  @Header('Cache-Control', 'no-store')
  async get(@Param('eventId') eventId: string) {
    return this.audit.get(eventId);
  }
}
