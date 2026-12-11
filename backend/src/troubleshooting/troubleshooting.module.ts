import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { TroubleshootingAdminController } from './troubleshooting-admin.controller.js';
import { TroubleshootingController } from './troubleshooting.controller.js';
import { TroubleshootingService } from './troubleshooting.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [TroubleshootingController, TroubleshootingAdminController],
  providers: [TroubleshootingService],
})
export class TroubleshootingModule {}
