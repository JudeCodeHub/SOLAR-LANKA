import { Module } from '@nestjs/common';

import { CompanyProductsController } from './company-products.controller.js';
import { CompanyProductsService } from './company-products.service.js';

@Module({
  controllers: [CompanyProductsController],
  providers: [CompanyProductsService],
})
export class CompanyProductsModule {}
