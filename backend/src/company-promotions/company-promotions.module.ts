import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { CompanyPromotionsController } from './company-promotions.controller.js';
import { CompanyPromotionsService } from './company-promotions.service.js';

@Module({
  imports: [AuthModule, CompaniesModule],
  controllers: [CompanyPromotionsController],
  providers: [CompanyPromotionsService],
})
export class CompanyPromotionsModule {}
