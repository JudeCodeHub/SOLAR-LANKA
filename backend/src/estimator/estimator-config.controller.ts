import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { EstimatorConfigDraftSchema } from './estimator-config.schema.js';
import type { EstimatorConfigDraft } from './estimator-config.schema.js';
import { EstimatorConfigService } from './estimator-config.service.js';

@Controller('admin/estimator-configs')
@UseGuards(RequireLocalUserGuard, ActionGuard)
@RequireAction(Action.CALCULATION_CONFIG_MANAGE, Scope.PLATFORM)
export class EstimatorConfigController {
  constructor(private readonly configs: EstimatorConfigService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async listVersions() {
    return this.configs.listVersions();
  }

  @Get(':versionId')
  @Header('Cache-Control', 'no-store')
  async readVersion(@Param('versionId') versionId: string) {
    return this.configs.readVersion(versionId);
  }

  @Post('drafts')
  async createDraft(
    @Body({ schema: EstimatorConfigDraftSchema }) body: EstimatorConfigDraft,
  ) {
    return this.configs.createDraft(body);
  }

  @Put('drafts/:versionId')
  async editDraft(
    @Param('versionId') versionId: string,
    @Body({ schema: EstimatorConfigDraftSchema }) body: EstimatorConfigDraft,
  ) {
    return this.configs.editDraft(versionId, body);
  }

  @Post('drafts/:versionId/publish')
  @UseGuards(ActionGuard)
  @RequireAction(Action.CALCULATION_CONFIG_PUBLISH, Scope.PLATFORM)
  async publishDraft(@Param('versionId') versionId: string) {
    return this.configs.publishDraft(versionId);
  }

  @Post(':versionId/archive')
  async archiveConfig(@Param('versionId') versionId: string) {
    return this.configs.archiveConfig(versionId);
  }
}
