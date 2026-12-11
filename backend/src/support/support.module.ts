import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { TechniciansModule } from '../technicians/technicians.module.js';
import { CompanySupportCasesController } from './company-support-cases.controller.js';
import { CompanySupportCaseWorkController } from './company-support-case-work.controller.js';
import { CustomerSupportCasesController } from './customer-support-cases.controller.js';
import { CustomerSupportCaseWorkController } from './customer-support-case-work.controller.js';
import { SupportCasesService } from './support-cases.service.js';
import { SupportCaseWorkService } from './support-case-work.service.js';
import { TechnicianSupportCasesController } from './technician-support-cases.controller.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule, TechniciansModule],
  controllers: [
    CustomerSupportCasesController,
    CompanySupportCasesController,
    CustomerSupportCaseWorkController,
    CompanySupportCaseWorkController,
    TechnicianSupportCasesController,
  ],
  providers: [SupportCasesService, SupportCaseWorkService],
})
export class SupportModule {}
