import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { AdminActivityController } from './admin-activity.controller.js';
import { AdminActivityService } from './admin-activity.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [AdminActivityController],
  providers: [AdminActivityService],
})
export class AdminActivityModule {}
