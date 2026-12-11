import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequireLocalUserGuard } from '../auth/require-local-user.guard.js';
import type { AppUser } from '../auth/users.service.js';
import { PaginationSchema } from '../common/pagination.js';
import type { PaginationParams } from '../common/pagination.js';
import { ActionGuard } from '../permissions/action.guard.js';
import { Action, Scope } from '../permissions/permissions.js';
import { RequireAction } from '../permissions/require-action.decorator.js';
import { EstimatorInputsSchema } from './estimator-inputs.schema.js';
import type { EstimatorInputs } from './estimator-inputs.schema.js';
import { SavedEstimatesService } from './saved-estimates.service.js';

@Controller('users/me/estimates')
@UseGuards(RequireLocalUserGuard, ActionGuard)
export class SavedEstimatesController {
  constructor(private readonly savedEstimates: SavedEstimatesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.ESTIMATE_READ, Scope.OWNER)
  async listSavedEstimates(
    @CurrentUser() user: AppUser,
    @Query({ schema: PaginationSchema }) pagination: PaginationParams,
  ) {
    return this.savedEstimates.listSavedEstimates(user.id, pagination);
  }

  @Get(':estimateId')
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.ESTIMATE_READ, Scope.OWNER)
  async savedEstimateDetail(
    @Param('estimateId') estimateId: string,
    @CurrentUser() user: AppUser,
  ) {
    return this.savedEstimates.savedEstimateDetail(user.id, estimateId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  @RequireAction(Action.ESTIMATE_SAVE, Scope.OWNER)
  async saveEstimate(
    @Body({ schema: EstimatorInputsSchema }) body: EstimatorInputs,
    @CurrentUser() user: AppUser,
  ) {
    return this.savedEstimates.saveEstimate(user.id, body);
  }
}
