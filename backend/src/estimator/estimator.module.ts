import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { EstimatesController } from './estimates.controller.js';
import { EstimatesService } from './estimates.service.js';
import { EstimatorConfigController } from './estimator-config.controller.js';
import { EstimatorConfigService } from './estimator-config.service.js';
import { SavedEstimatesController } from './saved-estimates.controller.js';
import { SavedEstimatesService } from './saved-estimates.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [
    EstimatesController,
    EstimatorConfigController,
    SavedEstimatesController,
  ],
  providers: [EstimatesService, EstimatorConfigService, SavedEstimatesService],
})
export class EstimatorModule {}
