import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { CompaniesModule } from '../companies/companies.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { TechniciansModule } from '../technicians/technicians.module.js';
import { CompanySiteVisitsController } from './company-site-visits.controller.js';
import { CompanySiteVisitsListController } from './company-site-visits-list.controller.js';
import { CompanySiteVisitWorkController } from './company-site-visit-work.controller.js';
import { CustomerSiteVisitsController } from './customer-site-visits.controller.js';
import { CustomerSiteVisitWorkController } from './customer-site-visit-work.controller.js';
import { SiteVisitsService } from './site-visits.service.js';
import { SiteVisitWorkService } from './site-visit-work.service.js';
import { TechnicianSiteVisitsController } from './technician-site-visits.controller.js';
import { TechnicianLeaveController } from './technician-leave.controller.js';

@Module({
  imports: [AuthModule, CompaniesModule, PermissionsModule, TechniciansModule],
  controllers: [
    CompanySiteVisitsController,
    CompanySiteVisitsListController,
    CustomerSiteVisitsController,
    CompanySiteVisitWorkController,
    CustomerSiteVisitWorkController,
    TechnicianSiteVisitsController,
    TechnicianLeaveController,
  ],
  providers: [SiteVisitsService, SiteVisitWorkService],
  exports: [SiteVisitsService],
})
export class SiteVisitsModule {}
