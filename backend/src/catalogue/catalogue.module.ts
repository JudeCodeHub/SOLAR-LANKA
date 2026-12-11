import { Module } from '@nestjs/common';

import { CatalogueAdminController } from './catalogue-admin.controller.js';
import { CatalogueAdminService } from './catalogue-admin.service.js';
import { CatalogueController } from './catalogue.controller.js';
import { CatalogueService } from './catalogue.service.js';

@Module({
  controllers: [CatalogueController, CatalogueAdminController],
  providers: [CatalogueService, CatalogueAdminService],
})
export class CatalogueModule {}
