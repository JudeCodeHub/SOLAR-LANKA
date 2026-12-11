import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { EducationAdminController } from './education-admin.controller.js';
import { EducationController } from './education.controller.js';
import { EducationService } from './education.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [EducationController, EducationAdminController],
  providers: [EducationService],
})
export class EducationModule {}
