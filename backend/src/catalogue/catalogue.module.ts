import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CatalogueAdminController } from './catalogue-admin.controller.js';
import { CatalogueAdminService } from './catalogue-admin.service.js';
import { CatalogueController } from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [CatalogueController, CatalogueAdminController],
  providers: [CatalogueService, CatalogueAdminService],
})
export class CatalogueModule {}
