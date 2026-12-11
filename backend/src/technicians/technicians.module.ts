import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CompanyAssignmentsController } from './company-assignments.controller.js';
import { CompanyTechniciansController } from './company-technicians.controller.js';
import { TechnicianJobsController } from './technician-jobs.controller.js';
import { TechniciansService } from './technicians.service.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule],
  controllers: [
    CompanyAssignmentsController,
    CompanyTechniciansController,
    TechnicianJobsController,
  ],
  providers: [TechniciansService],
  exports: [TechniciansService],
})
export class TechniciansModule {}
