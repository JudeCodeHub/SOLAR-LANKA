import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { CompanyInstallationsController } from './company-installations.controller.js';
import { CustomerInstallationsController } from './customer-installations.controller.js';
import { InstallationSubmissionsService } from './installation-submissions.service.js';
import { TechnicianSubmissionsController } from './technician-submissions.controller.js';
import { InstallationsService } from './installations.service.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule],
  controllers: [
    CompanyInstallationsController,
    CustomerInstallationsController,
    TechnicianSubmissionsController,
  ],
  providers: [InstallationsService, InstallationSubmissionsService],
  exports: [InstallationsService],
})
export class InstallationsModule {}
