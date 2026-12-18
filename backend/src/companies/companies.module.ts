import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { WorkflowsModule } from '../workflows/workflows.module.js';
import { AdminCompaniesController } from './admin-companies.controller.js';
import { CompaniesController } from './companies.controller.js';
import { CompaniesService } from './companies.service.js';
import { CompanyPermissionGuard } from './company-permission.guard.js';
import { PublicCompaniesController } from './public-companies.controller.js';
import { RequireCompanyReviewerGuard } from './require-company-reviewer.guard.js';

@Module({
  imports: [AuthModule, WorkflowsModule],
  controllers: [
    CompaniesController,
    PublicCompaniesController,
    AdminCompaniesController,
  ],
  providers: [
    CompaniesService,
    CompanyPermissionGuard,
    RequireCompanyReviewerGuard,
  ],
  exports: [
    CompaniesService,
    CompanyPermissionGuard,
    RequireCompanyReviewerGuard,
  ],
})
export class CompaniesModule {}
