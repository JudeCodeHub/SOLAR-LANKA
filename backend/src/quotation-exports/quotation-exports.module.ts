import { Module } from '@nestjs/common';

import { QuotationExportsController } from './quotation-exports.controller.js';
import { QuotationExportsService } from './quotation-exports.service.js';

@Module({
  controllers: [QuotationExportsController],
  providers: [QuotationExportsService],
})
export class QuotationExportsModule {}
