import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { QuotationRequestsController } from './quotation-requests.controller.js';
import { QuotationRequestsService } from './quotation-requests.service.js';

@Module({
  imports: [AuthModule, PermissionsModule],
  controllers: [QuotationRequestsController],
  providers: [QuotationRequestsService],
})
export class QuotationRequestsModule {}
