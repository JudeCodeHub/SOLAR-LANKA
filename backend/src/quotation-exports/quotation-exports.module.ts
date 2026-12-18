import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { QuotationExportsController } from './quotation-exports.controller.js';
import { QuotationExportsService } from './quotation-exports.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [QuotationExportsController],
  providers: [QuotationExportsService],
})
export class QuotationExportsModule {}
