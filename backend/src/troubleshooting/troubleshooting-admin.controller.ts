import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AppUser } from '../auth/users.service.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { Action, Scope } from '../permissions/permissions.js';
import { ReferenceWriteSchema } from './troubleshooting.schemas.js';
import type { ReferenceWrite } from './troubleshooting.schemas.js';
import { TroubleshootingService } from './troubleshooting.service.js';

const ListQuerySchema = z
  .object({ productId: z.string().uuid().optional() })
  .strict();

/** Ported from the FastAPI backend's `app/api/routes/troubleshooting.py` (`admin_router`). */
@Controller('admin/troubleshooting')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.PRODUCT_MANAGE, Scope.PLATFORM)
export class TroubleshootingAdminController {
  constructor(private readonly troubleshooting: TroubleshootingService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(
    @Query({ schema: ListQuerySchema }) query: { productId?: string },
  ) {
    return this.troubleshooting.listReferences(query.productId);
  }

  @Post()
  async create(
    @Body({ schema: ReferenceWriteSchema }) body: ReferenceWrite,
    @CurrentUser() editor: AppUser,
  ) {
    return this.troubleshooting.createReference(editor.id, body);
  }

  @Put(':referenceId')
  async edit(
    @Param('referenceId') referenceId: string,
    @Body({ schema: ReferenceWriteSchema }) body: ReferenceWrite,
  ) {
    return this.troubleshooting.editReference(referenceId, body);
  }

  @Post(':referenceId/publish')
  async publish(@Param('referenceId') referenceId: string) {
    return this.troubleshooting.publishReference(referenceId);
  }

  @Post(':referenceId/archive')
  async archive(@Param('referenceId') referenceId: string) {
    return this.troubleshooting.archiveReference(referenceId);
  }
}
