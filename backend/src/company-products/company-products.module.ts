import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { CompanyProductsController } from './company-products.controller.js';
import { CompanyProductsService } from './company-products.service.js';

@Module({
  imports: [AuthModule, CompaniesModule],
  controllers: [CompanyProductsController],
  providers: [CompanyProductsService],
})
export class CompanyProductsModule {}
